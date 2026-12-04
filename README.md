# Awaaz

Awaaz is a voice-first Progressive Web App (PWA) designed for senior citizens and everyday users to book rides, order food, and order groceries by speaking naturally in **Hindi (Devanagari)**, **English**, or **Hinglish (Roman Hindi)**.

All supply-side providers (rides, restaurants, grocery stores) are **mocked** for the MVP demo, behind a strict provider interface and registry so real APIs (Rapido, Uber, Zomato, Blinkit, ONDC) can be plugged in without changing the UI or agent logic.

## Features

- **Voice-first & accessible UI:** 148px centered mic button with live waveform, >= 22px body text (adjustable to Large / Extra Large), >= 64px touch targets, >= 7:1 contrast in Light and Dark modes, spoken captions, example chips, and text fallback.
- **Multilingual:** Instant switching between हिन्दी (Hindi), English, and Hinglish.
- **3 domains:**
  - **Rides:** bike, auto, cab (`MockRideProvider` + `MockGeocoder` with `"here / yahin"` GPS support and candidate disambiguation).
  - **Food:** Indian meals with quantities and itemized pricing (`MockFoodProvider`).
  - **Groceries:** daily staples with quantities/units (`MockGroceryProvider`).
- **Safety rules (server-enforced):**
  - `place_order` requires an explicit spoken or tapped confirmation immediately after a read-back summary.
  - Per-order spending limit (default ₹1000, configurable in Family Settings); orders above the limit require explicit family approval.
  - Auto-notification to the configured family contact on booking.
  - Always-visible **Call family** emergency button that logs a family alert and shares location (mock).
  - Order History screen and voice `"same as yesterday"` / `"wahi jo kal mangaya tha"` repeat ordering.

## Requirements

- Node.js 20.9 or newer
- npm
- Modern browser with microphone access for Web Speech API (Chrome / Edge / Safari); text input works in all browsers.

## Setup & Run Locally

```sh
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

### Environment Variables

| Variable                   | Description                                                                               | Default                 |
| -------------------------- | ----------------------------------------------------------------------------------------- | ----------------------- |
| `GEMINI_API_KEY`           | Server-side Google Gemini API key for real conversational AI + tool calling               | N/A                     |
| `GEMINI_MODEL`             | Gemini model name used by `src/server/agent/gemini.ts`                                    | `gemini-2.5-flash`      |
| `ANTHROPIC_API_KEY`        | Server-side Anthropic API key for Claude tool use (optional fallback if Gemini is unset)  | N/A                     |
| `ANTHROPIC_MODEL`          | Claude model identifier used by `src/server/agent/anthropic.ts` (never hardcoded)         | N/A                     |
| `AWAAZ_SPENDING_LIMIT_INR` | Default per-order spending limit in INR before family approval is required                | `1000`                  |
| `AWAAZ_DATA_FILE`          | Path to JSON storage file for users, family contacts, sessions, orders, and notifications | `.data/awaaz-demo.json` |

## Tests & Quality Checks

```sh
npm test              # Unit + Hindi/English/Hinglish conversation tests (Vitest)
npm run lint          # ESLint
npx tsc --noEmit      # Strict TypeScript check
npm run format:check  # Prettier check
npm run build         # Production Next.js build
```

## Architecture

```text
Voice UI (SttProvider / TtsProvider)
  └─> POST /api/agent (Claude API with 7 tools + local deterministic fallback)
        └─> Service Layer (src/server/agent/agent-service.ts)
              ├─> Guards: Turn confirmation check, Spending limit approval gate
              ├─> Storage: JsonRepository (src/server/storage/json-repository.ts)
              └─> ProviderRegistry (src/server/providers/provider-registry.ts)
                    ├─ ride:    MockRideProvider
                    ├─ food:    MockFoodProvider
                    └─ grocery: MockGroceryProvider
```

## Replacing a Mock Provider with a Real API (Rapido, Uber, Zomato, Blinkit, ONDC)

Every domain provider implements the identical `Provider` interface in `src/server/providers/provider.ts`:

```ts
export interface Provider<TSlots, TOption, TOrder> {
  readonly domain: "ride" | "food" | "grocery";
  readonly name: string;
  search(slots: TSlots): Promise<TOption[]>;
  confirm(optionId: string, userId: string): Promise<TOrder>;
  track(orderId: string): Promise<StatusEvent[]>;
}
```

To swap a mock provider for a real one (for example, `OndcFoodProvider` or `RapidoRideProvider`):

1. Create a class implementing `FoodProvider` (or `RideProvider` / `GroceryProvider`) in `src/server/providers/`, keeping API secrets in server environment variables.
2. Register it in `src/server/providers/provider-registry.ts`:

```ts
import { OndcFoodProvider } from "@/server/providers/ondc-food-provider";

providerRegistry.register(new OndcFoodProvider());
```

No changes are required in `/api/agent`, `agent-service.ts`, Claude tool definitions, or any React UI component.

### Swapping Speech-to-Text or Text-to-Speech

Implement `SttProvider` or `TtsProvider` from `src/features/voice/types.ts` (for example, wrapping Sarvam AI, Whisper, or Google Cloud STT) and instantiate it instead of `BrowserVoiceProvider` in `src/components/home-screen.tsx`.
