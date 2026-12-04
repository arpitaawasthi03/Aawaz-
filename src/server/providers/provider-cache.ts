import type { Coordinates, Order, ProviderOption } from "@/types/agent";

interface ProviderCache {
  options: Map<string, ProviderOption>;
  orders: Map<string, Order>;
  coordinatesBySession: Map<string, Coordinates>;
}

declare global {
  var awaazProviderCache: ProviderCache | undefined;
}

export const providerCache: ProviderCache =
  globalThis.awaazProviderCache ??
  (globalThis.awaazProviderCache = {
    options: new Map(),
    orders: new Map(),
    coordinatesBySession: new Map(),
  });
