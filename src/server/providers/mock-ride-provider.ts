import { randomUUID } from "node:crypto";
import type {
  Coordinates,
  Order,
  RideOption,
  RideSlots,
  RideVehicle,
  StatusEvent,
} from "@/types/agent";
import type { RideProvider } from "@/server/providers/provider";
import {
  calculateDistanceKm,
  coordinatesForKnownPlace,
} from "@/server/providers/mock-geocoder";
import { providerCache } from "@/server/providers/provider-cache";
import {
  buildTimelineEvents,
  lookupOptionById,
  lookupOrderById,
  type TimelineStep,
} from "@/server/providers/provider-helpers";

const fleetByVehicle = {
  bike: [
    { provider: "Rapido Bike (demo)", multiplier: 1.0, etaMin: 4 },
    { provider: "Uber Moto (demo)", multiplier: 1.08, etaMin: 5 },
    { provider: "Ola Bike (demo)", multiplier: 1.12, etaMin: 6 },
    { provider: "Namma Yatri Bike (demo)", multiplier: 0.96, etaMin: 7 },
  ],
  auto: [
    { provider: "Namma Yatri Auto (demo)", multiplier: 0.96, etaMin: 6 },
    { provider: "Rapido Auto (demo)", multiplier: 1.0, etaMin: 5 },
    { provider: "Ola Auto (demo)", multiplier: 1.09, etaMin: 7 },
    { provider: "Uber Auto (demo)", multiplier: 1.14, etaMin: 5 },
  ],
  car: [
    { provider: "Namma Yatri Cab (demo)", multiplier: 0.95, etaMin: 8 },
    { provider: "Rapido Cab (demo)", multiplier: 1.0, etaMin: 7 },
    { provider: "Ola Mini (demo)", multiplier: 1.08, etaMin: 6 },
    { provider: "Uber Go (demo)", multiplier: 1.16, etaMin: 5 },
  ],
  xl: [
    { provider: "Namma Yatri XL (demo)", multiplier: 0.96, etaMin: 9 },
    { provider: "Rapido Cab XL (demo)", multiplier: 1.02, etaMin: 8 },
    { provider: "Ola Prime SUV (demo)", multiplier: 1.1, etaMin: 7 },
    { provider: "Uber XL (demo)", multiplier: 1.18, etaMin: 6 },
  ],
} as const;

const vehicleBaseFare = {
  bike: 18,
  auto: 32,
  car: 65,
  xl: 110,
} as const;

const vehicleRatePerKm = {
  bike: 9,
  auto: 14,
  car: 19,
  xl: 27,
} as const;

const rideTimeline: readonly TimelineStep[] = [
  {
    afterSeconds: 0,
    status: "confirmed",
    title: "Ride booked",
    detail: "We confirmed your ride.",
  },
  {
    afterSeconds: 5,
    status: "driver_assigned",
    title: "Driver assigned",
    detail: "Your driver is heading to pickup.",
  },
  {
    afterSeconds: 20,
    status: "driver_arriving",
    title: "Driver arriving",
    detail: "Your driver reached near pickup.",
  },
  {
    afterSeconds: 45,
    status: "in_progress",
    title: "Ride started",
    detail: "You are on the way.",
  },
  {
    afterSeconds: 90,
    status: "completed",
    title: "Ride complete",
    detail: "You reached your destination.",
  },
];

export interface RideSearchSlots extends RideSlots {
  pickupCoordinates?: Coordinates;
  dropCoordinates?: Coordinates;
}

export class MockRideProvider implements RideProvider {
  readonly domain = "ride" as const;
  readonly name = "mock-ride-provider";

  async search(slots: RideSearchSlots): Promise<RideOption[]> {
    const { pickup, drop } = slots;
    const rawVehicle = slots.vehicle as string | null;
    const vehicle: RideVehicle | null =
      rawVehicle === "cab"
        ? "car"
        : rawVehicle === "bike" ||
            rawVehicle === "auto" ||
            rawVehicle === "car" ||
            rawVehicle === "xl"
          ? rawVehicle
          : null;
    if (!vehicle || !pickup || !drop) {
      return [];
    }

    const pickupCoordinates = slots.pickupCoordinates ?? coordinatesForKnownPlace(pickup);
    const dropCoordinates = slots.dropCoordinates ?? coordinatesForKnownPlace(drop);
    if (!pickupCoordinates || !dropCoordinates) {
      return [];
    }

    const distanceKm = calculateDistanceKm(pickupCoordinates, dropCoordinates);
    const base = vehicleBaseFare[vehicle] + vehicleRatePerKm[vehicle] * distanceKm;

    const options: RideOption[] = fleetByVehicle[vehicle]
      .map((provider, index) => ({
        id: "ride-" + vehicle + "-" + (index + 1) + "-" + Math.round(distanceKm * 10),
        domain: "ride" as const,
        provider: provider.provider,
        title: this.vehicleTitle(vehicle),
        price: Math.round((base * provider.multiplier) / 5) * 5,
        etaMin: provider.etaMin + Math.max(0, Math.round(distanceKm / 8)),
        meta: {
          vehicle,
          pickup,
          drop,
          distanceKm: Math.round(distanceKm * 10) / 10,
        },
      }))
      .sort((left, right) => left.price - right.price)
      .map((option, index) => ({
        ...option,
        meta: { ...option.meta },
        id: option.id + "-" + index,
      }));

    for (const option of options) {
      providerCache.options.set(option.id, option);
    }
    return options;
  }

  async confirm(optionId: string, userId: string): Promise<Order> {
    const option = await lookupOptionById(optionId);
    if (!option || option.domain !== "ride") {
      throw new Error("Ride option not found: " + optionId);
    }
    const order: Order = {
      id: "order-" + randomUUID(),
      userId,
      domain: "ride",
      option,
      status: "confirmed",
      createdAt: new Date().toISOString(),
      familyApproval: option.price > 1000 ? "mock_approved" : "not_required",
    };
    providerCache.orders.set(order.id, order);
    return order;
  }

  async track(orderId: string): Promise<StatusEvent[]> {
    const order = await lookupOrderById(orderId);
    if (!order) {
      return [];
    }
    return buildTimelineEvents(order.createdAt, rideTimeline);
  }

  private vehicleTitle(vehicle: RideVehicle): string {
    if (vehicle === "bike") {
      return "Bike ride";
    }
    if (vehicle === "auto") {
      return "Auto ride";
    }
    if (vehicle === "xl") {
      return "XL Car ride";
    }
    return "Car ride";
  }
}
