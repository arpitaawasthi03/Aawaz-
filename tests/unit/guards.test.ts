import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { processAgentTurn } from "@/server/agent/agent-service";

describe("confirmation guard", () => {
  let tempDir = "";

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), "awaaz-guards-"));
    process.env.AWAAZ_DATA_FILE = join(tempDir, "db.json");
    delete process.env.GEMINI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  afterEach(() => {
    delete process.env.AWAAZ_DATA_FILE;
    rmSync(tempDir, { recursive: true, force: true });
  });

  it("blocks booking when user says yes without an immediately preceding option read-back", async () => {
    const sessionId = "guard-sess-001";
    const r1 = await processAgentTurn({
      sessionId,
      text: "yes",
      language: "en",
    });
    expect(r1.phase).toBe("collecting");
    expect(r1.order).toBeUndefined();

    // Reach options, do NOT select one yet, say yes -> still must not book
    await processAgentTurn({
      sessionId,
      text: "Order 2 plate dal chawal",
      language: "en",
    });
    const r3 = await processAgentTurn({
      sessionId,
      text: "yes",
      language: "en",
    });
    expect(r3.phase).toBe("options");
    expect(r3.order).toBeUndefined();
  });

  it("completes order cleanly once explicit confirmation is given", async () => {
    const sessionId = "confirm-sess-001";
    const s1 = await processAgentTurn({
      sessionId,
      text: "Order 2 plate dal chawal and 4 roti",
      language: "en",
    });
    expect(s1.phase).toBe("options");

    const s2 = await processAgentTurn({
      sessionId,
      text: "first",
      language: "en",
    });
    expect(s2.phase).toBe("confirm");

    const s3 = await processAgentTurn({
      sessionId,
      text: "yes",
      language: "en",
    });
    expect(s3.phase).toBe("status");
    expect(s3.order?.status).toBe("confirmed");
    expect(s3.order?.familyApproval).toBe("not_required");
  });
});
