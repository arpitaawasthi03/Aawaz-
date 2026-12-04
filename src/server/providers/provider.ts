import type {
  CourierOption,
  CourierSlots,
  Domain,
  FoodOption,
  FoodSlots,
  GroceryOption,
  GrocerySlots,
  Order,
  ProviderOption,
  RideOption,
  RideSlots,
  StatusEvent,
} from "@/types/agent";

export interface Provider<
  TSlots = unknown,
  TOption extends ProviderOption = ProviderOption,
  TOrder extends Order = Order,
> {
  readonly domain: Domain;
  readonly name: string;
  search(slots: TSlots): Promise<TOption[]>;
  confirm(optionId: string, userId: string): Promise<TOrder>;
  track(orderId: string): Promise<StatusEvent[]>;
}

export type RideProvider = Provider<RideSlots, RideOption, Order>;
export type FoodProvider = Provider<FoodSlots, FoodOption, Order>;
export type GroceryProvider = Provider<GrocerySlots, GroceryOption, Order>;
export type CourierProvider = Provider<CourierSlots, CourierOption, Order>;

export interface DomainProviderMap {
  ride: RideProvider;
  food: FoodProvider;
  grocery: GroceryProvider;
  courier: CourierProvider;
}
