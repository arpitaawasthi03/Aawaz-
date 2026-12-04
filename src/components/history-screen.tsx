"use client";

import { useEffect, useState } from "react";
import type { Domain, Order } from "@/types/agent";
import type { AppLanguage } from "@/features/voice/types";
import { languageCopy } from "@/features/voice/language";

interface HistoryScreenProps {
  language: AppLanguage;
  busy: boolean;
  onRepeatOrder: (orderId: string) => void;
}

type HistoryFilter = "all" | Domain;

function formatPrice(price: number, language: AppLanguage): string {
  const locale = language === "hi" ? "hi-IN" : "en-IN";
  return "₹" + new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(price);
}

function formatDate(iso: string, language: AppLanguage): string {
  const locale = language === "hi" ? "hi-IN" : "en-IN";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

function domainBadge(domain: Order["domain"], language: AppLanguage): string {
  if (domain === "ride") {
    return language === "hi" ? "राइड" : "Ride";
  }
  if (domain === "food") {
    return language === "hi" ? "खाना" : language === "hinglish" ? "Khana" : "Food";
  }
  if (domain === "courier") {
    return language === "hi" ? "कूरियर" : "Courier";
  }
  return language === "hi" ? "राशन" : language === "hinglish" ? "Kirana" : "Grocery";
}

function HistoryIcon({ domain }: { domain: Domain }) {
  if (domain === "food") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M7 4v7a2 2 0 0 0 4 0V4M9 4v16M16 4v16M16 4c2 0 3 2 3 5h-3" />
      </svg>
    );
  }
  if (domain === "grocery") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M4 5h2l2.2 9.5h9.8l2-7H7.5M9 19a1 1 0 1 0 0 .01M17 19a1 1 0 1 0 0 .01" />
      </svg>
    );
  }
  if (domain === "courier") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M5 13l2-5h10l2 5M4 13h16v4H4zM7 17v2M17 17v2" />
    </svg>
  );
}

export function HistoryScreen({ language, busy, onRepeatOrder }: HistoryScreenProps) {
  const copy = languageCopy[language];
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/orders", { cache: "no-store" });
        if (!res.ok) {
          return;
        }
        const data = (await res.json()) as { orders?: Order[] };
        if (active && Array.isArray(data.orders)) {
          setOrders(data.orders);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filters: { value: HistoryFilter; label: string }[] = [
    { value: "all", label: copy.filterAll },
    { value: "ride", label: copy.filterRides },
    { value: "food", label: copy.filterFood },
    { value: "grocery", label: copy.filterGrocery },
    { value: "courier", label: copy.filterCourier },
  ];

  const visibleOrders =
    filter === "all" ? orders : orders.filter((order) => order.domain === filter);

  async function deleteOrder(orderId: string) {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setOrders((prev) => prev.filter((order) => order.id !== orderId));
    }
  }

  return (
    <section className="subscreen-card" aria-labelledby="history-heading">
      <h1 id="history-heading" className="subscreen-title">
        {copy.historyHeading}
      </h1>

      <div className="filter-pills-row" role="group" aria-label={copy.historyHeading}>
        {filters.map((item) => (
          <button
            aria-pressed={filter === item.value}
            className={"filter-pill " + (filter === item.value ? "is-selected" : "")}
            key={item.value}
            onClick={() => setFilter(item.value)}
            type="button"
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="subscreen-empty">{copy.workingLabel}</p>
      ) : visibleOrders.length === 0 ? (
        <p className="subscreen-empty">{copy.historyEmpty}</p>
      ) : (
        <ul className="history-list">
          {visibleOrders.map((order) => (
            <li className="history-item" key={order.id}>
              <div className="history-item-head">
                <span className="quick-icon-box" aria-hidden="true">
                  <HistoryIcon domain={order.domain} />
                </span>
                <div className="history-item-meta">
                  <div className="history-item-top">
                    <span className="domain-pill">
                      {domainBadge(order.domain, language)}
                    </span>
                    <span className="history-date">
                      {formatDate(order.createdAt, language)}
                    </span>
                  </div>
                  <p className="history-provider">{order.option.provider}</p>
                  <p className="history-detail">
                    {order.option.domain === "ride"
                      ? `${order.option.meta.pickup} → ${order.option.meta.drop}`
                      : order.option.title}
                  </p>
                </div>
              </div>
              <div className="history-item-bottom">
                <strong className="history-price">
                  {formatPrice(order.option.price, language)}
                </strong>
                <div className="history-actions-row">
                  <button
                    className="secondary-flow-button"
                    disabled={busy}
                    onClick={() => void deleteOrder(order.id)}
                    type="button"
                  >
                    {language === "hi" ? "हटाएँ" : "Delete"}
                  </button>
                  <button
                    className="primary-flow-button"
                    disabled={busy}
                    onClick={() => onRepeatOrder(order.id)}
                    type="button"
                  >
                    {copy.repeatOrderLabel}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
