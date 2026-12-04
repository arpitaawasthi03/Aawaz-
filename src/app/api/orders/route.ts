import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { Order, RideVehicle } from "@/types/agent";
import { repository } from "@/server/storage/json-repository";

export const runtime = "nodejs";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asRideVehicle(value: unknown): RideVehicle {
  if (value === "bike" || value === "auto" || value === "car" || value === "xl") {
    return value;
  }
  return "auto";
}

export async function GET(request: Request) {
  const userId = new URL(request.url).searchParams.get("userId")?.trim() || "demo-user";
  const orders = await repository.listOrders(userId);
  return NextResponse.json({ orders });
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get("userId")?.trim() || "demo-user";
  const orderId = url.searchParams.get("id")?.trim();
  const scope = url.searchParams.get("scope")?.trim();

  if (orderId) {
    const deleted = await repository.deleteOrder(orderId);
    if (!deleted) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, order: deleted });
  }

  if (scope === "last") {
    const deleted = await repository.deleteLatestOrder(userId);
    if (!deleted) {
      return NextResponse.json({ error: "No order found to delete." }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, order: deleted });
  }

  return NextResponse.json({ error: "Specify id or scope=last." }, { status: 400 });
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    if (!isRecord(body)) {
      return NextResponse.json({ error: "Invalid order payload." }, { status: 400 });
    }
    const userId =
      typeof body.userId === "string" && body.userId.trim()
        ? body.userId.trim()
        : "demo-user";

    const domain =
      body.domain === "ride" ||
      body.domain === "food" ||
      body.domain === "grocery" ||
      body.domain === "courier"
        ? body.domain
        : null;
    if (!domain) {
      return NextResponse.json({ error: "Unsupported order domain." }, { status: 400 });
    }

    const price =
      typeof body.price === "number" && Number.isFinite(body.price) && body.price > 0
        ? Math.round(body.price)
        : 99;
    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 140)
        : "SaathiGo Order";
    const provider =
      typeof body.provider === "string" && body.provider.trim()
        ? body.provider.trim().slice(0, 80)
        : "SaathiGo";
    const etaMin =
      typeof body.etaMin === "number" && Number.isFinite(body.etaMin) && body.etaMin > 0
        ? Math.round(body.etaMin)
        : domain === "ride"
          ? 5
          : domain === "grocery"
            ? 15
            : domain === "courier"
              ? 20
              : 25;

    const id = `sg-${randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const deliveryAddress =
      typeof body.deliveryAddress === "string" && body.deliveryAddress.trim()
        ? body.deliveryAddress.trim().slice(0, 140)
        : "Hazratganj, Lucknow";

    let order: Order;
    if (domain === "ride") {
      const pickup =
        typeof body.pickup === "string" && body.pickup.trim()
          ? body.pickup.trim().slice(0, 100)
          : "Hazratganj, Lucknow";
      const drop =
        typeof body.drop === "string" && body.drop.trim()
          ? body.drop.trim().slice(0, 100)
          : "Gomti Nagar, Lucknow";
      const vehicle = asRideVehicle(body.vehicle);
      order = {
        id,
        userId,
        domain: "ride",
        status: "confirmed",
        createdAt: now,
        familyApproval: "not_required",
        option: {
          id: `opt-${id}`,
          domain: "ride",
          provider,
          title,
          price,
          etaMin,
          meta: {
            vehicle,
            pickup,
            drop,
            distanceKm: 6.2,
          },
        },
      };
    } else if (domain === "food") {
      const quantity =
        typeof body.quantity === "number" &&
        Number.isFinite(body.quantity) &&
        body.quantity > 0
          ? Math.round(body.quantity)
          : 1;
      order = {
        id,
        userId,
        domain: "food",
        status: "confirmed",
        createdAt: now,
        familyApproval: "not_required",
        option: {
          id: `opt-${id}`,
          domain: "food",
          provider,
          title,
          price,
          etaMin,
          meta: {
            restaurant: provider,
            items: [{ name: title, quantity }],
            itemBreakdown: [
              {
                name: title,
                quantity,
                unitPrice: Math.round(price / quantity),
                lineTotal: price,
              },
            ],
            deliveryFee: 0,
            deliveryAddress,
          },
        },
      };
    } else if (domain === "courier") {
      const pickup =
        typeof body.pickup === "string" && body.pickup.trim()
          ? body.pickup.trim().slice(0, 100)
          : "Hazratganj, Lucknow";
      const drop =
        typeof body.drop === "string" && body.drop.trim()
          ? body.drop.trim().slice(0, 100)
          : "Gomti Nagar, Lucknow";
      const packageType =
        typeof body.packageType === "string" && body.packageType.trim()
          ? body.packageType.trim().slice(0, 60)
          : "Parcel package";
      order = {
        id,
        userId,
        domain: "courier",
        status: "confirmed",
        createdAt: now,
        familyApproval: "not_required",
        option: {
          id: `opt-${id}`,
          domain: "courier",
          provider,
          title,
          price,
          etaMin,
          meta: {
            packageType,
            pickup,
            drop,
            distanceKm: 6.2,
            weightLimitKg: 10,
          },
        },
      };
    } else {
      const quantity =
        typeof body.quantity === "number" &&
        Number.isFinite(body.quantity) &&
        body.quantity > 0
          ? Math.round(body.quantity)
          : 1;
      order = {
        id,
        userId,
        domain: "grocery",
        status: "confirmed",
        createdAt: now,
        familyApproval: "not_required",
        option: {
          id: `opt-${id}`,
          domain: "grocery",
          provider,
          title,
          price,
          etaMin,
          meta: {
            store: provider,
            items: [{ name: title, quantity }],
            itemBreakdown: [
              {
                name: title,
                quantity,
                unitPrice: Math.round(price / quantity),
                lineTotal: price,
              },
            ],
            deliveryFee: 0,
            deliveryAddress,
          },
        },
      };
    }

    await repository.saveOrder(order);
    return NextResponse.json({ order }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not save order." }, { status: 500 });
  }
}
