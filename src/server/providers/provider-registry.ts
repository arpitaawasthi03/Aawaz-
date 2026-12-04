import type { Domain } from "@/types/agent";
import type { DomainProviderMap } from "@/server/providers/provider";
import { MockCourierProvider } from "@/server/providers/mock-courier-provider";
import { MockFoodProvider } from "@/server/providers/mock-food-provider";
import { MockGroceryProvider } from "@/server/providers/mock-grocery-provider";
import { MockRideProvider } from "@/server/providers/mock-ride-provider";

export class ProviderRegistry {
  private readonly providers: DomainProviderMap;

  constructor(initial?: Partial<DomainProviderMap>) {
    this.providers = {
      ride: initial?.ride ?? new MockRideProvider(),
      food: initial?.food ?? new MockFoodProvider(),
      grocery: initial?.grocery ?? new MockGroceryProvider(),
      courier: initial?.courier ?? new MockCourierProvider(),
    };
  }

  register<D extends Domain>(provider: DomainProviderMap[D]): void {
    switch (provider.domain) {
      case "ride":
        this.providers.ride = provider as DomainProviderMap["ride"];
        return;
      case "food":
        this.providers.food = provider as DomainProviderMap["food"];
        return;
      case "grocery":
        this.providers.grocery = provider as DomainProviderMap["grocery"];
        return;
      case "courier":
        this.providers.courier = provider as DomainProviderMap["courier"];
        return;
    }
  }

  get<D extends Domain>(domain: D): DomainProviderMap[D] {
    return this.providers[domain];
  }

  all(): DomainProviderMap {
    return this.providers;
  }
}

declare global {
  var awaazProviderRegistry: ProviderRegistry | undefined;
}

export const providerRegistry =
  globalThis.awaazProviderRegistry ??
  (globalThis.awaazProviderRegistry = new ProviderRegistry());

export function getProviders(): DomainProviderMap {
  return providerRegistry.all();
}

export function getProviderCapabilities(): {
  mode: "mock" | "ondc";
  ondcConfigured: boolean;
  domains: Domain[];
} {
  const gatewayUrl = process.env.ONDC_GATEWAY_URL?.trim();
  const mode =
    process.env.AWAAZ_PROVIDER_MODE === "ondc" && Boolean(gatewayUrl) ? "ondc" : "mock";
  return {
    mode,
    ondcConfigured: Boolean(gatewayUrl),
    domains: ["ride", "food", "grocery", "courier"],
  };
}
