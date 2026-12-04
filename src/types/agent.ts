import type { AppLanguage } from "@/features/voice/types";

export type Domain = "ride" | "food" | "grocery" | "courier";

export type RideVehicle = "bike" | "auto" | "car" | "xl";

export interface CourierSlots {
  pickup: string | null;
  drop: string | null;
  packageType: string | null;
  pickupCoordinates?: Coordinates;
  dropCoordinates?: Coordinates;
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface RideSlots {
  vehicle: RideVehicle | null;
  pickup: string | null;
  drop: string | null;
}

export interface OrderItem {
  name: string;
  quantity: number;
  unit?: string;
  hasExplicitQuantity?: boolean;
}

export interface FoodSlots {
  items: OrderItem[];
  deliveryAddress?: string | null;
}

export interface GrocerySlots {
  items: OrderItem[];
  deliveryAddress?: string | null;
}

export interface ItemBreakdown {
  name: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
  lineTotal: number;
}

export interface RideOptionMeta {
  vehicle: RideVehicle;
  pickup: string;
  drop: string;
  distanceKm: number;
}

export interface FoodOptionMeta {
  restaurant: string;
  items: OrderItem[];
  itemBreakdown: ItemBreakdown[];
  deliveryFee: number;
  deliveryAddress: string;
}

export interface GroceryOptionMeta {
  store: string;
  items: OrderItem[];
  itemBreakdown: ItemBreakdown[];
  deliveryFee: number;
  deliveryAddress: string;
}

export interface CourierOptionMeta {
  packageType: string;
  pickup: string;
  drop: string;
  distanceKm: number;
  weightLimitKg: number;
}

export type RideOption = {
  id: string;
  domain: "ride";
  provider: string;
  title: string;
  price: number;
  etaMin: number;
  meta: RideOptionMeta;
};

export type FoodOption = {
  id: string;
  domain: "food";
  provider: string;
  title: string;
  price: number;
  etaMin: number;
  meta: FoodOptionMeta;
};

export type GroceryOption = {
  id: string;
  domain: "grocery";
  provider: string;
  title: string;
  price: number;
  etaMin: number;
  meta: GroceryOptionMeta;
};

export type CourierOption = {
  id: string;
  domain: "courier";
  provider: string;
  title: string;
  price: number;
  etaMin: number;
  meta: CourierOptionMeta;
};

export type ProviderOption = RideOption | FoodOption | GroceryOption | CourierOption;

export type RideStatus =
  | "confirmed"
  | "driver_assigned"
  | "driver_arriving"
  | "in_progress"
  | "completed"
  | "cancelled";

export type FoodStatus =
  "confirmed" | "preparing" | "out_for_delivery" | "delivered" | "cancelled";

export type GroceryStatus =
  "confirmed" | "packing" | "out_for_delivery" | "delivered" | "cancelled";

export type CourierStatus =
  | "confirmed"
  | "pickup_assigned"
  | "picked_up"
  | "in_transit"
  | "delivered"
  | "cancelled";

export type OrderStatus = RideStatus | FoodStatus | GroceryStatus | CourierStatus;

export interface StatusEvent {
  status: string;
  title: string;
  detail: string;
  occurredAt: string;
  isCurrent: boolean;
}

export interface Order {
  id: string;
  userId: string;
  domain: Domain;
  option: ProviderOption;
  status: OrderStatus;
  createdAt: string;
  familyApproval: "not_required" | "pending_approval" | "mock_approved";
  familyNotified?: boolean;
  routeProgress?: number;
  currentCoordinates?: Coordinates;
  cancelledAt?: string;
  cancelReason?: string;
}

export interface SaathiGoSavedPlace {
  id: number;
  label: string;
  address: string;
  icon: string;
  kind: "Home" | "Work" | "Other";
  house: string;
  street: string;
  landmark: string;
  receiver: string;
  phone: string;
  isDefault: boolean;
}

export interface SaathiGoPaymentMethod {
  id: number;
  type: "card" | "upi";
  title: string;
  sub: string;
  isDefault: boolean;
}

export interface SaathiGoUserState {
  userId: string;
  profile: {
    name: string;
    email: string;
    dob: string;
    gender: string;
    phone: string;
  };
  places: SaathiGoSavedPlace[];
  methods: SaathiGoPaymentMethod[];
  favorites: string[];
  updatedAt: string;
}

export interface NavigationTarget {
  tab?: "home" | "history" | "family" | "settings" | "saathigo";
  saathiGoService?: "rides" | "food" | "grocery" | "courier";
  saathiGoScreen?: "home" | "orders" | "account";
  overlayId?: string;
  orderId?: string;
}

export type RideOrder = Order;

export interface UserProfile {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  authProvider?: "google" | "demo";
  preferredLanguage: AppLanguage;
  defaultAddress: string;
}

export interface FamilyContact {
  id: string;
  userId: string;
  name: string;
  relation: string;
  phone: string;
  spendingLimitInr: number;
}

export interface FamilyNotification {
  id: string;
  userId: string;
  contactName: string;
  contactPhone: string;
  type: "order_booked" | "approval_requested" | "emergency_call";
  message: string;
  orderId?: string;
  location?: Coordinates | null;
  createdAt: string;
}

export type AgentPhase =
  "home" | "collecting" | "options" | "confirm" | "approval_required" | "status";

export type AgentAction =
  | { type: "select_option"; optionId: string }
  | { type: "confirm_yes" }
  | { type: "confirm_no" }
  | { type: "family_approve" }
  | { type: "family_reject" }
  | { type: "repeat_order"; orderId?: string }
  | { type: "share_location" }
  | { type: "new_ride" }
  | { type: "new_courier" }
  | { type: "new_order" };

export interface AgentRequest {
  sessionId: string;
  userId?: string;
  text: string;
  language: AppLanguage;
  action?: AgentAction;
  currentLocation?: Coordinates;
}

export interface ConversationTurn {
  role: "user" | "assistant";
  text: string;
  createdAt?: string;
}

export interface AgentResponse {
  sessionId: string;
  domain: Domain | null;
  phase: AgentPhase;
  assistantText: string;
  slots: RideSlots;
  foodSlots: FoodSlots;
  grocerySlots: GrocerySlots;
  courierSlots?: CourierSlots;
  options: ProviderOption[];
  selectedOption?: ProviderOption;
  order?: Order;
  events?: StatusEvent[];
  canShareLocation?: boolean;
  notification?: FamilyNotification;
  spendingLimitInr?: number;
  familyContact?: FamilyContact;
  messages?: ConversationTurn[];
  navigationTarget?: NavigationTarget;
}
