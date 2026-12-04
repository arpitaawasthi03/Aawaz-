import type { Order, ProviderOption, StatusEvent } from "@/types/agent";
import { providerCache } from "@/server/providers/provider-cache";
import { repository } from "@/server/storage/json-repository";

export interface TimelineStep {
  afterSeconds: number;
  status: string;
  title: string;
  detail: string;
}

export function buildTimelineEvents(
  createdAt: string,
  timeline: readonly TimelineStep[],
  defaultStatus = "confirmed",
): StatusEvent[] {
  const ageSeconds = Math.max(0, (Date.now() - new Date(createdAt).getTime()) / 1000);
  const activeEvents = timeline.filter((event) => ageSeconds >= event.afterSeconds);
  const currentStatus = activeEvents.at(-1)?.status ?? defaultStatus;
  return activeEvents.map((event) => ({
    status: event.status,
    title: event.title,
    detail: event.detail,
    occurredAt: new Date(
      new Date(createdAt).getTime() + event.afterSeconds * 1000,
    ).toISOString(),
    isCurrent: event.status === currentStatus,
  }));
}

export function deterministicFallbackPrice(
  itemName: string,
  minPrice: number,
  maxPrice: number,
): number {
  const normalized = itemName.toLocaleLowerCase("en-IN").trim();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  const range = Math.max(5, maxPrice - minPrice);
  const stepCount = Math.floor(range / 5) + 1;
  return minPrice + (hash % stepCount) * 5;
}

export function slugifyKey(value: string): string {
  return value
    .toLocaleLowerCase("en-IN")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, 24);
}

export async function lookupOptionById(optionId: string): Promise<ProviderOption | null> {
  const cached = providerCache.options.get(optionId);
  if (cached) {
    return cached;
  }
  return repository.findOptionById(optionId);
}

export async function lookupOrderById(orderId: string): Promise<Order | null> {
  const cached = providerCache.orders.get(orderId);
  if (cached) {
    return cached;
  }
  return repository.getOrder(orderId);
}
