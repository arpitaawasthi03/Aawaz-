"use client";

import Link from "next/link";
import type { AgentResponse, Domain, ProviderOption } from "@/types/agent";
import type { AppLanguage } from "@/features/voice/types";
import { languageCopy } from "@/features/voice/language";
import { SaathiGoApp } from "@/components/roadrider/RoadRiderApp";
import { awaazDomainToService } from "@/components/roadrider/store";

interface RideFlowPanelProps {
  state: AgentResponse | null;
  language: AppLanguage;
  busy: boolean;
  onSelect: (option: ProviderOption) => void;
  onConfirm: (confirmed: boolean) => void;
  onShareLocation: () => void;
  onNewRide: () => void;
}

function formatPrice(price: number, language: AppLanguage): string {
  const locale = language === "hi" ? "hi-IN" : "en-IN";
  return "₹" + new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(price);
}

function optionsHeading(domain: Domain | null, language: AppLanguage): string {
  const copy = languageCopy[language];
  if (domain === "food") {
    return copy.optionsHeadingFood;
  }
  if (domain === "grocery") {
    return copy.optionsHeadingGrocery;
  }
  if (domain === "courier") {
    return copy.optionsHeadingCourier;
  }
  return copy.optionsHeadingRide;
}

function DomainGlyph({ domain }: { domain: Domain }) {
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

function OptionMetaSummary({
  option,
  language,
}: {
  option: ProviderOption;
  language: AppLanguage;
}) {
  const copy = languageCopy[language];
  if (option.domain === "ride" || option.domain === "courier") {
    return (
      <p className="summary-route">
        <span>{option.meta.pickup}</span>
        <span aria-hidden="true">→</span>
        <span>{option.meta.drop}</span>
      </p>
    );
  }
  return (
    <div className="order-items-breakdown">
      <ul>
        {option.meta.itemBreakdown.map((item) => (
          <li key={item.name}>
            <span>
              {item.quantity}
              {item.unit ? ` ${item.unit}` : "×"} {item.name}
            </span>
            <span>{formatPrice(item.lineTotal, language)}</span>
          </li>
        ))}
        <li className="delivery-fee-row">
          <span>{copy.deliveryFeeLabel}</span>
          <span>{formatPrice(option.meta.deliveryFee, language)}</span>
        </li>
      </ul>
      <p className="delivery-address-note">
        {copy.deliverToLabel}: {option.meta.deliveryAddress}
      </p>
    </div>
  );
}

export function RideFlowPanel({
  state,
  language,
  busy,
  onSelect,
  onConfirm,
  onShareLocation,
  onNewRide,
}: RideFlowPanelProps) {
  const copy = languageCopy[language];
  if (!state) {
    return null;
  }

  if (state.canShareLocation) {
    return (
      <section
        className="ride-flow-card location-card"
        aria-labelledby="location-heading"
      >
        <div className="ride-flow-heading">
          <span className="flow-step-number" aria-hidden="true">
            1
          </span>
          <h2 id="location-heading">{copy.shareLocationLabel}</h2>
        </div>
        <p className="location-note">{state.assistantText}</p>
        <button
          className="primary-flow-button location-share-button"
          disabled={busy}
          onClick={onShareLocation}
          type="button"
        >
          {copy.shareLocationLabel}
        </button>
      </section>
    );
  }

  if (state.phase === "options" && state.options.length > 0) {
    const cheapestPrice = Math.min(...state.options.map((option) => option.price));
    const activeDomain = state.domain ?? state.options[0]?.domain ?? "ride";
    const etaPrefix = activeDomain === "ride" ? copy.etaLabel : copy.deliveryEtaLabel;

    return (
      <section className="ride-flow-card" aria-labelledby="options-heading">
        <div className="ride-flow-heading">
          <span className="flow-step-number" aria-hidden="true">
            2
          </span>
          <h2 id="options-heading">{optionsHeading(activeDomain, language)}</h2>
        </div>

        {activeDomain === "ride" && state.slots.pickup && state.slots.drop ? (
          <div className="ride-route-strip">
            <span className="route-point-icon" aria-hidden="true">
              <span />
            </span>
            <p>
              <span>{state.slots.pickup}</span>
              <span className="route-arrow" aria-hidden="true">
                →
              </span>
              <span>{state.slots.drop}</span>
            </p>
          </div>
        ) : (
          <div className="ride-route-strip">
            <p>
              <span>{state.options[0]?.title}</span>
            </p>
          </div>
        )}

        <div className="ride-options-list">
          {state.options.map((option, index) => (
            <button
              aria-label={
                option.provider +
                ", " +
                option.title +
                ", " +
                formatPrice(option.price, language) +
                ", " +
                etaPrefix +
                " " +
                option.etaMin +
                " minutes. Choose option " +
                (index + 1)
              }
              className={
                "ride-option-card " +
                (option.price === cheapestPrice ? "is-cheapest" : "")
              }
              disabled={busy}
              key={option.id}
              onClick={() => onSelect(option)}
              type="button"
            >
              <span className="option-visual-box">
                <DomainGlyph domain={option.domain} />
              </span>
              <span className="option-card-body">
                <span className="ride-option-topline">
                  <span className="ride-option-provider-group">
                    <span className="option-ordinal-badge">
                      {copy.optionOrdinals[index] ?? `#${index + 1}`}
                    </span>
                    <span className="ride-option-provider">{option.provider}</span>
                  </span>
                  {option.price === cheapestPrice ? (
                    <span className="cheapest-pill">★ {copy.cheapestLabel}</span>
                  ) : null}
                </span>
                <span className="ride-option-title">{option.title}</span>
                <span className="ride-option-bottomline">
                  <span className="ride-option-price">
                    {formatPrice(option.price, language)}
                  </span>
                  <span className="ride-option-eta">
                    {etaPrefix} {option.etaMin} min
                  </span>
                </span>
              </span>
              <span className="option-go-circle" aria-hidden="true">
                →
              </span>
            </button>
          ))}
        </div>
        <p className="flow-footnote">{state.assistantText}</p>
      </section>
    );
  }

  if (state.phase === "confirm" && state.selectedOption) {
    const option = state.selectedOption;
    const etaPrefix = option.domain === "ride" ? copy.etaLabel : copy.deliveryEtaLabel;
    return (
      <section className="ride-flow-card confirm-card" aria-labelledby="confirm-heading">
        <div className="ride-flow-heading">
          <span className="flow-step-number" aria-hidden="true">
            3
          </span>
          <h2 id="confirm-heading">{copy.confirmationHeading}</h2>
        </div>
        <div className="confirmation-summary">
          <p className="summary-provider">{option.provider}</p>
          <OptionMetaSummary option={option} language={language} />
          <p className="summary-price">{formatPrice(option.price, language)}</p>
          <p className="summary-eta">
            {etaPrefix} {option.etaMin} min
          </p>
        </div>
        <p className="flow-footnote">{state.assistantText}</p>
        <div className="confirmation-actions">
          <button
            className="confirm-yes-button"
            disabled={busy}
            onClick={() => onConfirm(true)}
            type="button"
          >
            {busy ? copy.workingLabel : `✓ ${copy.yesLabel}`}
          </button>
          <button
            className="confirm-no-button"
            disabled={busy}
            onClick={() => onConfirm(false)}
            type="button"
          >
            {`✕ ${copy.noLabel}`}
          </button>
        </div>
      </section>
    );
  }

  if (state.phase === "status" && state.order) {
    const orderOption = state.order.option;
    const roadRiderService = awaazDomainToService(state.order.domain);
    return (
      <section className="ride-flow-card status-card" aria-labelledby="status-heading">
        <div className="ride-flow-heading">
          <span className="flow-step-number flow-step-complete" aria-hidden="true">
            ✓
          </span>
          <h2 id="status-heading">{copy.statusHeading}</h2>
        </div>

        <div className="status-order-summary">
          <p className="summary-provider">
            {orderOption.provider} · {formatPrice(orderOption.price, language)}
          </p>
        </div>

        <SaathiGoApp
          key={state.order.id}
          placedOrder={{ order: state.order, events: state.events }}
          variant="embedded"
        />

        <div className="confirmation-actions">
          <button
            className="secondary-flow-button"
            disabled={busy}
            onClick={onNewRide}
            type="button"
          >
            {copy.bookAnotherLabel}
          </button>
          <Link
            className="secondary-flow-button"
            href={`/saathigo?service=${roadRiderService}`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              textDecoration: "none",
            }}
          >
            SaathiGo Full View →
          </Link>
        </div>
      </section>
    );
  }

  return null;
}
