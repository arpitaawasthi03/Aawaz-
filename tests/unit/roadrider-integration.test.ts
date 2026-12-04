import { describe, expect, it } from "vitest";
import type { Order } from "@/types/agent";
import {
  awaazDomainToService,
  awaazOrderToSaathiGoOrder,
  buildPlacedSnapshot,
} from "@/components/roadrider/store";

describe("SaathiGo order integration helpers", () => {
  it("maps ride, food, and grocery orders into SaathiGo service snapshots", () => {
    const rideOrder: Order = {
      id: "ord-ride-1",
      userId: "demo-user",
      domain: "ride",
      status: "confirmed",
      createdAt: "2026-12-03T10:00:00.000Z",
      familyApproval: "not_required",
      option: {
        id: "opt-1",
        domain: "ride",
        provider: "Rapido Auto (demo)",
        title: "Auto from Charbagh to Gomti Nagar",
        price: 96,
        etaMin: 4,
        meta: {
          vehicle: "auto",
          pickup: "Charbagh",
          drop: "Gomti Nagar",
          distanceKm: 7.4,
        },
      },
    };

    const foodOrder: Order = {
      id: "ord-food-1",
      userId: "demo-user",
      domain: "food",
      status: "confirmed",
      createdAt: "2026-12-03T10:05:00.000Z",
      familyApproval: "not_required",
      option: {
        id: "opt-2",
        domain: "food",
        provider: "Zomato: Annapurna Rasoi (demo)",
        title: "2 Dal Chawal, 4 Roti",
        price: 280,
        etaMin: 24,
        meta: {
          restaurant: "Annapurna Rasoi",
          items: [{ name: "Dal Chawal", quantity: 2 }],
          itemBreakdown: [
            { name: "Dal Chawal", quantity: 2, unitPrice: 110, lineTotal: 220 },
          ],
          deliveryFee: 20,
          deliveryAddress: "Indira Nagar, Lucknow",
        },
      },
    };

    const groceryOrder: Order = {
      id: "ord-groc-1",
      userId: "demo-user",
      domain: "grocery",
      status: "delivered",
      createdAt: "2026-12-03T10:10:00.000Z",
      familyApproval: "not_required",
      option: {
        id: "opt-3",
        domain: "grocery",
        provider: "Blinkit (demo)",
        title: "2 liter Milk, 1 Bread",
        price: 165,
        etaMin: 12,
        meta: {
          store: "Blinkit Store",
          items: [{ name: "Milk", quantity: 2, unit: "liter" }],
          itemBreakdown: [
            { name: "Milk", quantity: 2, unit: "liter", unitPrice: 60, lineTotal: 120 },
          ],
          deliveryFee: 15,
          deliveryAddress: "Indira Nagar, Lucknow",
        },
      },
    };

    expect(awaazDomainToService("ride")).toBe("rides");
    expect(awaazDomainToService("food")).toBe("food");
    expect(awaazDomainToService("grocery")).toBe("grocery");

    const rideSnap = buildPlacedSnapshot(rideOrder);
    expect(rideSnap.service).toBe("rides");
    expect(rideSnap.pickup).toBe("Charbagh");
    expect(rideSnap.drop).toBe("Gomti Nagar");
    expect(rideSnap.price).toBe(96);

    const foodMapped = awaazOrderToSaathiGoOrder(foodOrder, "Preparing");
    expect(foodMapped.service).toBe("food");
    expect(foodMapped.state).toBe("active");
    expect(foodMapped.price).toBe(280);

    const grocMapped = awaazOrderToSaathiGoOrder(groceryOrder);
    expect(grocMapped.service).toBe("grocery");
    expect(grocMapped.state).toBe("past");
  });
});
