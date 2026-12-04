import type {
  AgentPhase,
  ConversationTurn,
  Coordinates,
  CourierSlots,
  Domain,
  FamilyContact,
  FamilyNotification,
  FoodSlots,
  GrocerySlots,
  Order,
  ProviderOption,
  RideSlots,
  SaathiGoUserState,
  UserProfile,
} from "@/types/agent";
import type { AppLanguage } from "@/features/voice/types";

export type RequiredRideSlot = "vehicle" | "pickup" | "drop";
export type RequiredCourierSlot = "courier_package" | "courier_pickup" | "courier_drop";
export type RequiredDomainSlot =
  | RequiredRideSlot
  | RequiredCourierSlot
  | "food_items"
  | "food_quantities"
  | "grocery_items"
  | "grocery_quantities";

export interface PendingLocationChoice {
  slot: "pickup" | "drop";
  candidates: string[];
}

export interface PendingConfirmation {
  optionId: string;
  assistantTurnIndex: number;
}

export interface PendingFamilyApproval {
  optionId: string;
  requestedAt: string;
}

export interface AgentSession {
  id: string;
  userId: string;
  language: AppLanguage;
  turnIndex: number;
  activeDomain: Domain | null;
  phase: AgentPhase;
  slots: RideSlots;
  foodSlots: FoodSlots;
  grocerySlots: GrocerySlots;
  courierSlots?: CourierSlots;
  awaitingSlot: RequiredDomainSlot | null;
  pendingLocationChoice: PendingLocationChoice | null;
  pendingConfirmation: PendingConfirmation | null;
  pendingFamilyApproval: PendingFamilyApproval | null;
  currentLocation: Coordinates | null;
  options: ProviderOption[];
  lastOrderId: string | null;
  lastUserText: string;
  history?: ConversationTurn[];
  updatedAt: string;
}

export type RideSession = AgentSession;

export interface DemoDatabase {
  version: 1 | 2 | 3 | 4;
  users: Record<string, UserProfile>;
  familyContacts: Record<string, FamilyContact>;
  notifications: FamilyNotification[];
  sessions: Record<string, AgentSession>;
  orders: Record<string, Order>;
  saathiGoStates?: Record<string, SaathiGoUserState>;
}

export function createDefaultSaathiGoState(userId = "demo-user"): SaathiGoUserState {
  return {
    userId,
    profile: {
      name: userId === "demo-user" ? "Ramesh Ji" : "Awaaz Member",
      email: "ramesh@awaaz.local",
      dob: "",
      gender: "",
      phone: "98765 43210",
    },
    places: [
      {
        id: 1,
        label: "Home",
        address: "15, Shahnajaf Road, Hazratganj",
        icon: "home",
        kind: "Home",
        house: "15",
        street: "Shahnajaf Road, Hazratganj",
        landmark: "Near Sahu Cinema",
        receiver: "Ramesh Ji",
        phone: "98765 43210",
        isDefault: true,
      },
      {
        id: 2,
        label: "Work",
        address: "Vibhuti Khand, Gomti Nagar",
        icon: "pin",
        kind: "Work",
        house: "Floor 3",
        street: "Vibhuti Khand, Gomti Nagar",
        landmark: "",
        receiver: "Ramesh Ji",
        phone: "98765 43210",
        isDefault: false,
      },
    ],
    methods: [
      {
        id: 1,
        type: "card",
        title: "Visa ending in 4821",
        sub: "Debit card · Expires 09/28",
        isDefault: true,
      },
      {
        id: 2,
        type: "upi",
        title: "ramesh@okhdfc",
        sub: "UPI · HDFC Bank",
        isDefault: false,
      },
    ],
    favorites: [],
    updatedAt: new Date().toISOString(),
  };
}

export function defaultSpendingLimit(): number {
  const configuredLimit = Number(process.env.AWAAZ_SPENDING_LIMIT_INR);
  return Number.isFinite(configuredLimit) && configuredLimit >= 0
    ? configuredLimit
    : 1000;
}

export function createDefaultUser(userId = "demo-user"): UserProfile {
  return {
    id: userId,
    name: "Ramesh Ji",
    preferredLanguage: "hinglish",
    defaultAddress: "Home, Indira Nagar, Lucknow",
  };
}

export function createDefaultFamilyContact(userId = "demo-user"): FamilyContact {
  return {
    id: "family-" + userId,
    userId,
    name: "Priya",
    relation: "Daughter",
    phone: "+91 98765 43210",
    spendingLimitInr: defaultSpendingLimit(),
  };
}

export function createAgentSession(
  id: string,
  language: AppLanguage,
  now: string,
): AgentSession {
  return {
    id,
    userId: "demo-user",
    language,
    turnIndex: 0,
    activeDomain: null,
    phase: "home",
    slots: { vehicle: null, pickup: null, drop: null },
    foodSlots: { items: [], deliveryAddress: "Home, Indira Nagar, Lucknow" },
    grocerySlots: { items: [], deliveryAddress: "Home, Indira Nagar, Lucknow" },
    courierSlots: { pickup: null, drop: null, packageType: null },
    awaitingSlot: null,
    pendingLocationChoice: null,
    pendingConfirmation: null,
    pendingFamilyApproval: null,
    currentLocation: null,
    options: [],
    lastOrderId: null,
    lastUserText: "",
    history: [],
    updatedAt: now,
  };
}

export const createRideSession = createAgentSession;
