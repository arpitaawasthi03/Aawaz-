import type { AppLanguage } from "@/features/voice/types";
import type { AgentSession } from "@/server/domain";
import type { ToolExecutionOutcome } from "@/server/agent/anthropic";

interface GeminiFunctionDeclaration {
  name: string;
  description: string;
  parameters: {
    type: "OBJECT";
    properties: Record<string, unknown>;
    required?: string[];
  };
}

type GeminiPart =
  | { text: string; thoughtSignature?: string }
  | {
      functionCall: { name: string; args?: Record<string, unknown> };
      thoughtSignature?: string;
    }
  | { functionResponse: { name: string; response: Record<string, unknown> } };

interface GeminiContent {
  role: "user" | "model" | "function";
  parts: GeminiPart[];
}

const geminiDeclarations: GeminiFunctionDeclaration[] = [
  {
    name: "get_ride_options",
    description:
      "Search registered ride providers for options across all apps using validated vehicle (bike, auto, car, xl), pickup, and drop slots.",
    parameters: {
      type: "OBJECT",
      properties: {
        vehicle: { type: "STRING", enum: ["bike", "auto", "car", "xl"] },
        pickup: { type: "STRING" },
        drop: { type: "STRING" },
      },
      required: ["vehicle", "pickup", "drop"],
    },
  },
  {
    name: "get_food_options",
    description:
      "Search registered food providers for meal options from items and quantities.",
    parameters: {
      type: "OBJECT",
      properties: {
        items: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              name: { type: "STRING" },
              quantity: { type: "INTEGER" },
              unit: { type: "STRING" },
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
      "Search registered grocery providers for store options from items and quantities.",
    parameters: {
      type: "OBJECT",
      properties: {
        items: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              name: { type: "STRING" },
              quantity: { type: "INTEGER" },
              unit: { type: "STRING" },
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
      "Search registered parcel and courier partners using pickup, drop, and packageType (Documents, Keys, Tiffin, Small Parcel, Box).",
    parameters: {
      type: "OBJECT",
      properties: {
        packageType: { type: "STRING" },
        pickup: { type: "STRING" },
        drop: { type: "STRING" },
      },
      required: ["packageType", "pickup", "drop"],
    },
  },
  {
    name: "ask_user",
    description:
      "Ask ONE short question when booking details are missing or a location is unclear.",
    parameters: {
      type: "OBJECT",
      properties: {
        question: { type: "STRING" },
        slot: { type: "STRING" },
        candidates: { type: "ARRAY", items: { type: "STRING" } },
      },
      required: ["question"],
    },
  },
  {
    name: "place_order",
    description:
      "Place a selected order ONLY after the user explicitly confirmed yes to the read-back.",
    parameters: {
      type: "OBJECT",
      properties: {
        optionId: { type: "STRING" },
      },
      required: ["optionId"],
    },
  },
  {
    name: "repeat_last_order",
    description: "Load the user's most recent order for read-back and confirmation.",
    parameters: {
      type: "OBJECT",
      properties: {
        domain: { type: "STRING", enum: ["ride", "food", "grocery", "courier"] },
      },
    },
  },
  {
    name: "call_family",
    description: "Trigger an emergency family call and share the user's location.",
    parameters: {
      type: "OBJECT",
      properties: {
        reason: { type: "STRING" },
      },
    },
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function languageLabel(language: AppLanguage): string {
  if (language === "hi") {
    return "natural conversational Hindi (Devanagari script)";
  }
  if (language === "hinglish") {
    return "natural conversational Hinglish (Roman Hindi mixed with everyday English)";
  }
  return "natural conversational Indian English";
}

function extractGeminiParts(body: unknown): GeminiPart[] {
  if (!isRecord(body) || !Array.isArray(body.candidates)) {
    return [];
  }
  const first = body.candidates[0];
  if (
    !isRecord(first) ||
    !isRecord(first.content) ||
    !Array.isArray(first.content.parts)
  ) {
    return [];
  }
  const parts: GeminiPart[] = [];
  for (const part of first.content.parts) {
    if (!isRecord(part)) {
      continue;
    }
    const thoughtSignature =
      typeof part.thoughtSignature === "string" ? part.thoughtSignature : undefined;
    if (typeof part.text === "string" && part.text.trim()) {
      parts.push(
        thoughtSignature
          ? { text: part.text.trim(), thoughtSignature }
          : { text: part.text.trim() },
      );
    } else if (
      isRecord(part.functionCall) &&
      typeof part.functionCall.name === "string"
    ) {
      parts.push({
        functionCall: {
          name: part.functionCall.name,
          args: isRecord(part.functionCall.args) ? part.functionCall.args : {},
        },
        ...(thoughtSignature ? { thoughtSignature } : {}),
      });
    }
  }
  return parts;
}

async function generateGeminiContent(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  contents: GeminiContent[];
  includeTools: boolean;
}): Promise<GeminiPart[] | null> {
  const candidates = Array.from(
    new Set([params.model, "gemini-3.5-flash-lite", "gemini-flash-latest"]),
  );

  for (const candidateModel of candidates) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      candidateModel,
    )}:generateContent`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": params.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: params.systemInstruction }],
        },
        contents: params.contents,
        ...(params.includeTools
          ? { tools: [{ functionDeclarations: geminiDeclarations }] }
          : {}),
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 320,
        },
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (response.status === 404) {
      continue;
    }
    if (!response.ok) {
      return null;
    }
    const data: unknown = await response.json();
    return extractGeminiParts(data);
  }
  return null;
}

export interface GeminiTurnResult {
  reply: string | null;
  handledByTool: boolean;
}

export async function runGeminiToolTurn(params: {
  userText: string;
  language: AppLanguage;
  session: AgentSession;
  executeTool: (name: string, input: unknown) => Promise<ToolExecutionOutcome>;
}): Promise<GeminiTurnResult | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

  const stateSummary = {
    phase: params.session.phase,
    activeDomain: params.session.activeDomain,
    rideSlots: params.session.slots,
    foodSlots: params.session.foodSlots,
    grocerySlots: params.session.grocerySlots,
    courierSlots: params.session.courierSlots,
    awaitingSlot: params.session.awaitingSlot,
    hasPendingConfirmation: Boolean(params.session.pendingConfirmation),
    optionIds: params.session.options.map((option) => ({
      id: option.id,
      provider: option.provider,
      title: option.title,
    })),
  };

  const systemInstruction =
    "You are Awaaz, a warm, natural, genuinely conversational voice companion (like Gemini Live). " +
    `Always respond in ${languageLabel(params.language)}. ` +
    "Engage in real two-way conversation rather than acting like a rigid form or repeating blunt error phrases. Acknowledge what the user just asked or said, answer general questions naturally, offer helpful suggestions about meals, rides, parcels/couriers, or Lucknow places, and remember earlier turns. " +
    "If the user says 'my current location' or an unclear pickup/drop location during a booking, do NOT say 'Place not found' robotically: warmly guide them to tap the GPS button next to the send box or name any nearby landmark (like Hazratganj, Charbagh, Gomti Nagar, or Indira Nagar). " +
    "When the user clearly wants to book a ride (bike/auto/car/xl), food, groceries, send a courier parcel, or repeat a past order, call the appropriate tool cleanly. " +
    `Session state: ${JSON.stringify(stateSummary)}. ` +
    "Safety: Never invent prices or confirm orders without calling tools; only call place_order when hasPendingConfirmation is true and the user clearly said yes. Never claim you have set a pickup, drop, or order unless a tool succeeded in this turn. " +
    "Keep spoken replies warm, conversational, and concise (1 to 3 natural sentences, plain text without markdown bullets or asterisks).";

  const recentHistory = (params.session.history ?? [])
    .slice(-6)
    .map<GeminiContent>((turn) => ({
      role: turn.role === "assistant" ? "model" : "user",
      parts: [{ text: turn.text }],
    }));

  const contents: GeminiContent[] = [
    ...recentHistory,
    { role: "user", parts: [{ text: params.userText }] },
  ];

  try {
    let handledByTool = false;
    let overrideReply: string | undefined;

    for (let step = 0; step < 3; step += 1) {
      const parts = await generateGeminiContent({
        apiKey,
        model,
        systemInstruction,
        contents,
        includeTools: true,
      });
      if (!parts) {
        return null;
      }

      const functionCalls = parts.filter(
        (part): part is Extract<GeminiPart, { functionCall: unknown }> =>
          "functionCall" in part,
      );

      if (functionCalls.length === 0) {
        const textReply = parts
          .filter((part): part is { text: string } => "text" in part)
          .map((part) => part.text)
          .join(" ")
          .replace(/[*_`#]/g, "")
          .trim();
        return {
          reply: overrideReply ?? (textReply || null),
          handledByTool,
        };
      }

      contents.push({ role: "model", parts });

      let shouldStop = false;
      const responseParts: GeminiPart[] = [];
      for (const call of functionCalls) {
        handledByTool = true;
        const outcome = await params.executeTool(
          call.functionCall.name,
          call.functionCall.args ?? {},
        );
        if (outcome.overrideReply) {
          overrideReply = outcome.overrideReply;
        }
        if (outcome.terminal) {
          shouldStop = true;
        }
        let parsedResult: Record<string, unknown>;
        try {
          parsedResult = JSON.parse(outcome.toolResultJson) as Record<string, unknown>;
        } catch {
          parsedResult = { result: outcome.toolResultJson };
        }
        responseParts.push({
          functionResponse: {
            name: call.functionCall.name,
            response: parsedResult,
          },
        });
      }

      contents.push({ role: "function", parts: responseParts });

      if (shouldStop) {
        // Avoid a redundant second LLM round-trip when deterministic tool results already provide the spoken reply.
        return {
          reply: overrideReply ?? null,
          handledByTool,
        };
      }
    }

    return { reply: overrideReply ?? null, handledByTool };
  } catch {
    return null;
  }
}
