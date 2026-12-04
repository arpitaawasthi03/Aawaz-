import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type {
  FamilyContact,
  FamilyNotification,
  Order,
  ProviderOption,
  SaathiGoUserState,
  UserProfile,
} from "@/types/agent";
import {
  createAgentSession,
  createDefaultFamilyContact,
  createDefaultSaathiGoState,
  createDefaultUser,
  type AgentSession,
  type DemoDatabase,
} from "@/server/domain";
import type { AppLanguage } from "@/features/voice/types";

const emptyDatabase = (): DemoDatabase => ({
  version: 4,
  users: { "demo-user": createDefaultUser("demo-user") },
  familyContacts: { "demo-user": createDefaultFamilyContact("demo-user") },
  notifications: [],
  sessions: {},
  orders: {},
  saathiGoStates: { "demo-user": createDefaultSaathiGoState("demo-user") },
});

function getDataFilename(): string {
  return process.env.AWAAZ_DATA_FILE ?? join(process.cwd(), ".data", "awaaz-demo.json");
}

let writeQueue: Promise<void> = Promise.resolve();

function normalizeVehicle(value: unknown): "bike" | "auto" | "car" | "xl" | null {
  if (value === "cab" || value === "car") {
    return "car";
  }
  if (value === "bike" || value === "auto" || value === "xl") {
    return value;
  }
  return null;
}

function normalizeSession(raw: Partial<AgentSession> & { id: string }): AgentSession {
  const base = createAgentSession(
    raw.id,
    raw.language ?? "en",
    raw.updatedAt ?? new Date().toISOString(),
  );
  const rawSlots = raw.slots ?? base.slots;
  return {
    ...base,
    ...raw,
    activeDomain: raw.activeDomain ?? null,
    pendingFamilyApproval: raw.pendingFamilyApproval ?? null,
    slots: {
      vehicle: normalizeVehicle(rawSlots.vehicle),
      pickup: rawSlots.pickup ?? null,
      drop: rawSlots.drop ?? null,
    },
    foodSlots: raw.foodSlots ?? base.foodSlots,
    grocerySlots: raw.grocerySlots ?? base.grocerySlots,
    courierSlots: raw.courierSlots ?? base.courierSlots,
    options: Array.isArray(raw.options) ? raw.options : [],
    history: Array.isArray(raw.history) ? raw.history : [],
  };
}

function normalizeOrder(raw: Order): Order {
  const domain = raw.domain ?? raw.option?.domain ?? "ride";
  let option = raw.option ? ({ ...raw.option, domain } as ProviderOption) : raw.option;
  if (option && option.domain === "ride" && option.meta) {
    option = {
      ...option,
      meta: {
        ...option.meta,
        vehicle: normalizeVehicle(option.meta.vehicle) ?? "car",
      },
    };
  }
  return {
    ...raw,
    domain,
    option,
  };
}

async function readDatabase(): Promise<DemoDatabase> {
  const filename = getDataFilename();
  try {
    const contents = await readFile(filename, "utf8");
    const parsed: unknown = JSON.parse(contents);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "sessions" in parsed &&
      "orders" in parsed &&
      "version" in parsed
    ) {
      const candidate = parsed as Partial<DemoDatabase>;
      const sessions: Record<string, AgentSession> = {};
      for (const [id, session] of Object.entries(candidate.sessions ?? {})) {
        sessions[id] = normalizeSession({ ...session, id });
      }
      const orders: Record<string, Order> = {};
      for (const [id, order] of Object.entries(candidate.orders ?? {})) {
        orders[id] = normalizeOrder(order);
      }
      const users: Record<string, UserProfile> = {
        "demo-user": createDefaultUser("demo-user"),
        ...(candidate.users ?? {}),
      };
      const familyContacts: Record<string, FamilyContact> = {
        "demo-user": createDefaultFamilyContact("demo-user"),
        ...(candidate.familyContacts ?? {}),
      };
      const notifications = Array.isArray(candidate.notifications)
        ? candidate.notifications
        : [];
      const saathiGoStates: Record<string, SaathiGoUserState> = {
        "demo-user": createDefaultSaathiGoState("demo-user"),
        ...(candidate.saathiGoStates ?? {}),
      };
      return {
        version: 4,
        users,
        familyContacts,
        notifications,
        sessions,
        orders,
        saathiGoStates,
      };
    }
    return emptyDatabase();
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      return emptyDatabase();
    }
    throw error;
  }
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

async function writeDatabase(database: DemoDatabase): Promise<void> {
  const filename = getDataFilename();
  await mkdir(dirname(filename), { recursive: true });
  const temporaryFilename = filename + "." + randomUUID() + ".tmp";
  await writeFile(temporaryFilename, JSON.stringify(database, null, 2), "utf8");
  await rename(temporaryFilename, filename);
}

async function serialized<T>(work: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(work, work);
  writeQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

export class JsonRepository {
  async getOrCreateSession(
    sessionId: string,
    language: AppLanguage,
  ): Promise<AgentSession> {
    return serialized(async () => {
      const database = await readDatabase();
      const existing = database.sessions[sessionId];
      if (existing) {
        existing.language = language;
        existing.updatedAt = new Date().toISOString();
        await writeDatabase(database);
        return existing;
      }
      const created = createAgentSession(sessionId, language, new Date().toISOString());
      database.sessions[sessionId] = created;
      await writeDatabase(database);
      return created;
    });
  }

  async saveSession(session: AgentSession): Promise<void> {
    await serialized(async () => {
      const database = await readDatabase();
      database.sessions[session.id] = session;
      await writeDatabase(database);
    });
  }

  async getOrder(orderId: string): Promise<Order | null> {
    await writeQueue;
    const database = await readDatabase();
    return database.orders[orderId] ?? null;
  }

  async listOrders(userId = "demo-user"): Promise<Order[]> {
    await writeQueue;
    const database = await readDatabase();
    return Object.values(database.orders)
      .filter((order) => order.userId === userId)
      .sort(
        (left, right) =>
          new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
      );
  }

  async findOptionById(optionId: string): Promise<ProviderOption | null> {
    await writeQueue;
    const database = await readDatabase();
    for (const session of Object.values(database.sessions)) {
      const found = session.options.find((option) => option.id === optionId);
      if (found) {
        return found;
      }
    }
    return null;
  }

  async getSession(sessionId: string): Promise<AgentSession | null> {
    await writeQueue;
    const database = await readDatabase();
    return database.sessions[sessionId] ?? null;
  }

  async createOrder(order: Order, session: AgentSession): Promise<void> {
    await serialized(async () => {
      const database = await readDatabase();
      database.orders[order.id] = order;
      session.lastOrderId = order.id;
      database.sessions[session.id] = session;
      await writeDatabase(database);
    });
  }

  async saveOrder(order: Order): Promise<void> {
    await serialized(async () => {
      const database = await readDatabase();
      database.orders[order.id] = order;
      await writeDatabase(database);
    });
  }

  async cancelOrder(orderId: string, reason?: string): Promise<Order | null> {
    return serialized(async () => {
      const database = await readDatabase();
      const existing = database.orders[orderId];
      if (!existing) {
        return null;
      }
      const updated: Order = {
        ...existing,
        status: "cancelled",
        cancelledAt: new Date().toISOString(),
        cancelReason: reason?.trim() || "Cancelled by user",
      };
      database.orders[orderId] = updated;
      await writeDatabase(database);
      return updated;
    });
  }

  async deleteOrder(orderId: string): Promise<Order | null> {
    return serialized(async () => {
      const database = await readDatabase();
      const existing = database.orders[orderId];
      if (!existing) {
        return null;
      }
      delete database.orders[orderId];
      for (const session of Object.values(database.sessions)) {
        if (session.lastOrderId === orderId) {
          session.lastOrderId = null;
        }
      }
      await writeDatabase(database);
      return existing;
    });
  }

  async deleteLatestOrder(userId = "demo-user"): Promise<Order | null> {
    return serialized(async () => {
      const database = await readDatabase();
      const userOrders = Object.values(database.orders)
        .filter((order) => order.userId === userId)
        .sort(
          (left, right) =>
            new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
        );
      const latest = userOrders[0];
      if (!latest) {
        return null;
      }
      delete database.orders[latest.id];
      for (const session of Object.values(database.sessions)) {
        if (session.lastOrderId === latest.id) {
          session.lastOrderId = userOrders[1]?.id ?? null;
        }
      }
      await writeDatabase(database);
      return latest;
    });
  }

  async listUsers(): Promise<UserProfile[]> {
    await writeQueue;
    const database = await readDatabase();
    return Object.values(database.users);
  }

  async getSaathiGoState(userId = "demo-user"): Promise<SaathiGoUserState> {
    await writeQueue;
    const database = await readDatabase();
    return database.saathiGoStates?.[userId] ?? createDefaultSaathiGoState(userId);
  }

  async saveSaathiGoState(
    userId: string,
    patch: Partial<
      Pick<SaathiGoUserState, "profile" | "places" | "methods" | "favorites">
    >,
  ): Promise<SaathiGoUserState> {
    return serialized(async () => {
      const database = await readDatabase();
      const current =
        database.saathiGoStates?.[userId] ?? createDefaultSaathiGoState(userId);
      const updated: SaathiGoUserState = {
        userId,
        profile: patch.profile
          ? { ...current.profile, ...patch.profile }
          : current.profile,
        places: Array.isArray(patch.places) ? patch.places : current.places,
        methods: Array.isArray(patch.methods) ? patch.methods : current.methods,
        favorites: Array.isArray(patch.favorites) ? patch.favorites : current.favorites,
        updatedAt: new Date().toISOString(),
      };
      database.saathiGoStates = {
        ...(database.saathiGoStates ?? {}),
        [userId]: updated,
      };
      // Sync primary user name/default address back to Awaaz profile cleanly.
      const existingUser = database.users[userId] ?? createDefaultUser(userId);
      const defaultPlace = updated.places.find((p) => p.isDefault);
      database.users[userId] = {
        ...existingUser,
        name: updated.profile.name.trim() || existingUser.name,
        email: updated.profile.email.trim() || existingUser.email,
        defaultAddress: defaultPlace?.address || existingUser.defaultAddress,
      };
      await writeDatabase(database);
      return updated;
    });
  }

  async getFamilyContact(userId = "demo-user"): Promise<FamilyContact> {
    await writeQueue;
    const database = await readDatabase();
    return database.familyContacts[userId] ?? createDefaultFamilyContact(userId);
  }

  async updateFamilyContact(
    userId: string,
    patch: Partial<
      Pick<FamilyContact, "name" | "relation" | "phone" | "spendingLimitInr">
    >,
  ): Promise<FamilyContact> {
    return serialized(async () => {
      const database = await readDatabase();
      const current =
        database.familyContacts[userId] ?? createDefaultFamilyContact(userId);
      const updated: FamilyContact = {
        ...current,
        name: patch.name?.trim() || current.name,
        relation: patch.relation?.trim() || current.relation,
        phone: patch.phone?.trim() || current.phone,
        spendingLimitInr:
          typeof patch.spendingLimitInr === "number" &&
          Number.isFinite(patch.spendingLimitInr) &&
          patch.spendingLimitInr >= 0
            ? Math.round(patch.spendingLimitInr)
            : current.spendingLimitInr,
      };
      database.familyContacts[userId] = updated;
      await writeDatabase(database);
      return updated;
    });
  }

  async addNotification(
    input: Omit<FamilyNotification, "id" | "createdAt">,
  ): Promise<FamilyNotification> {
    return serialized(async () => {
      const database = await readDatabase();
      const entry: FamilyNotification = {
        ...input,
        id: "notif-" + randomUUID(),
        createdAt: new Date().toISOString(),
      };
      database.notifications = [entry, ...database.notifications].slice(0, 50);
      await writeDatabase(database);
      return entry;
    });
  }

  async listNotifications(userId = "demo-user"): Promise<FamilyNotification[]> {
    await writeQueue;
    const database = await readDatabase();
    return database.notifications.filter((entry) => entry.userId === userId);
  }

  async getUser(userId: string): Promise<UserProfile | null> {
    await writeQueue;
    const database = await readDatabase();
    return database.users[userId] ?? null;
  }

  async upsertUser(input: {
    id: string;
    name: string;
    email?: string;
    avatarUrl?: string;
    authProvider?: "google" | "demo";
    preferredLanguage?: AppLanguage;
  }): Promise<UserProfile> {
    return serialized(async () => {
      const database = await readDatabase();
      const existing = database.users[input.id];
      const updated: UserProfile = {
        id: input.id,
        name: input.name.trim() || existing?.name || "Awaaz User",
        email: input.email ?? existing?.email,
        avatarUrl: input.avatarUrl ?? existing?.avatarUrl,
        authProvider: input.authProvider ?? existing?.authProvider,
        preferredLanguage:
          input.preferredLanguage ?? existing?.preferredLanguage ?? "hinglish",
        defaultAddress: existing?.defaultAddress ?? "Home, Indira Nagar, Lucknow",
      };
      database.users[input.id] = updated;
      if (!database.familyContacts[input.id]) {
        database.familyContacts[input.id] = createDefaultFamilyContact(input.id);
      }
      await writeDatabase(database);
      return updated;
    });
  }
}

declare global {
  var awaazJsonRepository: JsonRepository | undefined;
}

export const repository =
  globalThis.awaazJsonRepository ??
  (globalThis.awaazJsonRepository = new JsonRepository());
