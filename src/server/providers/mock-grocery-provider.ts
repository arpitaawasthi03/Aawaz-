import { randomUUID } from "node:crypto";
import type {
  GroceryOption,
  GrocerySlots,
  ItemBreakdown,
  Order,
  OrderItem,
  StatusEvent,
} from "@/types/agent";
import type { GroceryProvider } from "@/server/providers/provider";
import { providerCache } from "@/server/providers/provider-cache";
import {
  buildTimelineEvents,
  deterministicFallbackPrice,
  lookupOptionById,
  lookupOrderById,
  slugifyKey,
  type TimelineStep,
} from "@/server/providers/provider-helpers";

const groceryCatalog: { aliases: string[]; unitPrice: number }[] = [
  { aliases: ["milk", "doodh", "dudh", "दूध"], unitPrice: 64 },
  { aliases: ["bread", "brown bread", "ब्रेड"], unitPrice: 45 },
  { aliases: ["eggs", "egg", "ande", "अंडे", "अंडा"], unitPrice: 75 },
  { aliases: ["atta", "wheat flour", "flour", "आटा"], unitPrice: 65 },
  { aliases: ["rice", "chawal", "basmati", "चावल"], unitPrice: 90 },
  { aliases: ["dal", "toor dal", "moong dal", "दाल"], unitPrice: 140 },
  { aliases: ["sugar", "cheeni", "chini", "चीनी", "शक्कर"], unitPrice: 48 },
  { aliases: ["salt", "namak", "नमक"], unitPrice: 28 },
  { aliases: ["tea leaves", "chai patti", "tea", "चाय पत्ती"], unitPrice: 130 },
  { aliases: ["curd", "dahi", "yogurt", "दही"], unitPrice: 40 },
  { aliases: ["butter", "makkhan", "मक्खन"], unitPrice: 58 },
  { aliases: ["paneer", "पनीर"], unitPrice: 95 },
  { aliases: ["banana", "bananas", "kela", "केला", "केले"], unitPrice: 50 },
  { aliases: ["apple", "apples", "seb", "सेब"], unitPrice: 140 },
  { aliases: ["potato", "potatoes", "aloo", "आलू"], unitPrice: 35 },
  { aliases: ["tomato", "tomatoes", "tamatar", "टमाटर"], unitPrice: 45 },
  { aliases: ["onion", "onions", "pyaz", "प्याज", "प्याज़"], unitPrice: 40 },
  { aliases: ["oil", "cooking oil", "mustard oil", "tel", "तेल"], unitPrice: 155 },
  { aliases: ["biscuit", "biscuits", "बिस्कुट"], unitPrice: 30 },
  { aliases: ["soap", "sabun", "साबुन"], unitPrice: 45 },
];

const groceryVendors = [
  {
    provider: "BigBasket: Fresh Mart (demo)",
    store: "Fresh Mart",
    multiplier: 0.96,
    deliveryFee: 10,
    etaMin: 28,
  },
  {
    provider: "ONDC: Apna Kirana (demo)",
    store: "Apna Kirana",
    multiplier: 1.0,
    deliveryFee: 12,
    etaMin: 22,
  },
  {
    provider: "Zepto: 10-Min Basket (demo)",
    store: "Zepto Express",
    multiplier: 1.04,
    deliveryFee: 15,
    etaMin: 11,
  },
  {
    provider: "Blinkit: 10-Min Store (demo)",
    store: "Blinkit Dark Store",
    multiplier: 1.08,
    deliveryFee: 15,
    etaMin: 12,
  },
] as const;

const groceryTimeline: readonly TimelineStep[] = [
  {
    afterSeconds: 0,
    status: "confirmed",
    title: "Order placed",
    detail: "We sent your list to the store.",
  },
  {
    afterSeconds: 5,
    status: "packing",
    title: "Packing",
    detail: "The store is packing your items.",
  },
  {
    afterSeconds: 18,
    status: "out_for_delivery",
    title: "On the way",
    detail: "A delivery partner picked up your bag.",
  },
  {
    afterSeconds: 40,
    status: "delivered",
    title: "Delivered",
    detail: "Your groceries arrived.",
  },
];

function unitPriceForGrocery(item: OrderItem): number {
  const normalized = item.name.toLocaleLowerCase("en-IN").trim();
  const match = groceryCatalog.find((entry) =>
    entry.aliases.some((alias) => normalized === alias || normalized.includes(alias)),
  );
  const base = match ? match.unitPrice : deterministicFallbackPrice(item.name, 35, 150);
  if (item.unit && /^(?:5kg|5 kilo)$/iu.test(item.unit)) {
    return base * 4;
  }
  return base;
}

function summarizeItems(items: OrderItem[]): string {
  return items
    .map((item) =>
      item.unit
        ? `${item.quantity} ${item.unit} ${item.name}`
        : `${item.quantity}x ${item.name}`,
    )
    .join(", ");
}

export class MockGroceryProvider implements GroceryProvider {
  readonly domain = "grocery" as const;
  readonly name = "mock-grocery-provider";

  async search(slots: GrocerySlots): Promise<GroceryOption[]> {
    if (slots.items.length === 0) {
      return [];
    }
    const deliveryAddress =
      slots.deliveryAddress?.trim() || "Home, Indira Nagar, Lucknow";
    const keyPart = slots.items
      .map((item) => `${item.quantity}-${slugifyKey(item.name)}`)
      .join("_")
      .slice(0, 48);

    const options: GroceryOption[] = groceryVendors
      .map((vendor, index) => {
        const itemBreakdown: ItemBreakdown[] = slots.items.map((item) => {
          const unitPrice = Math.max(
            10,
            Math.round((unitPriceForGrocery(item) * vendor.multiplier) / 5) * 5,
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
          id: `grocery-${keyPart}-${index + 1}`,
          domain: "grocery" as const,
          provider: vendor.provider,
          title: summarizeItems(slots.items),
          price: itemsTotal + vendor.deliveryFee,
          etaMin: vendor.etaMin,
          meta: {
            store: vendor.store,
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
    if (!option || option.domain !== "grocery") {
      throw new Error("Grocery option not found: " + optionId);
    }
    const order: Order = {
      id: "order-" + randomUUID(),
      userId,
      domain: "grocery",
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
    return buildTimelineEvents(order.createdAt, groceryTimeline);
  }
}
