import { describe, expect, it } from "vitest";
import { MockFoodProvider } from "@/server/providers/mock-food-provider";
import { MockGeocoder } from "@/server/providers/mock-geocoder";
import { MockGroceryProvider } from "@/server/providers/mock-grocery-provider";
import { MockRideProvider } from "@/server/providers/mock-ride-provider";
import { ProviderRegistry } from "@/server/providers/provider-registry";

describe("providers and registry", () => {
  it("MockRideProvider searches 4 app options across bike, auto, car, and xl", async () => {
    const provider = new MockRideProvider();
    const bikeOptions = await provider.search({
      vehicle: "bike",
      pickup: "MMM Hospital, Mahanagar, Lucknow",
      drop: "Hazratganj, Lucknow",
    });
    expect(bikeOptions).toHaveLength(4);
    expect(bikeOptions[0]!.price).toBeLessThanOrEqual(bikeOptions[1]!.price);

    const xlOptions = await provider.search({
      vehicle: "xl",
      pickup: "Charbagh Railway Station, Lucknow",
      drop: "Gomti Nagar, Lucknow",
    });
    expect(xlOptions).toHaveLength(4);
    expect(xlOptions[0]!.price).toBeGreaterThan(bikeOptions[0]!.price);

    // Legacy "cab" slot from pre-migration sessions maps cleanly to "car"
    const legacyCabOptions = await provider.search({
      vehicle: "cab" as unknown as "car",
      pickup: "Charbagh Railway Station, Lucknow",
      drop: "Gomti Nagar, Lucknow",
    });
    expect(legacyCabOptions).toHaveLength(4);

    const order = await provider.confirm(bikeOptions[0]!.id, "test-user");
    expect(order.domain).toBe("ride");
    expect(order.status).toBe("confirmed");

    const events = await provider.track(order.id);
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect(events[0]?.status).toBe("confirmed");
  });

  it("MockFoodProvider and MockGroceryProvider return 4 sorted deterministic options", async () => {
    const food = new MockFoodProvider();
    const foodOptions = await food.search({
      items: [
        { name: "dal chawal", quantity: 2, unit: "plate" },
        { name: "roti", quantity: 4 },
      ],
    });
    expect(foodOptions).toHaveLength(4);
    expect(foodOptions[0]!.price).toBeLessThanOrEqual(foodOptions[1]!.price);

    const grocery = new MockGroceryProvider();
    const groceryOptions = await grocery.search({
      items: [
        { name: "doodh", quantity: 2, unit: "liter" },
        { name: "bread", quantity: 1 },
      ],
    });
    expect(groceryOptions).toHaveLength(4);
    expect(groceryOptions[0]!.price).toBeLessThanOrEqual(groceryOptions[1]!.price);
  });

  it("ProviderRegistry allows swapping any domain provider with one register call", () => {
    const registry = new ProviderRegistry();
    const customFood = new MockFoodProvider();
    registry.register(customFood);
    expect(registry.get("food")).toBe(customFood);
  });

  it("MockGeocoder resolves landmarks, current location, and ambiguous queries", () => {
    const geocoder = new MockGeocoder();
    expect(geocoder.resolve("MMM", null)).toEqual({
      kind: "ambiguous",
      candidates: ["MMM Hospital, Mahanagar, Lucknow", "MMM Marg, Hazratganj, Lucknow"],
    });
    expect(geocoder.resolve("Hazratganj", null).kind).toBe("resolved");
    expect(geocoder.resolve("gomti", null).kind).toBe("resolved");
    expect(geocoder.resolve("yahin", null).kind).toBe("unknown");
    expect(geocoder.resolve("yahin", { latitude: 26.85, longitude: 80.95 }).kind).toBe(
      "resolved",
    );
  });
});
