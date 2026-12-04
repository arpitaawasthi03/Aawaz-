import type { AppLanguage } from "@/features/voice/types";
import { getOrderStatus } from "@/server/agent/agent-service";

export const runtime = "nodejs";

function parseLanguage(value: string | null): AppLanguage {
  if (value === "hi" || value === "hinglish") {
    return value;
  }
  return "en";
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const language = parseLanguage(new URL(request.url).searchParams.get("language"));
  const initial = await getOrderStatus(id, language);

  if (!initial) {
    return new Response(JSON.stringify({ error: "Order not found." }), {
      status: 404,
      headers: { "content-type": "application/json" },
    });
  }

  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const sendSnapshot = async () => {
        const snapshot = await getOrderStatus(id, language);
        if (!snapshot) {
          controller.close();
          if (timer) clearInterval(timer);
          return;
        }
        const payload = `data: ${JSON.stringify(snapshot)}\n\n`;
        controller.enqueue(encoder.encode(payload));

        const status = snapshot.order.status;
        if (status === "completed" || status === "delivered" || status === "cancelled") {
          if (timer) clearInterval(timer);
          controller.close();
        }
      };

      await sendSnapshot();
      timer = setInterval(() => {
        void sendSnapshot().catch(() => {
          if (timer) clearInterval(timer);
        });
      }, 2500);
    },
    cancel() {
      if (timer) clearInterval(timer);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
