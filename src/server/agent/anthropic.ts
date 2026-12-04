import type { AppLanguage } from "@/features/voice/types";
import type { AgentSession } from "@/server/domain";

export interface ClaudeToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: "object";
    properties: Record<string, unknown>;
    required: string[];
  };
}

export type ClaudeBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: unknown }
  | { type: string; [key: string]: unknown };

interface ClaudeMessage {
  role: "user" | "assistant";
  content:
    | string
    | ClaudeBlock[]
    | { type: "tool_result"; tool_use_id: string; content: string }[];
}

interface ClaudeResponse {
  content: ClaudeBlock[];
  stop_reason?: string;
}

export const agentTools: ClaudeToolDefinition[] = [
  {
    name: "get_ride_options",
    description:
      "Search registered ride providers for options across all apps using validated vehicle (bike, auto, car, xl), pickup, and drop slots.",
    input_schema: {
      type: "object",
      properties: {
        vehicle: { type: "string", enum: ["bike", "auto", "car", "xl"] },
        pickup: { type: "string", minLength: 1 },
        drop: { type: "string", minLength: 1 },
      },
      required: ["vehicle", "pickup", "drop"],
    },
  },
  {
    name: "get_food_options",
    description:
      "Search registered food providers for three meal options from spoken items and quantities.",
    input_schema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: {
              name: { type: "string", minLength: 1 },
              quantity: { type: "integer", minimum: 1 },
              unit: { type: "string" },
            },
            required: ["name", "quantity"],
          },
        },
      },
      required: ["items"],
    },
  },
  {
    name: "get_grocery_options",
    description:
      "Search registered grocery providers for three store options from spoken items and quantities.",
    input_schema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: {
              name: { type: "string", minLength: 1 },
              quantity: { type: "integer", minimum: 1 },
              unit: { type: "string" },
            },
            required: ["name", "quantity"],
          },
        },
      },
      required: ["items"],
    },
  },
  {
    name: "get_courier_options",
    description:
      "Search courier and parcel delivery providers using packageType, pickup, and drop.",
    input_schema: {
      type: "object",
      properties: {
        packageType: { type: "string", minLength: 1 },
        pickup: { type: "string", minLength: 1 },
        drop: { type: "string", minLength: 1 },
      },
      required: ["packageType", "pickup", "drop"],
    },
  },
  {
    name: "ask_user",
    description:
      "Ask ONE short, simple question in the user's language when any required detail is missing or ambiguous.",
    input_schema: {
      type: "object",
      properties: {
        question: { type: "string", minLength: 1, maxLength: 180 },
        slot: { type: "string" },
        candidates: { type: "array", items: { type: "string" } },
      },
      required: ["question"],
    },
  },
  {
    name: "place_order",
    description:
      "Place a selected order ONLY after the user explicitly said or tapped yes to the immediately preceding read-back.",
    input_schema: {
      type: "object",
      properties: {
        optionId: { type: "string", minLength: 1 },
      },
      required: ["optionId"],
    },
  },
  {
    name: "repeat_last_order",
    description:
      "Load the user's most recent order (same as yesterday) for read-back and confirmation.",
    input_schema: {
      type: "object",
      properties: {
        domain: { type: "string", enum: ["ride", "food", "grocery", "courier"] },
      },
      required: [],
    },
  },
  {
    name: "call_family",
    description: "Trigger an emergency family call and share the user's location (demo).",
    input_schema: {
      type: "object",
      properties: {
        reason: { type: "string" },
      },
      required: [],
    },
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseClaudeResponse(value: unknown): ClaudeResponse | null {
  if (!isRecord(value) || !Array.isArray(value.content)) {
    return null;
  }
  const content: ClaudeBlock[] = [];
  for (const item of value.content) {
    if (!isRecord(item) || typeof item.type !== "string") {
      continue;
    }
    if (item.type === "text" && typeof item.text === "string") {
      content.push({ type: "text", text: item.text });
    } else if (
      item.type === "tool_use" &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      "input" in item
    ) {
      content.push({
        type: "tool_use",
        id: item.id,
        name: item.name,
        input: item.input,
      });
    } else {
      content.push(item as ClaudeBlock);
    }
  }
  return {
    content,
    stop_reason: typeof value.stop_reason === "string" ? value.stop_reason : undefined,
  };
}

async function createClaudeMessage(
  apiKey: string,
  model: string,
  system: string,
  messages: ClaudeMessage[],
  includeTools: boolean,
): Promise<ClaudeResponse | null> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "anthropic-version": "2023-06-01",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      model,
      max_tokens: 380,
      system,
      messages,
      ...(includeTools ? { tools: agentTools } : {}),
    }),
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) {
    return null;
  }
  const body: unknown = await response.json();
  return parseClaudeResponse(body);
}

function safeTextFrom(
  response: ClaudeResponse | null,
  allowDigits: boolean,
): string | null {
  if (!response) {
    return null;
  }
  const text = response.content
    .filter((block): block is { type: "text"; text: string } => block.type === "text")
    .map((block) => block.text.trim())
    .filter(Boolean)
    .join(" ");
  if (!text) {
    return null;
  }
  if (
    !allowDigits &&
    /₹|\b\d+\b|rupees?|rupee|rupaye|rupya|cost|price|fare|रुपये|रुपए|रुपया|किराया|पैसे/iu.test(
      text,
    )
  ) {
    return null;
  }
  return text.slice(0, 220);
}

function languageName(language: AppLanguage): string {
  if (language === "hi") {
    return "Hindi (Devanagari script)";
  }
  if (language === "hinglish") {
    return "Hinglish (Roman Hindi)";
  }
  return "Indian English";
}

export interface ToolExecutionOutcome {
  toolResultJson: string;
  overrideReply?: string;
  terminal?: boolean;
}

export interface ClaudeAgentTurnResult {
  reply: string | null;
  handledByTool: boolean;
}

export async function runClaudeToolTurn(params: {
  userText: string;
  language: AppLanguage;
  session: AgentSession;
  executeTool: (name: string, input: unknown) => Promise<ToolExecutionOutcome>;
}): Promise<ClaudeAgentTurnResult | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  const model = process.env.ANTHROPIC_MODEL?.trim();
  if (!apiKey || !model) {
    return null;
  }

  const stateSummary = {
    phase: params.session.phase,
    activeDomain: params.session.activeDomain,
    rideSlots: params.session.slots,
    foodSlots: params.session.foodSlots,
    grocerySlots: params.session.grocerySlots,
    awaitingSlot: params.session.awaitingSlot,
    pendingLocationChoice: params.session.pendingLocationChoice,
    hasPendingConfirmation: Boolean(params.session.pendingConfirmation),
    optionIds: params.session.options.map((option) => ({
      id: option.id,
      provider: option.provider,
      title: option.title,
    })),
  };

  const system =
    "You are Awaaz, a warm conversational voice companion in India. " +
    `Respond only in ${languageName(params.language)}. ` +
    "You can hold natural conversations, answer everyday questions, suggest meals or Lucknow travel ideas, and help book rides (bike/auto/car/xl), order food, order groceries, repeat their last order, or call family. " +
    `Current session state: ${JSON.stringify(stateSummary)}. ` +
    "Rules: (1) Only call tools when the user wants booking, order, repeat, or family call actions; for general chat, answer naturally in 1-3 short sentences without markdown. " +
    "(2) Ask one short question via ask_user if booking details are missing. " +
    "(3) Never invent or state prices; tools provide prices. " +
    "(4) Call place_order only when hasPendingConfirmation is true and the user said yes in this message.";

  const recentHistory = (params.session.history ?? []).slice(-8);
  const messages: ClaudeMessage[] = [];
  for (const turn of recentHistory) {
    const role = turn.role === "assistant" ? "assistant" : "user";
    if (messages.length === 0 && role !== "user") {
      continue;
    }
    const prev = messages[messages.length - 1];
    if (prev && prev.role === role) {
      continue;
    }
    messages.push({ role, content: turn.text });
  }
  if (messages[messages.length - 1]?.role === "user") {
    messages.pop();
  }
  messages.push({ role: "user", content: params.userText });

  try {
    let handledByTool = false;
    let overrideReply: string | undefined;

    for (let step = 0; step < 3; step += 1) {
      const response = await createClaudeMessage(apiKey, model, system, messages, true);
      if (!response) {
        return null;
      }

      const toolUses = response.content.filter(
        (block): block is Extract<ClaudeBlock, { type: "tool_use" }> =>
          block.type === "tool_use",
      );

      if (toolUses.length === 0) {
        return {
          reply: overrideReply ?? safeTextFrom(response, false),
          handledByTool,
        };
      }

      messages.push({ role: "assistant", content: response.content });
      const toolResults: {
        type: "tool_result";
        tool_use_id: string;
        content: string;
      }[] = [];

      let shouldStop = false;
      for (const toolUse of toolUses) {
        handledByTool = true;
        const outcome = await params.executeTool(toolUse.name, toolUse.input);
        if (outcome.overrideReply) {
          overrideReply = outcome.overrideReply;
        }
        if (outcome.terminal) {
          shouldStop = true;
        }
        toolResults.push({
          type: "tool_result",
          tool_use_id: toolUse.id,
          content: outcome.toolResultJson,
        });
      }

      messages.push({ role: "user", content: toolResults });

      if (shouldStop) {
        if (overrideReply) {
          return { reply: overrideReply, handledByTool };
        }
        const finalResponse = await createClaudeMessage(
          apiKey,
          model,
          system,
          messages,
          false,
        );
        return {
          reply: safeTextFrom(finalResponse, false),
          handledByTool,
        };
      }
    }

    return { reply: overrideReply ?? null, handledByTool };
  } catch {
    return null;
  }
}
