import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { processAgentTurn } from "@/server/agent/agent-service";

describe("scripted multi-turn conversations (Hindi, English, Hinglish)", () => {
  let tempDir = "";

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), "awaaz-conv-"));
    process.env.AWAAZ_DATA_FILE = join(tempDir, "db.json");
    delete process.env.GEMINI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  afterEach(() => {
    delete process.env.AWAAZ_DATA_FILE;
    rmSync(tempDir, { recursive: true, force: true });
  });

  it("Hinglish ride acceptance flow: MMM se Hazratganj bike book karni hai", async () => {
    const sessionId = "conv-hinglish-ride";
    const t1 = await processAgentTurn({
      sessionId,
      text: "MMM se Hazratganj bike book karni hai",
      language: "hinglish",
    });
    expect(t1.phase).toBe("collecting");
    expect(t1.assistantText).toContain("MMM");

    const t2 = await processAgentTurn({
      sessionId,
      text: "yes",
      language: "hinglish",
    });
    expect(t2.phase).toBe("options");
    expect(t2.options).toHaveLength(4);

    const t3 = await processAgentTurn({
      sessionId,
      text: "pehla",
      language: "hinglish",
    });
    expect(t3.phase).toBe("confirm");
    expect(t3.assistantText).toContain(`₹${t3.selectedOption?.price}`);

    const t4 = await processAgentTurn({
      sessionId,
      text: "haan",
      language: "hinglish",
    });
    expect(t4.phase).toBe("status");
    expect(t4.order?.domain).toBe("ride");
    expect(t4.events?.length).toBeGreaterThanOrEqual(1);

    // Starting a new ride after completion resets slots and asks vehicle type
    const t5 = await processAgentTurn({
      sessionId,
      text: "mjh ride book karin hai charbagh se gomti ki",
      language: "hinglish",
    });
    expect(t5.phase).toBe("collecting");
    expect(t5.assistantText.toLowerCase()).toContain("xl car");

    const t6 = await processAgentTurn({
      sessionId,
      text: "xl car",
      language: "hinglish",
    });
    expect(t6.phase).toBe("options");
    expect(t6.options).toHaveLength(4);
    expect(
      t6.options.every((opt) => opt.domain === "ride" && opt.meta.vehicle === "xl"),
    ).toBe(true);
  });

  it("Hindi food conversation asks missing quantities and books after confirmation", async () => {
    const sessionId = "conv-hindi-food";
    const t1 = await processAgentTurn({
      sessionId,
      text: "मुझे खाना मंगाना है",
      language: "hi",
    });
    expect(t1.phase).toBe("collecting");
    expect(t1.domain).toBe("food");

    // Items without quantities -> asks quantity
    const t1b = await processAgentTurn({
      sessionId,
      text: "दाल चावल और रोटी",
      language: "hi",
    });
    expect(t1b.phase).toBe("collecting");

    const t2 = await processAgentTurn({
      sessionId,
      text: "2 प्लेट दाल चावल और 4 रोटी",
      language: "hi",
    });
    expect(t2.phase).toBe("options");
    expect(t2.options).toHaveLength(4);

    const t3 = await processAgentTurn({
      sessionId,
      text: "पहला",
      language: "hi",
    });
    expect(t3.phase).toBe("confirm");

    const t4 = await processAgentTurn({
      sessionId,
      text: "हाँ",
      language: "hi",
    });
    expect(t4.phase).toBe("status");
    expect(t4.order?.domain).toBe("food");
  });

  it("Hindi Devanagari ride flow resolves places and books after confirmation", async () => {
    const sessionId = "conv-hindi-ride";
    const t1 = await processAgentTurn({
      sessionId,
      text: "चारबाग से गोमती नगर ऑटो बुक करना है",
      language: "hi",
    });
    expect(t1.phase).toBe("options");
    expect(t1.options).toHaveLength(4);

    const t2 = await processAgentTurn({
      sessionId,
      text: "दूसरा",
      language: "hi",
    });
    expect(t2.phase).toBe("confirm");

    const t3 = await processAgentTurn({
      sessionId,
      text: "हाँ",
      language: "hi",
    });
    expect(t3.phase).toBe("status");
    expect(t3.order?.domain).toBe("ride");
  });

  it("English grocery flow handles user saying 'no', changing mind, and wrong STT output", async () => {
    const sessionId = "conv-english-edge";

    // Garbled STT output at start -> helpful single prompt, never books
    const t0 = await processAgentTurn({
      sessionId,
      text: "blrgh mmm kzz",
      language: "en",
    });
    expect(t0.phase).toBe("collecting");
    expect(t0.order).toBeUndefined();

    // Order groceries without quantities -> asks quantity
    const t1a = await processAgentTurn({
      sessionId,
      text: "Order milk and bread",
      language: "en",
    });
    expect(t1a.phase).toBe("collecting");
    expect(t1a.domain).toBe("grocery");

    // Provide quantities
    const t1 = await processAgentTurn({
      sessionId,
      text: "2 liter and 1",
      language: "en",
    });
    expect(t1.phase).toBe("options");
    expect(t1.options).toHaveLength(4);

    // Pick second, then say "no"
    const t2 = await processAgentTurn({
      sessionId,
      text: "second",
      language: "en",
    });
    expect(t2.phase).toBe("confirm");

    const t3 = await processAgentTurn({
      sessionId,
      text: "no",
      language: "en",
    });
    expect(t3.phase).toBe("options");
    expect(t3.order).toBeUndefined();

    // User changes mind completely -> switches to auto ride
    const t4 = await processAgentTurn({
      sessionId,
      text: "Actually book an auto from Charbagh to Gomti Nagar",
      language: "en",
    });
    expect(t4.phase).toBe("options");
    expect(t4.domain).toBe("ride");

    const t5 = await processAgentTurn({
      sessionId,
      text: "first",
      language: "en",
    });
    expect(t5.phase).toBe("confirm");

    const t6 = await processAgentTurn({
      sessionId,
      text: "yes",
      language: "en",
    });
    expect(t6.phase).toBe("status");
    expect(t6.order?.domain).toBe("ride");

    // Repeat last order from another session -> loads read-back confirmation
    const tRepeat = await processAgentTurn({
      sessionId: "conv-english-repeat",
      text: "same as yesterday",
      language: "en",
    });
    expect(tRepeat.phase).toBe("confirm");
    expect(tRepeat.selectedOption?.domain).toBe("ride");
  });
});
