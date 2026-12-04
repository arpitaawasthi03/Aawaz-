import type { RideVehicle } from "@/types/agent";

export type {
  DomainProviderMap as RideProviderRegistry,
  RideProvider,
} from "@/server/providers/provider";
export type { RideSearchSlots as RideSearchInput } from "@/server/providers/mock-ride-provider";

export function assertRideVehicle(value: string): value is RideVehicle {
  return value === "bike" || value === "auto" || value === "car" || value === "xl";
}
