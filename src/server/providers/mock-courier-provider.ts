import { randomUUID } from "node:crypto";
import type { CourierOption, CourierSlots, Order, StatusEvent } from "@/types/agent";
import type { CourierProvider } from "@/server/providers/provider";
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

interface CourierFleetSpec {
  provider: string;
  multiplier: number;
  etaMin: number;
  weightLimitKg: number;
}

const courierFleet: readonly CourierFleetSpec[] = [
  { provider: "SaathiGo Parcel", multiplier: 0.92, etaMin: 18, weightLimitKg: 10 },
  { provider: "Porter Express", multiplier: 1.0, etaMin: 16, weightLimitKg: 15 },
  { provider: "Shadowfax Flash", multiplier: 1.06, etaMin: 14, weightLimitKg: 8 },
  { provider: "Delhivery Direct", multiplier: 1.15, etaMin: 22, weightLimitKg: 20 },
];

const courierTimeline: readonly TimelineStep[] = [
  {
    afterSeconds: 0,
    status: "confirmed",
    title: "Parcel booked",
    detail: "Courier request confirmed.",
  },
  {
    afterSeconds: 6,
    status: "pickup_assigned",
    title: "Partner assigned",
    detail: "A delivery partner is heading to pickup.",
  },
  {
    afterSeconds: 14,
    status: "picked_up",
    title: "Parcel picked up",
    detail: "Package collected securely at pickup.",
  },
  {
    afterSeconds: 24,
    status: "in_transit",
    title: "In transit",
    detail: "Courier partner is on the way to destination.",
  },
  {
    afterSeconds: 36,
    status: "delivered",
    title: "Delivered",
    detail: "Package handed over safely.",
  },
];

function packageBaseRate(packageType: string): number {
  const normalized = packageType.toLocaleLowerCase("en-IN");
  if (/doc|paper|envelope|keys|chabi/u.test(normalized)) {
    return 45;
  }
  if (/box|luggage|heavy|carton|dabba/u.test(normalized)) {
    return 85;
  }
  return 60;
}

export class MockCourierProvider implements CourierProvider {
  readonly domain = "courier" as const;
  readonly name = "mock-courier-aggregator";

  async search(slots: CourierSlots): Promise<CourierOption[]> {
    const packageType = slots.packageType?.trim() || "Parcel package";
    const pickup = slots.pickup?.trim() || "Hazratganj, Lucknow";
    const drop = slots.drop?.trim() || "Gomti Nagar, Lucknow";

    const pickupCoordinates = slots.pickupCoordinates ??
      coordinatesForKnownPlace(pickup) ?? { latitude: 26.852, longitude: 80.946 };
    const dropCoordinates = slots.dropCoordinates ??
      coordinatesForKnownPlace(drop) ?? { latitude: 26.851, longitude: 81.008 };

    const distanceKm = calculateDistanceKm(pickupCoordinates, dropCoordinates);
    const baseFare = packageBaseRate(packageType) + distanceKm * 11;

    const options: CourierOption[] = courierFleet
      .map((spec, index) => ({
        id: `courier-${index + 1}-${Math.round(distanceKm * 10)}`,
        domain: "courier" as const,
        provider: spec.provider,
        title: `${packageType} · Express Courier`,
        price: Math.round((baseFare * spec.multiplier) / 5) * 5,
        etaMin: spec.etaMin + Math.max(0, Math.round(distanceKm * 2)),
        meta: {
          packageType,
          pickup,
          drop,
          distanceKm: Math.round(distanceKm * 10) / 10,
          weightLimitKg: spec.weightLimitKg,
        },
      }))
      .sort((a, b) => a.price - b.price)
      .map((option, index) => ({
        ...option,
        id: `${option.id}-${index}`,
      }));

    for (const option of options) {
      providerCache.options.set(option.id, option);
    }
    return options;
  }

  async confirm(optionId: string, userId: string): Promise<Order> {
    const option = await lookupOptionById(optionId);
    if (!option || option.domain !== "courier") {
      throw new Error("Courier option not found: " + optionId);
    }
    const order: Order = {
      id: "order-" + randomUUID(),
      userId,
      domain: "courier",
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
    return buildTimelineEvents(order.createdAt, courierTimeline);
  }
}
