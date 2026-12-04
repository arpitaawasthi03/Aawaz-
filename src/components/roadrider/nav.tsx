"use client";

import { createContext, useContext, useEffect } from "react";
import type { Service } from "./ui";

export type Screen =
  | "home"
  | "detail"
  | "cart"
  | "address"
  | "payment"
  | "confirmed"
  | "tracking"
  | "complete"
  | "navcart"
  | "orders"
  | "account";
export type Route = { id: string; params?: Record<string, unknown> };

export type NavApi = {
  service: Service;
  selectService: (s: Service) => void;
  go: (s: Screen) => void;
  open: (id: string, params?: Record<string, unknown>) => void;
  replace: (id: string, params?: Record<string, unknown>) => void;
  close: () => void;
  closeAll: () => void;
  browse: (s: Service) => void;
  startFlow: (s: Service) => void;
  /** Marks the current screen as holding unsaved input so tab changes ask for confirmation. */
  setGuard: (active: boolean) => void;
  toast: (message: string, tone?: "success" | "error" | "info" | "warning") => void;
};
export const NavCtx = createContext<NavApi | null>(null);
export function useNav(): NavApi {
  const v = useContext(NavCtx);
  if (!v) throw new Error("useNav must be used inside NavCtx.Provider");
  return v;
}

/** Registers unsaved-form state with the app shell while `active` is true. */
export function useLeaveGuard(active: boolean) {
  const { setGuard } = useNav();
  useEffect(() => {
    setGuard(active);
    return () => setGuard(false);
  }, [active, setGuard]);
}
