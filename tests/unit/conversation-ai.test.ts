import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { processAgentTurn } from "@/server/agent/agent-service";

describe("natural conversational companion and multi-turn history", () => {
  let tempDir = "";

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), "awaaz-ai-chat-"));
    process.env.AWAAZ_DATA_FILE = join(tempDir, "db.json");
    delete process.env.GEMINI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  afterEach(() => {
    delete process.env.AWAAZ_DATA_FILE;
    rmSync(tempDir, { recursive: true, force: true });
  });

  it("holds a natural multi-turn Hinglish conversation and tracks chat history", async () => {
    const sessionId = "chat-hinglish-01";

    const greet = await processAgentTurn({
      sessionId,
      text: "Namaste Awaaz, kaise ho?",
      language: "hinglish",
    });
    expect(greet.assistantText).toMatch(/theek hoon|Good|Namaste/iu);
    expect(greet.assistantText).not.toBe("Ride, khana ya kirana mein se kya chahiye?");
    expect(greet.messages).toHaveLength(2);

    const foodAdvice = await processAgentTurn({
      sessionId,
      text: "Mujhe bhookh lagi hai, kya khana chahiye?",
      language: "hinglish",
    });
    expect(foodAdvice.assistantText.toLowerCase()).toMatch(
      /dal chawal|poha|paratha|biryani/,
    );
    expect(foodAdvice.messages).toHaveLength(4);

    const followUp = await processAgentTurn({
      sessionId,
      text: "Haan batao",
      language: "hinglish",
    });
    expect(followUp.assistantText.toLowerCase()).toMatch(/dish|plate|restaurants/);
    expect(followUp.messages).toHaveLength(6);

    const realOrder = await processAgentTurn({
      sessionId,
      text: "2 plate dal chawal mangwa do",
      language: "hinglish",
    });
    expect(realOrder.phase).toBe("options");
    expect(realOrder.options).toHaveLength(4);
    expect(realOrder.messages).toHaveLength(8);
  });

  it("answers English capability and time queries conversationally", async () => {
    const sessionId = "chat-english-01";

    const identity = await processAgentTurn({
      sessionId,
      text: "Who are you and what can you do?",
      language: "en",
    });
    expect(identity.assistantText).toContain("Awaaz");
    expect(identity.assistantText).toContain("SaathiGo");
    expect(identity.order).toBeUndefined();

    const clock = await processAgentTurn({
      sessionId,
      text: "What time is it today?",
      language: "en",
    });
    expect(clock.assistantText).toMatch(/\d{1,2}:\d{2}/);
  });
});
