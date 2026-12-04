import { describe, expect, it } from "vitest";
import {
  applyQuantitiesToItems,
  detectDomain,
  explicitConfirmation,
  fillRideSlots,
  isCallFamilyIntent,
  isRepeatOrderIntent,
  parseOptionSelection,
  parseOrderItems,
} from "@/server/agent/slot-filling";

describe("slot-filling", () => {
  it("extracts Hinglish ride slots for acceptance phrase", () => {
    const result = fillRideSlots(
      "MMM se Hazratganj bike book karni hai",
      { vehicle: null, pickup: null, drop: null },
      null,
    );
    expect(result.slots).toEqual({
      vehicle: "bike",
      pickup: "MMM",
      drop: "Hazratganj",
    });
  });

  it("extracts pickup and drop from messy Hinglish without vehicle", () => {
    const result = fillRideSlots(
      "mjh ride book karin hai charbagh se gomti ki",
      { vehicle: null, pickup: null, drop: null },
      null,
    );
    expect(result.slots).toEqual({
      vehicle: null,
      pickup: "charbagh",
      drop: "gomti",
    });
  });

  it("distinguishes car and xl car vehicles", () => {
    expect(
      fillRideSlots("car", { vehicle: null, pickup: "a", drop: "b" }, "vehicle").slots
        .vehicle,
    ).toBe("car");
    expect(
      fillRideSlots("xl car", { vehicle: null, pickup: "a", drop: "b" }, "vehicle").slots
        .vehicle,
    ).toBe("xl");
  });

  it("extracts Hindi Devanagari ride slots", () => {
    const result = fillRideSlots(
      "चारबाग से गोमती नगर ऑटो बुक करना है",
      { vehicle: null, pickup: null, drop: null },
      null,
    );
    expect(result.slots).toEqual({
      vehicle: "auto",
      pickup: "चारबाग",
      drop: "गोमती नगर",
    });
  });

  it("fills missing slot incrementally when awaitingSlot is set", () => {
    const step1 = fillRideSlots(
      "I need a cab",
      { vehicle: null, pickup: null, drop: null },
      null,
    );
    expect(step1.slots).toEqual({ vehicle: "car", pickup: null, drop: null });

    const step2 = fillRideSlots("Charbagh", step1.slots, "pickup");
    expect(step2.slots).toEqual({
      vehicle: "car",
      pickup: "Charbagh",
      drop: null,
    });
  });

  it("parses food items with quantities and detects missing quantities", () => {
    expect(parseOrderItems("2 plate dal chawal aur 4 roti mangani hai")).toEqual([
      { name: "dal chawal", quantity: 2, unit: "plate", hasExplicitQuantity: true },
      { name: "roti", quantity: 4, hasExplicitQuantity: true },
    ]);

    expect(parseOrderItems("दो प्लेट दाल चावल और 3 रोटी मंगाना है")).toEqual([
      { name: "दाल चावल", quantity: 2, unit: "plate", hasExplicitQuantity: true },
      { name: "रोटी", quantity: 3, hasExplicitQuantity: true },
    ]);

    const noQty = parseOrderItems("mujhe biryani aur roti mangani hai");
    expect(noQty).toEqual([
      { name: "biryani", quantity: 1, hasExplicitQuantity: false },
      { name: "roti", quantity: 1, hasExplicitQuantity: false },
    ]);
    expect(applyQuantitiesToItems("2 plate aur 4", noQty)).toEqual([
      { name: "biryani", quantity: 2, unit: "plate", hasExplicitQuantity: true },
      { name: "roti", quantity: 4, hasExplicitQuantity: true },
    ]);
  });

  it("parses grocery items and skips generic domain words", () => {
    expect(parseOrderItems("2 liter doodh aur 1 bread chahiye")).toEqual([
      { name: "doodh", quantity: 2, unit: "liter", hasExplicitQuantity: true },
      { name: "bread", quantity: 1, hasExplicitQuantity: true },
    ]);
    expect(parseOrderItems("I want to order groceries")).toEqual([]);
    expect(parseOrderItems("Mujhe khana mangwana hai")).toEqual([]);
  });

  it("detects domains and multilingual voice controls accurately", () => {
    expect(detectDomain("2 liter milk and bread", null, null)).toBe("grocery");
    expect(detectDomain("Order paneer butter masala", null, null)).toBe("food");
    expect(detectDomain("Charbagh se Hazratganj auto", null, null)).toBe("ride");

    expect(parseOptionSelection("pehla")).toBe(0);
    expect(parseOptionSelection("second")).toBe(1);
    expect(parseOptionSelection("तीसरा")).toBe(2);
    expect(parseOptionSelection("chautha")).toBe(3);

    expect(explicitConfirmation("haan ji")).toBe("yes");
    expect(explicitConfirmation("नहीं")).toBe("no");
    expect(explicitConfirmation("maybe later")).toBeNull();

    expect(isRepeatOrderIntent("wahi jo kal mangaya tha")).toBe(true);
    expect(isCallFamilyIntent("family ko call karo")).toBe(true);
  });
});
