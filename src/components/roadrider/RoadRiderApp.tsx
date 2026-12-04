"use client";

import "./roadrider.css";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Order as AwaazOrder, StatusEvent } from "@/types/agent";
import { Icon, type Service } from "./ui";
import { NavCtx, type Route, type Screen } from "./nav";
import {
  StoreProvider,
  awaazDomainToService,
  orderTotal,
  inr,
  methodsFor,
  PAY_METHODS,
  MIN_ORDER,
  STOCK,
  RIDE_NAMES,
  useStore,
} from "./store";
import {
  BottomNav,
  CourierHome,
  FoodHome,
  GroceryHome,
  RidesHome,
  type TabId,
} from "./home";
import {
  CheckoutScreen,
  K1_AccountHome,
  NavCart,
  OrdersScreen,
  ServiceDetail,
} from "./flow";
import {
  A8_ProcessingLoader,
  A9_NoInternet,
  A10_ServerError,
  A11_Maintenance,
  A12_ForceUpdate,
  A13_LocationDenied,
  A16_ServiceUnavailable,
  A17_NotFound,
  A18_PaymentProcessing,
  A19_PaymentSuccess,
  A20_PaymentFailed,
} from "./screens/system";
import {
  C5_LocationPicker,
  C9_SearchResults,
  C12_Notifications,
  D13_RestaurantClosed,
  D14_CartConflict,
  E9_NoDrivers,
  F13_GroceryWarning,
  type LocTarget,
} from "./screens/shared";
import { MoreScreen } from "./screens/more";
import {
  K2_EditProfile,
  K3_SavedAddresses,
  K4_ReferAndEarn,
  K5_NotificationSettings,
  K6_Language,
} from "./screens/account";
import {
  B10_TermsViewer,
  K7_PrivacyPermissions,
  K8_DeleteAccount,
  K10_About,
  K11_RateApp,
  K12_ChangePhone,
} from "./screens/account2";
import { C7_AddressForm } from "./screens/address";
import {
  C13_Offers,
  C15_ApplyCoupon,
  D12_Favorites,
  H3_AddCardUpi,
  H4_PaymentMethods,
  L1_HelpHome,
} from "./screens/related";
import { J7_RefundStatus, OrderDetail } from "./screens/orders";
import { Dialog } from "./kit";

const FLOW: Screen[] = [
  "detail",
  "cart",
  "address",
  "payment",
  "confirmed",
  "tracking",
  "complete",
];
const RIDE_FLOW: Screen[] = [
  "detail",
  "cart",
  "payment",
  "confirmed",
  "tracking",
  "complete",
];
const NEUTRAL_SCREENS: Screen[] = ["orders", "account"];
const VERTICAL_OVERLAY = /^(C9|D13|D14|E|F|G)/;
const HIDE_NAV = /^(A8|A9|A11|A12|A18|B_LOC|K8|K12)$/;
const TAB_OF: Record<Screen, TabId> = {
  home: "home",
  detail: "home",
  cart: "navcart",
  address: "navcart",
  payment: "navcart",
  navcart: "navcart",
  confirmed: "orders",
  tracking: "orders",
  complete: "orders",
  orders: "orders",
  account: "account",
};
const TONE_ICON = {
  success: "check",
  error: "alert",
  info: "info",
  warning: "alert",
} as const;
const TONE_LABEL = {
  success: "Success",
  error: "Error",
  info: "Info",
  warning: "Heads up",
} as const;

interface SaathiGoShellProps {
  initialService: Service;
  initialScreen: Screen;
  initialOverlayId?: string;
  variant: "standalone" | "embedded";
  onReset: () => void;
}

function SaathiGoShell({
  initialService,
  initialScreen,
  initialOverlayId,
  variant,
  onReset,
}: SaathiGoShellProps) {
  const store = useStore();
  const [service, setService] = useState<Service>(initialService);
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [stack, setStack] = useState<Route[]>(() =>
    initialOverlayId ? [{ id: initialOverlayId }] : [],
  );
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [toastMsg, setToastMsg] = useState<{
    id: number;
    message: string;
    tone: keyof typeof TONE_ICON;
  } | null>(null);
  const toastId = useRef(0);
  const toast = useCallback(
    (message: string, tone: keyof typeof TONE_ICON = "success") => {
      const id = ++toastId.current;
      setToastMsg({ id, message, tone });
      setTimeout(() => setToastMsg((t) => (t && t.id === id ? null : t)), 2600);
    },
    [],
  );
  const drag = useRef<number | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const open = useCallback(
    (id: string, params?: Record<string, unknown>) =>
      setStack((s) => [...s, { id, params }]),
    [],
  );
  const replace = useCallback(
    (id: string, params?: Record<string, unknown>) =>
      setStack((s) => [...s.slice(0, -1), { id, params }]),
    [],
  );
  const close = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const closeAll = useCallback(() => setStack([]), []);
  const top = stack[stack.length - 1];

  useEffect(() => {
    const off = () =>
      setStack((s) => (s[s.length - 1]?.id === "A9" ? s : [...s, { id: "A9" }]));
    window.addEventListener("offline", off);
    return () => window.removeEventListener("offline", off);
  }, []);

  const refresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 700);
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (!top && screen === "home" && (scroller.current?.scrollTop ?? 1) === 0)
      drag.current = e.clientY;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (drag.current !== null)
      setPull(Math.max(0, Math.min(90, (e.clientY - drag.current) * 0.5)));
  };
  const endPull = () => {
    if (drag.current !== null && pull >= 55) refresh();
    drag.current = null;
    setPull(0);
  };

  const selectService = (value: Service) => {
    setService(value);
    setScreen("home");
  };
  const q = store.qty[service];
  const startFlow = () => {
    if (service === "rides" || service === "courier") store.setQtyFor(service, 1);
    else if (q === 0) store.setQtyFor(service, 1);
    setScreen("detail");
  };
  const orderFlow = service === "rides" ? RIDE_FLOW : FLOW;
  const back = () => {
    const i = orderFlow.indexOf(screen);
    setScreen(i <= 0 ? "home" : orderFlow[i - 1]);
  };

  const confirmRide = () =>
    open("A8", {
      message: "Confirming your booking",
      sub: `Finding the best ${RIDE_NAMES[store.rideType]} near you`,
      done: () => {
        if (store.rideType === 3) replace("E9");
        else {
          close();
          setScreen("cart");
        }
      },
    });

  const next = () => {
    if (screen === "complete") {
      store.completeOrder(service);
      setScreen("home");
      return;
    }
    if (screen === "detail" && service === "rides") {
      confirmRide();
      return;
    }
    const i = orderFlow.indexOf(screen);
    setScreen(orderFlow[Math.min(i + 1, orderFlow.length - 1)]);
  };

  const changeQty = (delta: number) => {
    const n = q + delta;
    if (n > STOCK[service]) {
      open(service === "food" ? "D14" : "F13", {
        kind: "stock",
        available: STOCK[service],
      });
      return;
    }
    store.setQtyFor(service, n);
  };

  const checkout = () => {
    if (service === "grocery" && store.qty.grocery * 164 < MIN_ORDER.grocery) {
      open("F13", {
        kind: "minimum",
        needed: inr(MIN_ORDER.grocery - store.qty.grocery * 164),
      });
      return;
    }
    setScreen("cart");
  };

  const startPayment = () => {
    const amount = orderTotal(
      service,
      q,
      store.rideType,
      store.pkg,
      store.coupon,
      store.referrals,
    ).total;
    const method = methodsFor(service).includes(store.payMethod) ? store.payMethod : 0;
    const run = () => {
      let reason = "";
      if (method === 1 && store.attempts === 0) {
        reason = "Your bank declined the card.";
      }
      if (reason) {
        store.setAttempts((a) => a + 1);
        replace("A20", { reason, amount });
        return;
      }
      replace("A19", { amount, method });
    };
    open("A18", { amount, method, done: run });
  };

  const guard = useRef(false);
  const [leave, setLeave] = useState<TabId | null>(null);
  const toTab = (id: TabId) => {
    setLeave(null);
    closeAll();
    setScreen(id);
    scroller.current?.scrollTo({ top: 0 });
  };
  const jumpTab = (id: TabId) => {
    const atRoot = !top && screen === id;
    if (atRoot) {
      scroller.current?.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (guard.current || screen === "address" || screen === "payment") {
      setLeave(id);
      return;
    }
    toTab(id);
  };

  const goHome = () => {
    closeAll();
    setScreen("home");
  };
  const goBrowse = (s: Service = "food") => {
    closeAll();
    selectService(s);
  };

  const renderOverlay = (r: Route): ReactNode => {
    const p = (r.params ?? {}) as Record<string, unknown>;
    const str = (key: string, fallback = ""): string =>
      typeof p[key] === "string" ? (p[key] as string) : fallback;
    const num = (key: string, fallback = 0): number =>
      typeof p[key] === "number" ? (p[key] as number) : fallback;

    switch (r.id) {
      case "A8":
        return (
          <A8_ProcessingLoader
            message={str("message", "Processing")}
            sub={typeof p.sub === "string" ? p.sub : undefined}
            onDone={typeof p.done === "function" ? (p.done as () => void) : close}
          />
        );
      case "A9":
        return <A9_NoInternet onRetry={close} onBack={close} />;
      case "A10":
        return (
          <A10_ServerError
            onRetry={close}
            onSupport={() => replace("L1")}
            onBack={close}
          />
        );
      case "A11":
        return <A11_Maintenance onSupport={() => replace("L1")} onBack={close} />;
      case "A12":
        return <A12_ForceUpdate onUpdate={close} />;
      case "A13":
        return (
          <A13_LocationDenied
            onEnable={() => {
              store.setGps(true);
              close();
            }}
            onManual={() => replace("C5", { target: "deliver" })}
          />
        );
      case "A16":
        return (
          <A16_ServiceUnavailable
            place={str("place", "your area")}
            onChange={() => replace("C5", { target: "deliver" })}
            onBack={close}
          />
        );
      case "A17":
        return <A17_NotFound onHome={goHome} onBack={close} />;
      case "A18":
        return (
          <A18_PaymentProcessing
            amount={inr(num("amount"))}
            method={PAY_METHODS[num("method", 0)]}
            onDone={typeof p.done === "function" ? (p.done as () => void) : close}
          />
        );
      case "A19": {
        const amt = num("amount");
        const meth = num("method", 0);
        return (
          <A19_PaymentSuccess
            title={meth === 3 ? "Order confirmed" : undefined}
            tag={meth === 3 ? "Confirmed" : undefined}
            amount={inr(amt)}
            lines={[
              [
                "Order",
                service === "rides"
                  ? `${RIDE_NAMES[store.rideType]} ride`
                  : service === "grocery"
                    ? "Fresh grocery basket"
                    : "Royal Biryani House",
              ],
              [
                meth === 3 ? "Payment" : "Paid with",
                meth === 3 ? "Pay on delivery" : PAY_METHODS[meth],
              ],
              ["Reference", "SG" + String(amt * 13 + 7102)],
            ]}
            cta={service === "rides" ? "View my driver" : "Track my order"}
            onDone={() => {
              store.recordPayment(service, meth, amt);
              closeAll();
              setScreen("confirmed");
            }}
          />
        );
      }
      case "A20":
        return (
          <A20_PaymentFailed
            reason={str("reason", "Payment failed.")}
            amount={inr(num("amount"))}
            onRetry={() =>
              replace("A18", {
                amount: num("amount"),
                method: store.payMethod,
                done: () => {
                  store.setAttempts((a) => a + 1);
                  replace("A19", {
                    amount: num("amount"),
                    method: store.payMethod,
                  });
                },
              })
            }
            onChangeMethod={close}
            onSupport={() => replace("L1")}
          />
        );
      case "C5":
        return (
          <C5_LocationPicker
            target={str("target", "deliver") as LocTarget}
            courier={service === "courier"}
            onClose={close}
            onUnavailable={(pl) => replace("A16", { place: pl })}
            onLocationOff={() => replace("A13")}
            onAddAddress={() => replace("C7")}
          />
        );
      case "C9": {
        const pickedService = str("service", service) as Service;
        return (
          <C9_SearchResults
            service={pickedService}
            initial={str("query")}
            onBack={close}
            onPick={(name, openNow) => {
              if (!openNow) {
                replace("D13", {
                  name: name.includes("Paneer") ? "Spice Garden" : name,
                });
                return;
              }
              closeAll();
              setService(pickedService);
              if (store.qty[pickedService] === 0) store.setQtyFor(pickedService, 1);
              setScreen("detail");
            }}
          />
        );
      }
      case "C12":
        return <C12_Notifications onBack={close} onBrowse={() => goBrowse("food")} />;
      case "D13":
        return (
          <D13_RestaurantClosed
            name={str("name", "Spice Garden")}
            onBrowse={goHome}
            onBack={close}
          />
        );
      case "D14":
        return (
          <D14_CartConflict
            item="Lucknowi Chicken Biryani"
            available={num("available")}
            onKeep={() => {
              store.setQtyFor("food", num("available"));
              close();
            }}
            onRemove={() => {
              store.setQtyFor("food", 0);
              close();
            }}
            onBack={close}
          />
        );
      case "E9":
        return (
          <E9_NoDrivers
            rideName={RIDE_NAMES[store.rideType]}
            onRetry={close}
            onChange={() => {
              store.setRideType(1);
              closeAll();
              setScreen("home");
            }}
            onBack={() => {
              closeAll();
              setScreen("detail");
            }}
          />
        );
      case "F13":
        return (
          <F13_GroceryWarning
            kind={str("kind", "minimum") as "minimum" | "stock"}
            needed={str("needed")}
            available={num("available")}
            onFix={() => {
              store.setQtyFor(
                "grocery",
                str("kind") === "stock" ? num("available") : store.qty.grocery + 1,
              );
              closeAll();
              setService("grocery");
              setScreen("navcart");
            }}
            onBack={close}
          />
        );
      case "K2":
        return <K2_EditProfile />;
      case "K3":
        return <K3_SavedAddresses />;
      case "K4":
        return <K4_ReferAndEarn />;
      case "K5":
        return <K5_NotificationSettings />;
      case "K6":
        return <K6_Language />;
      case "K7":
        return <K7_PrivacyPermissions />;
      case "K8":
        return <K8_DeleteAccount onDeleted={onReset} />;
      case "K10":
        return <K10_About />;
      case "K11":
        return <K11_RateApp />;
      case "K12":
        return <K12_ChangePhone />;
      case "B10":
        return <B10_TermsViewer doc={str("doc", "terms")} />;
      case "C7":
        return <C7_AddressForm id={typeof p.id === "number" ? p.id : undefined} />;
      case "H3":
        return <H3_AddCardUpi />;
      case "H4":
        return <H4_PaymentMethods />;
      case "D12":
        return <D12_Favorites />;
      case "C13":
        return <C13_Offers />;
      case "L1":
        return <L1_HelpHome />;
      case "C15":
        return <C15_ApplyCoupon service={str("service", service) as Service} />;
      case "ORDER":
        return <OrderDetail id={num("id")} />;
      case "J7":
        return <J7_RefundStatus id={num("id")} />;
      case "MORE":
        return <MoreScreen label={str("label")} onBack={close} />;
      default:
        return <A17_NotFound onHome={goHome} onBack={close} />;
    }
  };

  const fallback = (event: React.MouseEvent<HTMLDivElement>) => {
    const button = (event.target as HTMLElement).closest("button");
    if (!button || button.dataset.interactive === "true" || button.disabled) return;
    open("MORE", {
      label:
        button.getAttribute("aria-label") || button.textContent?.trim() || "More options",
    });
  };

  const neutral =
    NEUTRAL_SCREENS.includes(screen) || Boolean(top && !VERTICAL_OVERLAY.test(top.id));
  const showNav = top ? !HIDE_NAV.test(top.id) : screen !== "tracking";

  return (
    <NavCtx.Provider
      value={{
        service,
        selectService,
        go: (s) => {
          closeAll();
          setScreen(s);
        },
        open,
        replace,
        close,
        closeAll,
        toast,
        setGuard: (v) => {
          guard.current = v;
        },
        browse: (s) => {
          closeAll();
          selectService(s);
        },
        startFlow: (s) => {
          closeAll();
          setService(s);
          if (store.qty[s] === 0 || s === "rides" || s === "courier") {
            store.setQtyFor(s, 1);
          }
          setScreen("detail");
        },
      }}
    >
      <div
        className={`rr-root ${variant === "embedded" ? "rr-embedded" : "rr-standalone"}`}
      >
        <div className={`app-shell ${neutral ? "theme-neutral" : `theme-${service}`}`}>
          <div className={`mobile-frame ${showNav ? "has-nav" : ""}`}>
            {showNav && (
              <BottomNav
                active={TAB_OF[screen]}
                count={store.qty[service]}
                onSelect={jumpTab}
              />
            )}
            {pull > 0 || refreshing ? (
              <div className="pull-indicator" style={{ height: refreshing ? 44 : pull }}>
                <Icon name="refresh" size={16} />
                <span>
                  {refreshing
                    ? "Refreshing…"
                    : pull >= 55
                      ? "Release to refresh"
                      : "Pull to refresh"}
                </span>
              </div>
            ) : null}
            <div
              ref={scroller}
              className="screen-scroll"
              onClick={top ? undefined : fallback}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endPull}
              onPointerLeave={endPull}
              onPointerCancel={endPull}
              data-overlay={top ? top.id : undefined}
            >
              {top ? (
                renderOverlay(top)
              ) : (
                <>
                  {screen === "home" && service === "food" && (
                    <FoodHome onOpen={startFlow} onService={selectService} />
                  )}
                  {screen === "home" && service === "rides" && (
                    <RidesHome onOpen={startFlow} onService={selectService} />
                  )}
                  {screen === "home" && service === "grocery" && (
                    <GroceryHome onOpen={startFlow} onService={selectService} />
                  )}
                  {screen === "home" && service === "courier" && (
                    <CourierHome onOpen={startFlow} onService={selectService} />
                  )}
                  {screen === "detail" && (
                    <ServiceDetail service={service} onBack={back} onNext={next} />
                  )}
                  {[
                    "cart",
                    "address",
                    "payment",
                    "confirmed",
                    "tracking",
                    "complete",
                  ].includes(screen) && (
                    <CheckoutScreen
                      service={service}
                      screen={screen}
                      onBack={back}
                      onNext={next}
                      onPay={startPayment}
                      onQty={changeQty}
                    />
                  )}
                  {screen === "navcart" && (
                    <NavCart
                      service={service}
                      onBrowse={() => selectService(service)}
                      onCheckout={checkout}
                      onQty={changeQty}
                    />
                  )}
                  {screen === "orders" && (
                    <OrdersScreen onBrowse={() => selectService("food")} />
                  )}
                  {screen === "account" && <K1_AccountHome />}
                </>
              )}
            </div>
            {toastMsg && (
              <div
                className={`toast tone-${toastMsg.tone}`}
                role="status"
                aria-live="polite"
              >
                <Icon name={TONE_ICON[toastMsg.tone]} size={16} />
                <span>
                  <b>{TONE_LABEL[toastMsg.tone]}</b> {toastMsg.message}
                </span>
              </div>
            )}
            {leave && (
              <Dialog
                title="Leave this screen?"
                text="You have an unfinished step. Your cart stays saved, but anything you have entered here will be lost."
                confirm="Leave"
                cancel="Stay"
                onCancel={() => setLeave(null)}
                onConfirm={() => toTab(leave)}
              />
            )}
          </div>
        </div>
      </div>
    </NavCtx.Provider>
  );
}

export interface SaathiGoAppProps {
  userId?: string;
  placedOrder?: {
    order: AwaazOrder;
    events?: StatusEvent[];
  } | null;
  initialService?: Service;
  initialScreen?: Screen;
  initialOverlayId?: string;
  variant?: "standalone" | "embedded";
}

export function SaathiGoApp({
  userId = "demo-user",
  placedOrder = null,
  initialService,
  initialScreen,
  initialOverlayId,
  variant = "embedded",
}: SaathiGoAppProps) {
  const [epoch, setEpoch] = useState(0);
  const [syncedOrders, setSyncedOrders] = useState<AwaazOrder[]>([]);

  useEffect(() => {
    let active = true;
    fetch(`/api/orders?userId=${encodeURIComponent(userId)}`, { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<{ orders?: AwaazOrder[] }>) : null))
      .then((data) => {
        if (active && data?.orders) {
          setSyncedOrders(data.orders);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [userId]);

  const derivedService =
    initialService ??
    (placedOrder ? awaazDomainToService(placedOrder.order.domain) : "food");
  const derivedScreen = initialScreen ?? (placedOrder ? "confirmed" : "home");

  return (
    <StoreProvider
      key={`${epoch}-${userId}`}
      userId={userId}
      initialAwaazOrder={placedOrder}
      syncedAwaazOrders={syncedOrders}
    >
      <SaathiGoShell
        initialOverlayId={initialOverlayId}
        initialScreen={derivedScreen}
        initialService={derivedService}
        onReset={() => setEpoch((e) => e + 1)}
        variant={variant}
      />
    </StoreProvider>
  );
}
