import { randomUUID } from "node:crypto";
import type {
  FoodOption,
  FoodSlots,
  ItemBreakdown,
  Order,
  OrderItem,
  StatusEvent,
} from "@/types/agent";
import type { FoodProvider } from "@/server/providers/provider";
import { providerCache } from "@/server/providers/provider-cache";
import {
  buildTimelineEvents,
  deterministicFallbackPrice,
  lookupOptionById,
  lookupOrderById,
  slugifyKey,
  type TimelineStep,
} from "@/server/providers/provider-helpers";

const foodCatalog: { aliases: string[]; unitPrice: number }[] = [
  { aliases: ["dal chawal", "dal rice", "दाल चावल"], unitPrice: 110 },
  { aliases: ["dal", "dal tadka", "दाल"], unitPrice: 95 },
  { aliases: ["roti", "chapati", "chapatti", "रोटी", "चपाती"], unitPrice: 15 },
  { aliases: ["naan", "butter naan", "नान"], unitPrice: 35 },
  { aliases: ["paratha", "aloo paratha", "पराठा"], unitPrice: 55 },
  { aliases: ["paneer", "paneer butter masala", "shahi paneer", "पनीर"], unitPrice: 185 },
  { aliases: ["thali", "veg thali", "special thali", "थाली"], unitPrice: 165 },
  { aliases: ["khichdi", "moong dal khichdi", "खिचड़ी"], unitPrice: 95 },
  { aliases: ["idli", "idli sambar", "इडली"], unitPrice: 70 },
  { aliases: ["dosa", "masala dosa", "डोसा"], unitPrice: 95 },
  { aliases: ["poha", "पोहा"], unitPrice: 55 },
  { aliases: ["biryani", "veg biryani", "बिरयानी"], unitPrice: 175 },
  { aliases: ["chawal", "rice", "jeera rice", "चावल"], unitPrice: 80 },
  { aliases: ["chai", "tea", "masala chai", "चाय"], unitPrice: 25 },
  { aliases: ["coffee", "कॉफ़ी", "कॉफी"], unitPrice: 40 },
  { aliases: ["samosa", "समोसा"], unitPrice: 25 },
  { aliases: ["dahi", "curd", "रायता", "raita"], unitPrice: 40 },
  { aliases: ["sabzi", "mix veg", "सब्ज़ी", "सब्जी"], unitPrice: 120 },
  { aliases: ["soup", "tomato soup", "सूप"], unitPrice: 85 },
  { aliases: ["pizza", "पिज़्ज़ा"], unitPrice: 220 },
  { aliases: ["burger", "बर्गर"], unitPrice: 95 },
];

const foodVendors = [
  {
    provider: "ONDC: Ghar Ka Khana (demo)",
    restaurant: "Ghar Ka Khana",
    multiplier: 0.94,
    deliveryFee: 15,
    etaMin: 28,
  },
  {
    provider: "Zomato: Annapurna Rasoi (demo)",
    restaurant: "Annapurna Rasoi",
    multiplier: 1.0,
    deliveryFee: 20,
    etaMin: 24,
  },
  {
    provider: "Swiggy: Lucknow Kitchen (demo)",
    restaurant: "Lucknow Kitchen",
    multiplier: 1.12,
    deliveryFee: 25,
    etaMin: 19,
  },
  {
    provider: "EatSure: Royal Darbar (demo)",
    restaurant: "Royal Darbar",
    multiplier: 1.16,
    deliveryFee: 20,
    etaMin: 22,
  },
] as const;

const foodTimeline: readonly TimelineStep[] = [
  {
    afterSeconds: 0,
    status: "confirmed",
    title: "Order placed",
    detail: "We sent your order to the kitchen.",
  },
  {
    afterSeconds: 6,
    status: "preparing",
    title: "Cooking",
    detail: "The kitchen is preparing your meal.",
  },
  {
    afterSeconds: 20,
    status: "out_for_delivery",
    title: "On the way",
    detail: "A delivery partner picked up your food.",
  },
  {
    afterSeconds: 45,
    status: "delivered",
    title: "Delivered",
    detail: "Your meal arrived.",
  },
];

function unitPriceForFood(name: string): number {
  const normalized = name.toLocaleLowerCase("en-IN").trim();
  const match = foodCatalog.find((entry) =>
    entry.aliases.some((alias) => normalized === alias || normalized.includes(alias)),
  );
  return match ? match.unitPrice : deterministicFallbackPrice(name, 75, 190);
}

function summarizeItems(items: OrderItem[]): string {
  return items.map((item) => `${item.quantity}x ${item.name}`).join(", ");
}

export class MockFoodProvider implements FoodProvider {
  readonly domain = "food" as const;
  readonly name = "mock-food-provider";

  async search(slots: FoodSlots): Promise<FoodOption[]> {
    if (slots.items.length === 0) {
      return [];
    }
    const deliveryAddress =
      slots.deliveryAddress?.trim() || "Home, Indira Nagar, Lucknow";
    const keyPart = slots.items
      .map((item) => `${item.quantity}-${slugifyKey(item.name)}`)
      .join("_")
      .slice(0, 48);

    const options: FoodOption[] = foodVendors
      .map((vendor, index) => {
        const itemBreakdown: ItemBreakdown[] = slots.items.map((item) => {
          const unitPrice = Math.max(
            10,
            Math.round((unitPriceForFood(item.name) * vendor.multiplier) / 5) * 5,
          );
          return {
            name: item.name,
            quantity: item.quantity,
            unit: item.unit,
            unitPrice,
            lineTotal: unitPrice * item.quantity,
          };
        });
        const itemsTotal = itemBreakdown.reduce((sum, entry) => sum + entry.lineTotal, 0);
        return {
          id: `food-${keyPart}-${index + 1}`,
          domain: "food" as const,
          provider: vendor.provider,
          title: summarizeItems(slots.items),
          price: itemsTotal + vendor.deliveryFee,
          etaMin: vendor.etaMin,
          meta: {
            restaurant: vendor.restaurant,
            items: slots.items.map((item) => ({ ...item })),
            itemBreakdown,
            deliveryFee: vendor.deliveryFee,
            deliveryAddress,
          },
        };
      })
      .sort((left, right) => left.price - right.price)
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
    if (!option || option.domain !== "food") {
      throw new Error("Food option not found: " + optionId);
    }
    const order: Order = {
      id: "order-" + randomUUID(),
      userId,
      domain: "food",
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
    return buildTimelineEvents(order.createdAt, foodTimeline);
  }
}
