import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getOrderStatus, processAgentTurn } from "@/server/agent/agent-service";
import {
  geocodeLocationAsync,
  reverseGeocodeAsync,
} from "@/server/providers/mock-geocoder";
import { getProviderCapabilities } from "@/server/providers/provider-registry";
import { repository } from "@/server/storage/json-repository";

describe("Awaaz and SaathiGo end-to-end upgrades", () => {
  let tempDir = "";

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), "awaaz-upgrades-"));
    process.env.AWAAZ_DATA_FILE = join(tempDir, "db.json");
    process.env.AWAAZ_OFFLINE_GEOCODE = "true";
    delete process.env.GEMINI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  afterEach(() => {
    delete process.env.AWAAZ_DATA_FILE;
    delete process.env.AWAAZ_OFFLINE_GEOCODE;
    rmSync(tempDir, { recursive: true, force: true });
  });

  it("supports voice-to-SaathiGo deep links and active order cancellation", async () => {
    const addrTurn = await processAgentTurn({
      sessionId: "deeplink-1",
      text: "Mere saved addresses dikhao",
      language: "hinglish",
    });
    expect(addrTurn.navigationTarget).toEqual({
      tab: "saathigo",
      saathiGoScreen: "account",
      overlayId: "K3",
    });

    const bookTurn = await processAgentTurn({
      sessionId: "deeplink-book",
      text: "2 plate dal chawal mangwa do",
      language: "hinglish",
    });
    expect(bookTurn.phase).toBe("options");
    const chosen = await processAgentTurn({
      sessionId: "deeplink-book",
      text: "select",
      language: "hinglish",
      action: { type: "select_option", optionId: bookTurn.options[0]!.id },
    });
    expect(chosen.phase).toBe("confirm");
    const placed = await processAgentTurn({
      sessionId: "deeplink-book",
      text: "yes",
      language: "hinglish",
      action: { type: "confirm_yes" },
    });
    expect(placed.phase).toBe("status");
    expect(placed.order).toBeDefined();

    const liveMetrics = await getOrderStatus(placed.order!.id, "hinglish");
    expect(liveMetrics?.order.routeProgress).toBeGreaterThanOrEqual(10);
    expect(liveMetrics?.order.currentCoordinates).toBeDefined();

    const cancelTurn = await processAgentTurn({
      sessionId: "deeplink-cancel",
      text: "SaathiGo mein last order cancel karo",
      language: "hinglish",
    });
    expect(cancelTurn.order?.status).toBe("cancelled");
    expect(cancelTurn.navigationTarget?.tab).toBe("saathigo");
    expect(cancelTurn.navigationTarget?.saathiGoScreen).toBe("orders");

    const afterCancel = await getOrderStatus(placed.order!.id, "hinglish");
    expect(afterCancel?.order.status).toBe("cancelled");
    expect(afterCancel?.events[0]?.status).toBe("cancelled");
  });

  it("persists SaathiGo places, favorites, and multiple profiles in repository", async () => {
    const created = await repository.upsertUser({
      id: "profile-sunita",
      name: "Sunita Ji",
      preferredLanguage: "hi",
    });
    expect(created.name).toBe("Sunita Ji");

    const savedState = await repository.saveSaathiGoState("profile-sunita", {
      profile: {
        name: "Sunita Ji",
        email: "sunita@awaaz.local",
        dob: "",
        gender: "Female",
        phone: "99887 76655",
      },
      favorites: ["Royal Biryani House"],
    });
    expect(savedState.profile.name).toBe("Sunita Ji");
    expect(savedState.favorites).toContain("Royal Biryani House");

    const loaded = await repository.getSaathiGoState("profile-sunita");
    expect(loaded.profile.phone).toBe("99887 76655");
    expect(loaded.favorites).toEqual(["Royal Biryani House"]);

    const profiles = await repository.listUsers();
    expect(profiles.some((p) => p.id === "profile-sunita")).toBe(true);
  });

  it("resolves local geocoding, reverse GPS, and provider capabilities", async () => {
    const landmark = await geocodeLocationAsync("Hazratganj");
    expect(landmark.kind).toBe("resolved");
    if (landmark.kind === "resolved") {
      expect(landmark.canonical).toContain("Hazratganj");
    }

    const rev = await reverseGeocodeAsync({ latitude: 26.8521, longitude: 80.9462 });
    expect(rev.canonical).toContain("Hazratganj");

    const unknownRev = await reverseGeocodeAsync({
      latitude: 28.6139,
      longitude: 77.209,
    });
    expect(unknownRev.canonical).toContain("28.6139");

    const caps = getProviderCapabilities();
    expect(caps.mode).toBe("mock");
    expect(caps.domains).toEqual(["ride", "food", "grocery", "courier"]);
  });

  it("supports end-to-end Hinglish courier parcel booking and confirmation", async () => {
    const sid = "courier-flow-01";
    const t1 = await processAgentTurn({
      sessionId: sid,
      text: "Hazratganj se Gomti Nagar documents courier bhejna hai",
      language: "hinglish",
    });
    expect(t1.domain).toBe("courier");
    expect(t1.phase).toBe("options");
    expect(t1.options).toHaveLength(4);
    expect(t1.options[0]?.domain).toBe("courier");

    const t2 = await processAgentTurn({
      sessionId: sid,
      text: "pehla",
      language: "hinglish",
    });
    expect(t2.phase).toBe("confirm");

    const t3 = await processAgentTurn({
      sessionId: sid,
      text: "haan",
      language: "hinglish",
    });
    expect(t3.phase).toBe("status");
    expect(t3.order?.domain).toBe("courier");
    expect(t3.events?.[0]?.status).toBe("confirmed");
  });
});
