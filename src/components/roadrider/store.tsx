"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Order as AwaazOrder, SaathiGoUserState, StatusEvent } from "@/types/agent";
import type { Service } from "./ui";

export type Order = {
  id: number;
  awaazOrderId?: string;
  service: Service;
  title: string;
  status: string;
  price: number;
  state: "active" | "past";
  date: string;
  paidWith: string;
  refund?: boolean;
};

export interface PlacedOrderSnapshot {
  roadRiderId: number;
  awaazOrderId: string;
  service: Service;
  provider: string;
  title: string;
  subtitle: string;
  price: number;
  etaMin: number;
  pickup?: string;
  drop?: string;
  deliveryAddress?: string;
  itemBreakdown?: { name: string; quantity: number; unit?: string; lineTotal: number }[];
  events: StatusEvent[];
}

export type PlaceKind = "Home" | "Work" | "Other";
export type Place = {
  id: number;
  label: string;
  address: string;
  icon: string;
  kind: PlaceKind;
  house: string;
  street: string;
  landmark: string;
  receiver: string;
  phone: string;
  isDefault: boolean;
};
export type Profile = {
  name: string;
  email: string;
  dob: string;
  gender: string;
  phone: string;
  avatar: string | null;
};
export type Method = {
  id: number;
  type: "card" | "upi";
  title: string;
  sub: string;
  isDefault: boolean;
};
export type Referral = {
  id: number;
  name: string;
  status: "Joined" | "Pending" | "Coupon earned";
  date: string;
  amount: number;
};
export type NotifKey = "order" | "ride" | "offers" | "payments" | "account";
export type Channels = { push: boolean; sms: boolean; email: boolean };
export type Perms = {
  location: boolean;
  notifications: boolean;
  camera: boolean;
  contacts: boolean;
};
export const LANGUAGES: [string, string][] = [
  ["English", "English"],
  ["हिन्दी", "Hindi"],
  ["বাংলা", "Bengali"],
  ["தமிழ்", "Tamil"],
  ["తెలుగు", "Telugu"],
  ["मराठी", "Marathi"],
  ["ગુજરાતી", "Gujarati"],
  ["ಕನ್ನಡ", "Kannada"],
  ["മലയാളം", "Malayalam"],
  ["ਪੰਜਾਬੀ", "Punjabi"],
];
export const REFERRAL_CODE = "ARJUN100";
export type Notice = {
  id: number;
  icon: string;
  title: string;
  body: string;
  time: string;
};

export const UNIT: Record<Service, number> = {
  food: 289,
  rides: 96,
  grocery: 164,
  courier: 139,
};
export const FEES: Record<Service, number> = {
  food: 18,
  rides: 0,
  grocery: 18,
  courier: 0,
};
export const MIN_ORDER: Record<Service, number> = {
  food: 0,
  rides: 0,
  grocery: 250,
  courier: 0,
};
export const STOCK: Record<Service, number> = {
  food: 3,
  rides: 1,
  grocery: 6,
  courier: 1,
};
export const ORDER_TITLE: Record<Service, string> = {
  food: "Royal Biryani House",
  rides: "Ride to Gomti Nagar",
  grocery: "Fresh grocery basket",
  courier: "Package to Gomti Nagar",
};
export const PAY_METHODS = [
  "UPI",
  "Credit or debit card",
  "Netbanking",
  "Cash on delivery",
] as const;
/** Cash on delivery is offered for food, grocery and rides (pay the driver), not for prepaid courier bookings. */
export const methodsFor = (service: Service): number[] =>
  service === "courier" ? [0, 1, 2] : [0, 1, 2, 3];
export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const RIDE_NAMES = [
  "Bike",
  "Auto",
  "Cab",
  "Cab XL",
  "1 hr rental",
  "2 hr rental",
  "4 hr rental",
  "8 hr rental",
];
export const RIDE_FARE = [55, 96, 162, 231, 199, 349, 599, 999];
export const PKG_NAMES = ["Document", "Small box", "Medium box", "Large box"];
export const PKG_FARE = [79, 139, 199, 299];
/** Unit price for a service given the current ride / package selection. */
export const unitFor = (service: Service, rideType: number, pkg: number) =>
  service === "rides"
    ? RIDE_FARE[rideType]
    : service === "courier"
      ? PKG_FARE[pkg]
      : UNIT[service];
export const payable = (service: Service, qty: number, rideType = 1, pkg = 1) =>
  unitFor(service, rideType, pkg) * Math.max(qty, 1) + FEES[service];

export type Offer = {
  code: string;
  title: string;
  sub: string;
  service: "Food" | "Rides" | "Grocery" | "Courier" | "Rewards";
};
export const OFFERS: Offer[] = [
  {
    code: "WELCOME50",
    title: "Flat 50% off",
    sub: "First food order, up to ₹100",
    service: "Food",
  },
  {
    code: "FREEDEL",
    title: "Free delivery",
    sub: "On food orders above ₹299",
    service: "Food",
  },
  {
    code: "RIDE20",
    title: "20% off rides",
    sub: "Up to ₹60 on your next Auto or Cab",
    service: "Rides",
  },
  {
    code: "FRESH30",
    title: "30% off fresh produce",
    sub: "Fruits and vegetables, up to ₹120",
    service: "Grocery",
  },
  {
    code: "SEND15",
    title: "₹15 off parcels",
    sub: "On any courier booking",
    service: "Courier",
  },
];
/** Referral rewards are ₹100 discount coupons, one per friend who completed a first order. */
export const rewardOffers = (referrals: Referral[]): Offer[] =>
  referrals
    .filter((r) => r.status === "Coupon earned")
    .map((r) => ({
      code: `REFER100-${r.id}`,
      title: "₹100 referral coupon",
      sub: `Earned when ${r.name} joined`,
      service: "Rewards",
    }));
const COUPON_SERVICE: Record<string, Service> = {
  WELCOME50: "food",
  FREEDEL: "food",
  RIDE20: "rides",
  FRESH30: "grocery",
  SEND15: "courier",
};
const SERVICE_NAME: Record<Service, string> = {
  food: "Food",
  rides: "Rides",
  grocery: "Grocery",
  courier: "Courier",
};
export type CouponResult =
  | { ok: true; code: string; discount: number; note: string }
  | { ok: false; error: string };
/** Validates a coupon code against the current order and returns the discount it gives. */
export function couponInfo(
  raw: string,
  service: Service,
  items: number,
  referrals: Referral[],
): CouponResult {
  const code = raw.trim().toUpperCase();
  if (!code) return { ok: false, error: "Enter a coupon code." };
  const known =
    OFFERS.some((o) => o.code === code) ||
    rewardOffers(referrals).some((o) => o.code === code);
  if (!known) return { ok: false, error: "That code isn't valid or has expired." };
  const only = COUPON_SERVICE[code];
  if (only && only !== service)
    return {
      ok: false,
      error: `${code} is only valid on ${SERVICE_NAME[only]} orders.`,
    };
  const discount =
    code === "WELCOME50"
      ? Math.min(Math.round(items / 2), 100)
      : code === "RIDE20"
        ? Math.min(Math.round(items * 0.2), 60)
        : code === "FRESH30"
          ? Math.min(Math.round(items * 0.3), 120)
          : code === "SEND15"
            ? 15
            : code === "FREEDEL"
              ? 0
              : Math.min(100, items);
  return {
    ok: true,
    code,
    discount,
    note:
      code === "FREEDEL"
        ? "Delivery is already free on this order."
        : `You save ${inr(discount)}`,
  };
}
/** Amount to pay after any applied coupon. */
export function orderTotal(
  service: Service,
  qty: number,
  rideType: number,
  pkg: number,
  coupon: string | null,
  referrals: Referral[],
) {
  const items = unitFor(service, rideType, pkg) * Math.max(qty, 1);
  const info = coupon ? couponInfo(coupon, service, items, referrals) : null;
  return {
    items,
    discount: info && info.ok ? info.discount : 0,
    total: payable(service, qty, rideType, pkg) - (info && info.ok ? info.discount : 0),
  };
}

export function awaazDomainToService(domain: AwaazOrder["domain"]): Service {
  if (domain === "ride") return "rides";
  if (domain === "food") return "food";
  if (domain === "courier") return "courier";
  return "grocery";
}

function stableNumericId(input: string): number {
  let hash = 7000;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) % 900000;
  }
  return 1000 + Math.abs(hash);
}

export function awaazOrderToSaathiGoOrder(
  order: AwaazOrder,
  statusLabel?: string,
  forcedId?: number,
): Order {
  const service = awaazDomainToService(order.domain);
  const done = order.status === "delivered" || order.status === "completed";
  const title =
    order.option.domain === "ride" || order.option.domain === "courier"
      ? `${order.option.title} · ${order.option.meta.pickup} to ${order.option.meta.drop}`
      : `${order.option.provider} · ${order.option.title}`;
  return {
    id: forcedId ?? stableNumericId(order.id),
    awaazOrderId: order.id,
    service,
    title,
    status: statusLabel ?? order.status.replace(/_/g, " "),
    price: order.option.price,
    state: done ? "past" : "active",
    date: "Today",
    paidWith: "UPI",
  };
}

export function buildPlacedSnapshot(
  order: AwaazOrder,
  liveEvents?: StatusEvent[],
  roadRiderId = 9001,
): PlacedOrderSnapshot {
  const service = awaazDomainToService(order.domain);
  if (order.option.domain === "ride" || order.option.domain === "courier") {
    return {
      roadRiderId,
      awaazOrderId: order.id,
      service,
      provider: order.option.provider,
      title: order.option.title,
      subtitle: `${order.option.meta.pickup} to ${order.option.meta.drop}`,
      price: order.option.price,
      etaMin: order.option.etaMin,
      pickup: order.option.meta.pickup,
      drop: order.option.meta.drop,
      events: liveEvents ?? [],
    };
  }
  return {
    roadRiderId,
    awaazOrderId: order.id,
    service,
    provider: order.option.provider,
    title: order.option.title,
    subtitle: `Delivering to ${order.option.meta.deliveryAddress}`,
    price: order.option.price,
    etaMin: order.option.etaMin,
    deliveryAddress: order.option.meta.deliveryAddress,
    itemBreakdown: order.option.meta.itemBreakdown,
    events: liveEvents ?? [],
  };
}

const DEFAULT_ORDERS: Order[] = [
  {
    id: 1,
    service: "food",
    title: "Royal Biryani House",
    status: "Arriving in 18 minutes",
    price: 289,
    state: "active",
    date: "Today",
    paidWith: "UPI",
  },
  {
    id: 2,
    service: "rides",
    title: "Ride to Gomti Nagar",
    status: "Driver arriving in 5 minutes",
    price: 96,
    state: "active",
    date: "Today",
    paidWith: "UPI",
  },
  {
    id: 3,
    service: "rides",
    title: "Ride to Aminabad",
    status: "Completed · 18 May",
    price: 124,
    state: "past",
    date: "18 May",
    paidWith: "UPI",
  },
  {
    id: 4,
    service: "grocery",
    title: "Fresh grocery basket",
    status: "Delivered · 16 May",
    price: 346,
    state: "past",
    date: "16 May",
    paidWith: "Cash on delivery",
  },
];

interface StoreProviderOptions {
  userId?: string;
  initialAwaazOrder?: {
    order: AwaazOrder;
    events?: StatusEvent[];
  } | null;
  syncedAwaazOrders?: AwaazOrder[];
}

function useStoreState({
  userId = "demo-user",
  initialAwaazOrder,
  syncedAwaazOrders = [],
}: StoreProviderOptions) {
  const seq = useRef(100);
  const nextId = () => ++seq.current;

  const persistRemoteState = useCallback(
    (patch: {
      profile?: SaathiGoUserState["profile"];
      places?: Place[];
      methods?: Method[];
      favorites?: string[];
    }) => {
      void fetch("/api/saathigo/state", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId, ...patch }),
      }).catch(() => undefined);
    },
    [userId],
  );

  const initialSnapshot = initialAwaazOrder
    ? buildPlacedSnapshot(initialAwaazOrder.order, initialAwaazOrder.events, 9001)
    : null;

  const initialPickup =
    initialAwaazOrder?.order.option.domain === "ride"
      ? initialAwaazOrder.order.option.meta.pickup
      : "Hazratganj, Lucknow";
  const initialDrop =
    initialAwaazOrder?.order.option.domain === "ride"
      ? initialAwaazOrder.order.option.meta.drop
      : "";
  const initialRideType =
    initialAwaazOrder?.order.option.domain === "ride"
      ? initialAwaazOrder.order.option.meta.vehicle === "bike"
        ? 0
        : initialAwaazOrder.order.option.meta.vehicle === "auto"
          ? 1
          : initialAwaazOrder.order.option.meta.vehicle === "car"
            ? 2
            : 3
      : 1;

  const [place, setPlace] = useState(
    initialSnapshot?.deliveryAddress ?? "Hazratganj, Lucknow",
  );
  const [pickup, setPickup] = useState(initialPickup);
  const [drop, setDrop] = useState(initialDrop);
  const [places, setPlaces] = useState<Place[]>([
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
  ]);
  const [profile, setProfile] = useState<Profile>({
    name: "Ramesh Ji",
    email: "ramesh@awaaz.local",
    dob: "",
    gender: "",
    phone: "98765 43210",
    avatar: null,
  });
  const [methods, setMethods] = useState<Method[]>([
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
  ]);
  const [notif, setNotifState] = useState<Record<NotifKey, Channels>>({
    order: { push: true, sms: true, email: false },
    ride: { push: true, sms: false, email: false },
    offers: { push: true, sms: false, email: true },
    payments: { push: true, sms: true, email: true },
    account: { push: true, sms: true, email: true },
  });
  const [language, setLanguage] = useState("English");
  const [perms, setPerms] = useState<Perms>({
    location: true,
    notifications: true,
    camera: false,
    contacts: false,
  });
  const [privacy, setPrivacy] = useState({ personalized: true, share: false });
  const [referrals] = useState<Referral[]>([
    {
      id: 1,
      name: "Riya Sharma",
      status: "Coupon earned",
      date: "12 May",
      amount: 100,
    },
    {
      id: 2,
      name: "Karan Mehta",
      status: "Coupon earned",
      date: "03 May",
      amount: 100,
    },
    { id: 3, name: "Neha Verma", status: "Joined", date: "Yesterday", amount: 0 },
  ]);
  const [coupon, setCoupon] = useState<string | null>(null);
  const [localOrders, setLocalOrders] = useState<Order[]>(() => {
    if (!initialAwaazOrder) return DEFAULT_ORDERS;
    const currentStatus =
      initialAwaazOrder.events?.find((ev) => ev.isCurrent)?.title ?? "Confirmed";
    return [awaazOrderToSaathiGoOrder(initialAwaazOrder.order, currentStatus, 9001)];
  });
  const [qty, setQty] = useState<Record<Service, number>>({
    food: 1,
    rides: 0,
    grocery: 2,
    courier: 0,
  });
  const [notices, setNotices] = useState<Notice[]>([
    {
      id: 1,
      icon: "food",
      title: "Your food order is being prepared",
      body: "Royal Biryani House has started cooking.",
      time: "2 min ago",
    },
    {
      id: 2,
      icon: "receipt",
      title: "Refund of ₹96 initiated",
      body: "It will reach your original payment method in 5–7 working days.",
      time: "1 hr ago",
    },
  ]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [payMethod, setPayMethod] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [lastPaid, setLastPaid] = useState(initialSnapshot?.price ?? 0);
  const [currentOrder, setCurrentOrder] = useState<number | null>(
    initialSnapshot?.roadRiderId ?? null,
  );
  const [rideType, setRideType] = useState(initialRideType);
  const [pkg, setPkg] = useState(1);
  const [gps, setGps] = useState<boolean | null>(null);
  const [notifyAllowed, setNotifyAllowed] = useState<boolean | null>(null);
  const [dismissedOrderKeys, setDismissedOrderKeys] = useState<string[]>([]);

  const orders = useMemo(() => {
    const dismissed = new Set(dismissedOrderKeys);
    const seen = new Set(
      localOrders
        .map((item) => item.awaazOrderId)
        .filter((id): id is string => Boolean(id)),
    );
    const mergedSynced = syncedAwaazOrders
      .filter((entry) => !seen.has(entry.id))
      .map((entry) => awaazOrderToSaathiGoOrder(entry));
    return [...localOrders, ...mergedSynced].filter(
      (entry) =>
        !dismissed.has(String(entry.id)) &&
        !(entry.awaazOrderId && dismissed.has(entry.awaazOrderId)),
    );
  }, [dismissedOrderKeys, localOrders, syncedAwaazOrders]);

  const setOrders = setLocalOrders;

  const activeSnapshot =
    initialSnapshot && currentOrder === initialSnapshot.roadRiderId
      ? initialSnapshot
      : null;

  const setQtyFor = (s: Service, n: number) =>
    setQty((q) => ({ ...q, [s]: Math.max(0, n) }));

  /** Records a successful payment, opens an active order, and syncs Food/Rides/Grocery orders to Awaaz backend. */
  const recordPayment = useCallback(
    (service: Service, method: number, amount: number) => {
      const id = nextId();
      const title =
        service === "rides"
          ? `${RIDE_NAMES[rideType]} · ${pickup.split(",")[0]} to ${(drop || "Gomti Nagar").split(",")[0]}`
          : ORDER_TITLE[service];
      setLocalOrders((o) => [
        {
          id,
          service,
          title,
          status: "Confirmed",
          price: amount,
          state: "active",
          date: "Today",
          paidWith: PAY_METHODS[method],
        },
        ...o,
      ]);
      setCurrentOrder(id);
      setAttempts(0);
      setCoupon(null);
      setLastPaid(amount);

      if (
        service === "food" ||
        service === "rides" ||
        service === "grocery" ||
        service === "courier"
      ) {
        const domain = service === "rides" ? "ride" : service;
        const vehicle =
          rideType === 0
            ? "bike"
            : rideType === 2
              ? "car"
              : rideType === 3
                ? "xl"
                : "auto";
        void fetch("/api/orders", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            domain,
            title,
            provider: "SaathiGo",
            price: amount,
            etaMin:
              service === "rides"
                ? 5
                : service === "grocery"
                  ? 15
                  : service === "courier"
                    ? 20
                    : 25,
            pickup,
            drop: drop || "Gomti Nagar, Lucknow",
            vehicle,
            packageType: PKG_NAMES[pkg] ?? "Small parcel",
            deliveryAddress: place,
            quantity: Math.max(qty[service], 1),
          }),
        }).catch(() => undefined);
      }
    },
    [drop, pickup, pkg, place, qty, rideType],
  );

  const completeOrder = (service: Service) => {
    setLocalOrders((o) =>
      o.map((x) =>
        x.id === currentOrder ? { ...x, state: "past", status: "Delivered · Today" } : x,
      ),
    );
    setQtyFor(service, 0);
    setCurrentOrder(null);
  };
  const updateProfile = (patch: Partial<Profile>) =>
    setProfile((p) => {
      const nextProfile = { ...p, ...patch };
      persistRemoteState({
        profile: {
          name: nextProfile.name,
          email: nextProfile.email,
          dob: nextProfile.dob,
          gender: nextProfile.gender,
          phone: nextProfile.phone,
        },
      });
      return nextProfile;
    });
  const savePlace = (p: Omit<Place, "id" | "icon"> & { id?: number }) =>
    setPlaces((list) => {
      const icon = p.kind === "Home" ? "home" : p.kind === "Work" ? "pin" : "star";
      const id = p.id ?? nextId();
      const base =
        p.isDefault || list.length === 0
          ? list.map((x) => ({ ...x, isDefault: false }))
          : list;
      const next = { ...p, id, icon, isDefault: p.isDefault || list.length === 0 };
      const updated = base.some((x) => x.id === id)
        ? base.map((x) => (x.id === id ? next : x))
        : [...base, next];
      persistRemoteState({ places: updated });
      return updated;
    });
  const removePlace = (id: number) =>
    setPlaces((list) => {
      const rest = list.filter((x) => x.id !== id);
      const updated =
        rest.length && !rest.some((x) => x.isDefault)
          ? rest.map((x, i) => ({ ...x, isDefault: i === 0 }))
          : rest;
      persistRemoteState({ places: updated });
      return updated;
    });
  const setDefaultPlace = (id: number) =>
    setPlaces((list) => {
      const updated = list.map((x) => ({ ...x, isDefault: x.id === id }));
      persistRemoteState({ places: updated });
      return updated;
    });
  const addMethod = (m: Omit<Method, "id" | "isDefault">) =>
    setMethods((l) => {
      const updated = [...l, { ...m, id: nextId(), isDefault: l.length === 0 }];
      persistRemoteState({ methods: updated });
      return updated;
    });
  const removeMethod = (id: number) =>
    setMethods((l) => {
      const r = l.filter((x) => x.id !== id);
      const updated =
        r.length && !r.some((x) => x.isDefault)
          ? r.map((x, i) => ({ ...x, isDefault: i === 0 }))
          : r;
      persistRemoteState({ methods: updated });
      return updated;
    });
  const setDefaultMethod = (id: number) =>
    setMethods((l) => {
      const updated = l.map((x) => ({ ...x, isDefault: x.id === id }));
      persistRemoteState({ methods: updated });
      return updated;
    });
  const setNotif = (key: NotifKey, patch: Partial<Channels>) =>
    setNotifState((n) => ({ ...n, [key]: { ...n[key], ...patch } }));
  const setPerm = (key: keyof Perms, value: boolean) => {
    setPerms((p) => ({ ...p, [key]: value }));
    if (key === "location") setGps(value);
    if (key === "notifications") setNotifyAllowed(value);
  };
  const cancelActiveOrders = () =>
    setLocalOrders((o) =>
      o.map((x) => {
        if (x.state === "active") {
          if (x.awaazOrderId) {
            void fetch(`/api/orders/${x.awaazOrderId}/cancel`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ reason: "Cancelled in SaathiGo" }),
            }).catch(() => undefined);
          }
          return {
            ...x,
            state: "past",
            status: "Cancelled · Today",
            refund: x.paidWith !== "Cash on delivery",
          };
        }
        return x;
      }),
    );

  const deleteOrder = useCallback(
    (order: Order) => {
      const keysToDismiss = [String(order.id)];
      if (order.awaazOrderId) {
        keysToDismiss.push(order.awaazOrderId);
        void fetch(`/api/orders/${encodeURIComponent(order.awaazOrderId)}`, {
          method: "DELETE",
        }).catch(() => undefined);
      }
      setDismissedOrderKeys((prev) => Array.from(new Set([...prev, ...keysToDismiss])));
      setLocalOrders((prev) => prev.filter((item) => item.id !== order.id));
      if (currentOrder === order.id) {
        setCurrentOrder(null);
      }
    },
    [currentOrder],
  );
  const toggleFavorite = (name: string) =>
    setFavorites((f) => {
      const updated = f.includes(name) ? f.filter((x) => x !== name) : [...f, name];
      persistRemoteState({ favorites: updated });
      return updated;
    });

  useEffect(() => {
    let active = true;
    fetch(`/api/saathigo/state?userId=${encodeURIComponent(userId)}`, {
      cache: "no-store",
    })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ state?: SaathiGoUserState }>) : null,
      )
      .then((payload) => {
        if (!active || !payload?.state) return;
        const remote = payload.state;
        setProfile((prev) => ({ ...prev, ...remote.profile }));
        if (remote.places.length > 0) {
          setPlaces(remote.places);
          const def = remote.places.find((p) => p.isDefault);
          if (def && !initialSnapshot?.deliveryAddress) {
            setPlace(def.address);
          }
        }
        if (remote.methods.length > 0) {
          setMethods(remote.methods);
        }
        setFavorites(remote.favorites);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [initialSnapshot?.deliveryAddress, userId]);

  return {
    profile,
    updateProfile,
    methods,
    addMethod,
    removeMethod,
    setDefaultMethod,
    notif,
    setNotif,
    language,
    setLanguage,
    perms,
    setPerm,
    privacy,
    setPrivacy,
    referrals,
    coupon,
    setCoupon,
    savePlace,
    removePlace,
    setDefaultPlace,
    cancelActiveOrders,
    deleteOrder,
    place,
    setPlace,
    pickup,
    setPickup,
    drop,
    setDrop,
    places,
    setPlaces,
    orders,
    setOrders,
    qty,
    setQtyFor,
    notices,
    setNotices,
    favorites,
    toggleFavorite,
    payMethod,
    setPayMethod,
    attempts,
    setAttempts,
    lastPaid,
    recordPayment,
    completeOrder,
    rideType,
    setRideType,
    pkg,
    setPkg,
    gps,
    setGps,
    notifyAllowed,
    setNotifyAllowed,
    activeSnapshot,
  };
}

type Store = ReturnType<typeof useStoreState>;
const StoreCtx = createContext<Store | null>(null);

export function StoreProvider({
  children,
  userId = "demo-user",
  initialAwaazOrder,
  syncedAwaazOrders,
}: {
  children: ReactNode;
  userId?: string;
  initialAwaazOrder?: { order: AwaazOrder; events?: StatusEvent[] } | null;
  syncedAwaazOrders?: AwaazOrder[];
}) {
  const value = useStoreState({ userId, initialAwaazOrder, syncedAwaazOrders });
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): Store {
  const v = useContext(StoreCtx);
  if (!v) throw new Error("useStore must be used inside StoreProvider");
  return v;
}
