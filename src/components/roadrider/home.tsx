"use client";

import { useState } from "react";
import {
  Button,
  Icon,
  LocationRows,
  Logo,
  MapArt,
  PHOTOS,
  serviceMeta,
  type Service,
} from "./ui";
import { useNav } from "./nav";
import { AvatarFace } from "./kit";
import { PKG_FARE, PKG_NAMES, RIDE_FARE, RIDE_NAMES, inr, useStore } from "./store";

export function Header({ dark = false }: { dark?: boolean }) {
  const nav = useNav();
  const { place } = useStore();
  return (
    <header className={`app-header ${dark ? "dark" : ""}`}>
      <button
        data-interactive="true"
        className="location"
        onClick={() => nav.open("C5", { target: "deliver" })}
        aria-label="Change delivery location"
      >
        <span className="location-icon">
          <Icon name="pin" size={16} />
        </span>
        <div>
          <small>Delivering to</small>
          <strong>{place}</strong>
        </div>
        <span className="chevron">⌄</span>
      </button>
      <button
        data-interactive="true"
        className="icon-button"
        aria-label="Notifications"
        onClick={() => nav.open("C12")}
      >
        <Icon name="bell" size={20} />
        <i />
      </button>
      <button
        data-interactive="true"
        className="avatar"
        aria-label="Account"
        onClick={() => nav.go("account")}
      >
        <AvatarFace />
      </button>
    </header>
  );
}

export function ServiceTabs({
  service,
  onSelect,
}: {
  service: Service;
  onSelect: (value: Service) => void;
}) {
  const items: [Service, string, string][] = [
    ["food", "food", "Food"],
    ["rides", "car", "Rides"],
    ["grocery", "bag", "Grocery"],
    ["courier", "box", "Courier"],
  ];
  return (
    <nav className="service-tabs">
      {items.map(([id, icon, label]) => (
        <button
          data-interactive="true"
          key={id}
          className={id === service ? "active" : ""}
          onClick={() => onSelect(id)}
        >
          <Icon name={icon} size={16} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

export type TabId = "home" | "navcart" | "orders" | "account";
const TABS: [TabId, string, string][] = [
  ["home", "home", "Home"],
  ["navcart", "bag", "Cart"],
  ["orders", "receipt", "Orders"],
  ["account", "user", "Account"],
];
export function BottomNav({
  active,
  count,
  onSelect,
}: {
  active: TabId;
  count: number;
  onSelect: (value: TabId) => void;
}) {
  return (
    <nav className="bottom-nav" aria-label="SaathiGo navigation">
      <div className="sg-nav-brand">
        <Logo light />
      </div>
      <div className="sg-nav-links">
        {TABS.map(([id, icon, label]) => (
          <button
            data-interactive="true"
            key={id}
            className={id === active ? "active" : ""}
            aria-current={id === active ? "page" : undefined}
            aria-label={
              id === "navcart" && count > 0
                ? `Cart, ${count} item${count > 1 ? "s" : ""}`
                : label
            }
            onClick={() => onSelect(id)}
          >
            <span>
              <Icon name={icon} size={18} />
              {id === "navcart" && count > 0 && <i aria-hidden="true">{count}</i>}
            </span>
            <small>{label}</small>
          </button>
        ))}
      </div>
    </nav>
  );
}

function SearchBar({ placeholder, service }: { placeholder: string; service: Service }) {
  const nav = useNav();
  const [q, setQ] = useState("");
  const search = () => nav.open("C9", { service, query: q });
  return (
    <div className="search-bar">
      <button data-interactive="true" aria-label="Search" onClick={search}>
        <Icon name="search" size={20} />
      </button>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && search()}
        aria-label={placeholder}
        placeholder={placeholder}
      />
      <button
        data-interactive="true"
        aria-label="Search filters"
        onClick={() => nav.open("MORE", { label: "Filter & sort" })}
      >
        <Icon name="filter" size={18} />
      </button>
    </div>
  );
}

export function FoodHome({
  onOpen,
  onService,
}: {
  onOpen: () => void;
  onService: (s: Service) => void;
}) {
  const nav = useNav();
  const { favorites, toggleFavorite } = useStore();
  const categories = [
    ["🍕", "Pizza"],
    ["🍔", "Burgers"],
    ["🍲", "Biryani"],
    ["🥡", "Chinese"],
    ["＋", "More"],
  ];
  const fav = (name: string) => favorites.includes(name);
  return (
    <>
      <section
        className="hero food-hero"
        style={{ backgroundImage: `url(${PHOTOS.food})` }}
      >
        <Header dark />
        <ServiceTabs service="food" onSelect={onService} />
        <div className="hero-copy">
          <p>{serviceMeta.food.kicker}</p>
          <h1>
            Delicious food,
            <br />
            delivered fast.
          </h1>
        </div>
      </section>
      <div className="home-body food-body">
        <SearchBar placeholder="Search dishes or restaurants" service="food" />
        <div className="section-heading">
          <h2>What are you craving?</h2>
        </div>
        <div className="categories">
          {categories.map(([icon, label]) => (
            <button
              data-interactive="true"
              key={label}
              onClick={() =>
                nav.open("C9", { service: "food", query: label === "More" ? "" : label })
              }
            >
              <span>{icon}</span>
              <small>{label}</small>
            </button>
          ))}
        </div>
        <div className="section-heading">
          <h2>Popular near you</h2>
          <button>See all</button>
        </div>
        <div
          className="restaurant-card"
          role="button"
          tabIndex={0}
          data-interactive="true"
          onClick={onOpen}
          onKeyDown={(e) => e.key === "Enter" && onOpen()}
        >
          <div
            className="restaurant-photo"
            style={{ backgroundImage: `url(${PHOTOS.food2})` }}
          >
            <span className="discount">20% OFF</span>
            <button
              data-interactive="true"
              className={`heart ${fav("Royal Biryani House") ? "on" : ""}`}
              aria-label="Favorite Royal Biryani House"
              aria-pressed={fav("Royal Biryani House")}
              onClick={(e) => {
                e.stopPropagation();
                toggleFavorite("Royal Biryani House");
              }}
            >
              <Icon name="heart" size={17} />
            </button>
            <p>30 min</p>
          </div>
          <div className="restaurant-info">
            <div>
              <h3>Royal Biryani House</h3>
              <p>Mughlai · North Indian · Biryani</p>
            </div>
            <span className="rating">
              <Icon name="star" size={11} /> 4.7
            </span>
          </div>
        </div>
        <div
          className="restaurant-card closed"
          role="button"
          tabIndex={0}
          data-interactive="true"
          onClick={() => nav.open("D13", { name: "Spice Garden" })}
          onKeyDown={(e) =>
            e.key === "Enter" && nav.open("D13", { name: "Spice Garden" })
          }
        >
          <div
            className="restaurant-photo"
            style={{ backgroundImage: `url(${PHOTOS.food})` }}
          >
            <span className="discount muted">CLOSED</span>
            <button
              data-interactive="true"
              className={`heart ${fav("Spice Garden") ? "on" : ""}`}
              aria-label="Favorite Spice Garden"
              aria-pressed={fav("Spice Garden")}
              onClick={(e) => {
                e.stopPropagation();
                toggleFavorite("Spice Garden");
              }}
            >
              <Icon name="heart" size={17} />
            </button>
            <p>Opens 6 PM</p>
          </div>
          <div className="restaurant-info">
            <div>
              <h3>Spice Garden</h3>
              <p>North Indian · Tandoor · Kebabs</p>
            </div>
            <span className="rating">
              <Icon name="star" size={11} /> 4.5
            </span>
          </div>
        </div>
        <div className="section-heading">
          <h2>Offers for you</h2>
        </div>
        <div className="offers">
          <article>
            <span>FIRST ORDER</span>
            <strong>Flat 50% off</strong>
            <small>Use WELCOME50</small>
          </article>
          <article>
            <span>FREE DELIVERY</span>
            <strong>Weekend treat</strong>
            <small>On orders over ₹299</small>
          </article>
        </div>
      </div>
    </>
  );
}

const RENTALS = [
  ["1 hr", "10 km"],
  ["2 hr", "20 km"],
  ["4 hr", "40 km"],
  ["8 hr", "80 km"],
];
export function RidesHome({
  onOpen,
  onService,
}: {
  onOpen: () => void;
  onService: (s: Service) => void;
}) {
  const nav = useNav();
  const { rideType, setRideType, pickup, drop } = useStore();
  const [tab, setTab] = useState<"ride" | "rental">("ride");
  const rental = rideType >= 4;
  const pickTab = (t: "ride" | "rental") => {
    setTab(t);
    setRideType(t === "ride" ? 1 : 5);
  };
  const book = () => {
    if (!drop && tab === "ride") {
      nav.open("C5", { target: "drop" });
      return;
    }
    onOpen();
  };
  const bands = [
    ["BIKE", "₹48–62", "3 min"],
    ["AUTO", "₹86–102", "5 min"],
    ["CAB", "₹148–176", "7 min"],
    ["XL", "₹218–245", "9 min"],
  ];
  return (
    <div className="rides-page">
      <Header dark />
      <ServiceTabs service="rides" onSelect={onService} />
      <div className="segment">
        <button
          data-interactive="true"
          className={tab === "ride" ? "selected" : ""}
          onClick={() => pickTab("ride")}
        >
          Book a ride
        </button>
        <button
          data-interactive="true"
          className={tab === "rental" ? "selected" : ""}
          onClick={() => pickTab("rental")}
        >
          Hourly rental
        </button>
      </div>
      <MapArt />
      <LocationRows
        pickup={pickup}
        drop={drop}
        onPickup={() => nav.open("C5", { target: "pickup" })}
        onDrop={() => nav.open("C5", { target: "drop" })}
      />
      {tab === "ride" ? (
        <>
          <div className="section-heading">
            <h2>Choose a ride</h2>
            <span>Fare estimate</span>
          </div>
          <div className="ride-options">
            {bands.map(([abbr, price, time], i) => (
              <button
                data-interactive="true"
                key={abbr}
                className={rideType === i ? "selected" : ""}
                aria-pressed={rideType === i}
                onClick={() => setRideType(i)}
              >
                <span className="vehicle">{abbr}</span>
                <strong>{RIDE_NAMES[i]}</strong>
                <b>{price}</b>
                <small>{time}</small>
              </button>
            ))}
          </div>
          <Button onClick={book}>
            Book {RIDE_NAMES[rideType]} · {bands[rideType][1]}{" "}
            <Icon name="arrow" size={19} />
          </Button>
        </>
      ) : (
        <>
          <div className="section-heading">
            <h2>Choose a package</h2>
            <span>Includes fuel</span>
          </div>
          <div className="ride-options">
            {RENTALS.map(([hrs, km], i) => (
              <button
                data-interactive="true"
                key={hrs}
                className={rideType === 4 + i ? "selected" : ""}
                aria-pressed={rideType === 4 + i}
                onClick={() => setRideType(4 + i)}
              >
                <span className="vehicle">{hrs.toUpperCase()}</span>
                <strong>{km}</strong>
                <b>{inr(RIDE_FARE[4 + i])}</b>
                <small>Cab</small>
              </button>
            ))}
          </div>
          <Button onClick={onOpen} disabled={!rental}>
            Book {RIDE_NAMES[rideType]} · {inr(RIDE_FARE[rideType])}{" "}
            <Icon name="arrow" size={19} />
          </Button>
        </>
      )}
    </div>
  );
}

export function GroceryHome({
  onOpen,
  onService,
}: {
  onOpen: () => void;
  onService: (s: Service) => void;
}) {
  const nav = useNav();
  const { favorites, toggleFavorite } = useStore();
  const categories = [
    ["FR", "Fruits"],
    ["VG", "Veggies"],
    ["ML", "Dairy"],
    ["SN", "Snacks"],
    ["＋", "More"],
  ];
  const products = [
    ["Farm fresh tomatoes", "500 g", "₹32", "₹45"],
    ["Organic broccoli", "1 piece", "₹69", "₹89"],
  ];
  return (
    <div className="grocery-page">
      <Header />
      <ServiceTabs service="grocery" onSelect={onService} />
      <section
        className="grocery-hero"
        style={{ backgroundImage: `url(${PHOTOS.grocery})` }}
      >
        <div>
          <p>FARM FRESH · EVERYDAY</p>
          <h1>
            Fresh groceries
            <br />
            at your doorstep.
          </h1>
          <span>Delivery in 15 minutes</span>
        </div>
      </section>
      <SearchBar placeholder="Search 10,000+ products" service="grocery" />
      <div className="section-heading">
        <h2>Shop by category</h2>
        <button>See all</button>
      </div>
      <div className="categories grocery-categories">
        {categories.map(([icon, label]) => (
          <button
            data-interactive="true"
            key={label}
            onClick={() =>
              nav.open("C9", {
                service: "grocery",
                query:
                  label === "More"
                    ? ""
                    : label === "Fruits"
                      ? "Banana"
                      : label === "Veggies"
                        ? "tomato"
                        : label === "Dairy"
                          ? "milk"
                          : "bread",
              })
            }
          >
            <span>{icon}</span>
            <small>{label}</small>
          </button>
        ))}
      </div>
      <article className="green-banner">
        <div>
          <small>FRESH & HEALTHY</small>
          <strong>Up to 30% off</strong>
          <button data-interactive="true" onClick={onOpen}>
            Shop now <Icon name="arrow" size={14} />
          </button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PHOTOS.produce} alt="Fresh vegetables" />
      </article>
      <div className="section-heading">
        <h2>Daily essentials</h2>
        <button>See all</button>
      </div>
      <div className="product-grid">
        {products.map(([name, unit, price, old], i) => (
          <article key={name}>
            <div
              className="product-photo"
              style={{ backgroundImage: `url(${i ? PHOTOS.produce : PHOTOS.grocery})` }}
            >
              <span>{i ? "22%" : "28%"} OFF</span>
              <button
                data-interactive="true"
                className={favorites.includes(name) ? "on" : ""}
                aria-label={`Favorite ${name}`}
                aria-pressed={favorites.includes(name)}
                onClick={() => toggleFavorite(name)}
              >
                <Icon name="heart" size={16} />
              </button>
            </div>
            <h3>{name}</h3>
            <small>{unit}</small>
            <div>
              <b>{price}</b>
              <del>{old}</del>
              <button data-interactive="true" aria-label={`Add ${name}`} onClick={onOpen}>
                <Icon name="plus" size={18} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function CourierHome({
  onOpen,
  onService,
}: {
  onOpen: () => void;
  onService: (s: Service) => void;
}) {
  const nav = useNav();
  const { pkg, setPkg, pickup, drop } = useStore();
  const [tab, setTab] = useState<"send" | "track">("send");
  const [id, setId] = useState("");
  const [tracked, setTracked] = useState<string | null>(null);
  const [error, setError] = useState("");
  const abbrs = ["DOC", "S", "M", "L"],
    weights = ["Up to 500 g", "Up to 2 kg", "Up to 5 kg", "Up to 10 kg"];
  const quote = () => {
    if (!drop) {
      nav.open("C5", { target: "drop" });
      return;
    }
    onOpen();
  };
  const track = () => {
    const v = id.trim().toUpperCase();
    if (!/^SG-?\d{5}$/.test(v)) {
      setError("We couldn't find that ID. Try SG-48213.");
      setTracked(null);
      return;
    }
    setError("");
    setTracked(v.includes("-") ? v : `SG-${v.slice(2)}`);
  };
  const steps = ["Booked", "Picked up", "In transit", "Delivered"];
  return (
    <div className="courier-page">
      <section
        className="courier-hero"
        style={{ backgroundImage: `url(${PHOTOS.rider})` }}
      >
        <Header dark />
        <ServiceTabs service="courier" onSelect={onService} />
        <div>
          <p>FAST · SAFE · RELIABLE</p>
          <h1>
            Send anything,
            <br />
            anywhere.
          </h1>
          <span>Doorstep pickup in minutes</span>
        </div>
      </section>
      <div className="courier-sheet">
        <div className="segment">
          <button
            data-interactive="true"
            className={tab === "send" ? "selected" : ""}
            onClick={() => setTab("send")}
          >
            Send package
          </button>
          <button
            data-interactive="true"
            className={tab === "track" ? "selected" : ""}
            onClick={() => setTab("track")}
          >
            Track package
          </button>
        </div>
        {tab === "send" ? (
          <>
            <LocationRows
              courier
              pickup={pickup}
              drop={drop}
              onPickup={() => nav.open("C5", { target: "pickup" })}
              onDrop={() => nav.open("C5", { target: "drop" })}
            />
            <div className="section-heading">
              <h2>Package type</h2>
            </div>
            <div className="package-grid">
              {PKG_NAMES.map((name, i) => (
                <button
                  data-interactive="true"
                  key={name}
                  className={i === pkg ? "selected" : ""}
                  aria-pressed={i === pkg}
                  onClick={() => setPkg(i)}
                >
                  <span>{abbrs[i]}</span>
                  <strong>{name}</strong>
                  <small>{weights[i]}</small>
                </button>
              ))}
            </div>
            <div className="estimate">
              <div>
                <small>ESTIMATED PRICE</small>
                <strong>
                  {inr(PKG_FARE[pkg])} – {inr(PKG_FARE[pkg] + 20)}
                </strong>
              </div>
              <div>
                <small>DELIVERY</small>
                <b>35–45 min</b>
              </div>
            </div>
            <Button onClick={quote}>
              Get quote <Icon name="arrow" size={19} />
            </Button>
            <div className="trust-row">
              {[
                ["clock", "Live tracking"],
                ["shield", "Secure"],
                ["home", "Doorstep pickup"],
              ].map(([icon, label]) => (
                <div key={label}>
                  <span>
                    <Icon name={icon} size={18} />
                  </span>
                  <small>{label}</small>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="track-panel">
            <div className="section-heading">
              <h2>Track a package</h2>
            </div>
            <label className={`phone-input track-input ${error ? "invalid" : ""}`}>
              <span>
                <Icon name="box" size={16} />
              </span>
              <input
                value={id}
                onChange={(e) => {
                  setId(e.target.value);
                  setError("");
                }}
                onKeyDown={(e) => e.key === "Enter" && track()}
                placeholder="Enter tracking ID"
                aria-label="Tracking ID"
              />
            </label>
            {error && (
              <p className="field-error">
                <Icon name="alert" size={13} />
                {error}
              </p>
            )}
            <div className="chip-row">
              <button
                data-interactive="true"
                onClick={() => {
                  setId("SG-48213");
                  setError("");
                }}
              >
                Try SG-48213
              </button>
            </div>
            <Button onClick={track}>Track package</Button>
            {tracked && (
              <div className="timeline" aria-live="polite">
                <h3>{tracked} · Small box</h3>
                {steps.map((s, i) => (
                  <div key={s} className={i < 2 ? "done" : i === 2 ? "now" : ""}>
                    <i>{i < 2 && <Icon name="check" size={11} />}</i>
                    <div>
                      <strong>{s}</strong>
                      <small>
                        {i === 0
                          ? "Today, 11:05 AM"
                          : i === 1
                            ? "Today, 11:32 AM"
                            : i === 2
                              ? "Arriving in about 18 min"
                              : "Estimated 1:10 PM"}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
