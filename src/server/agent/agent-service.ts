import type {
  AgentRequest,
  AgentResponse,
  Coordinates,
  CourierSlots,
  Domain,
  FamilyContact,
  Order,
  OrderItem,
  ProviderOption,
  RideSlots,
  RideVehicle,
  StatusEvent,
} from "@/types/agent";
import type { AppLanguage } from "@/features/voice/types";
import {
  applyQuantitiesToItems,
  cleanLocationAnswer,
  detectDomain,
  explicitConfirmation,
  fillCourierSlots,
  fillRideSlots,
  isCallFamilyIntent,
  isCancelIntent,
  isDeleteLastOrderIntent,
  isRepeatOrderIntent,
  parseOptionSelection,
  parseOrderItems,
  parsePackageType,
  parseVehicle,
} from "@/server/agent/slot-filling";
import {
  bookedMessageForOption,
  callFamilyMessage,
  cantBookMessage,
  confirmationPromptForOption,
  familyApprovalNeededMessage,
  homePrompt,
  networkFallbackMessage,
  noBookingMessage,
  noPreviousOrderMessage,
  optionsIntro,
  questionForCandidate,
  questionForCurrentLocation,
  questionForItemQuantities,
  questionForSlot,
  questionForUnknownLocation,
  selectionQuestion,
} from "@/server/agent/questions";
import { runClaudeToolTurn, type ToolExecutionOutcome } from "@/server/agent/anthropic";
import { runGeminiToolTurn } from "@/server/agent/gemini";
import { isConversationalPrompt, replyConversationally } from "@/server/agent/companion";
import type {
  AgentSession,
  RequiredCourierSlot,
  RequiredRideSlot,
} from "@/server/domain";
import { repository } from "@/server/storage/json-repository";
import {
  coordinatesForKnownPlace,
  isCurrentLocationPhrase,
  MockGeocoder,
  resolveCoordinatesForPlace,
} from "@/server/providers/mock-geocoder";
import { providerRegistry } from "@/server/providers/provider-registry";

const geocoder = new MockGeocoder();

type ToolResult = { kind: "response"; value: AgentResponse } | { kind: "continue" };

function makeResponse(
  session: AgentSession,
  assistantText: string,
  extra: Pick<
    AgentResponse,
    | "selectedOption"
    | "order"
    | "events"
    | "canShareLocation"
    | "notification"
    | "spendingLimitInr"
    | "familyContact"
    | "navigationTarget"
  > = {},
): AgentResponse {
  return {
    sessionId: session.id,
    domain: session.activeDomain,
    phase: session.phase,
    assistantText,
    slots: session.slots,
    foodSlots: session.foodSlots,
    grocerySlots: session.grocerySlots,
    courierSlots: session.courierSlots ?? { pickup: null, drop: null, packageType: null },
    options: session.options,
    messages: session.history ?? [],
    ...extra,
  };
}

function getSlotCoordinates(
  slot: "pickup" | "drop",
  session: AgentSession,
  targetDomain: "ride" | "courier" = "ride",
): Coordinates | null {
  const value =
    targetDomain === "courier"
      ? (session.courierSlots?.[slot] ?? null)
      : session.slots[slot];
  if (value === "Your current location") {
    return session.currentLocation;
  }
  return value ? coordinatesForKnownPlace(value) : null;
}

function nextMissingCourierSlot(slots: CourierSlots): RequiredCourierSlot | null {
  if (!slots.packageType) {
    return "courier_package";
  }
  if (!slots.pickup) {
    return "courier_pickup";
  }
  if (!slots.drop) {
    return "courier_drop";
  }
  return null;
}

function nextMissingRideSlot(slots: RideSlots): RequiredRideSlot | null {
  if (!slots.vehicle) {
    return "vehicle";
  }
  if (!slots.pickup) {
    return "pickup";
  }
  if (!slots.drop) {
    return "drop";
  }
  return null;
}

function isCurrentQuery(query: string): boolean {
  return isCurrentLocationPhrase(query);
}

function canFastTrackAwaitedSlot(session: AgentSession, text: string): boolean {
  const slot = session.awaitingSlot;
  if (!slot) {
    return false;
  }
  if (/[?]|kaise|kyu|kya|how|what|why|when|samajh|baat|batao|change/iu.test(text)) {
    return false;
  }
  if (slot === "vehicle") {
    return parseVehicle(text) !== null;
  }
  if (slot === "courier_package") {
    return parsePackageType(text) !== null;
  }
  if (
    slot === "pickup" ||
    slot === "drop" ||
    slot === "courier_pickup" ||
    slot === "courier_drop"
  ) {
    const cleaned = cleanLocationAnswer(text);
    if (!cleaned) {
      return false;
    }
    if (isCurrentLocationPhrase(cleaned)) {
      return true;
    }
    return geocoder.resolve(cleaned, session.currentLocation).kind === "resolved";
  }
  if (slot === "food_quantities" || slot === "grocery_quantities") {
    return /\d+|\b(?:ek|do|teen|char|paanch|one|two|three|four|five)\b/iu.test(text);
  }
  return false;
}

function applyLocationResolution(
  session: AgentSession,
  targetDomain: "ride" | "courier" = "ride",
): { question: string; canShareLocation?: boolean } | null {
  const container =
    targetDomain === "courier"
      ? (session.courierSlots ??= { pickup: null, drop: null, packageType: null })
      : session.slots;

  for (const slot of ["pickup", "drop"] as const) {
    const query = container[slot];
    if (!query) {
      continue;
    }
    const result = geocoder.resolve(query, session.currentLocation);
    if (result.kind === "resolved") {
      container[slot] = result.canonical;
      continue;
    }
    if (result.kind === "ambiguous") {
      session.pendingLocationChoice = { slot, candidates: result.candidates };
      session.awaitingSlot = null;
      session.phase = "collecting";
      return {
        question: questionForCandidate(result.candidates[0] ?? query, session.language),
      };
    }
    session.awaitingSlot =
      targetDomain === "courier"
        ? slot === "pickup"
          ? "courier_pickup"
          : "courier_drop"
        : slot;
    container[slot] = null;
    session.phase = "collecting";
    if (isCurrentQuery(query)) {
      return {
        question: questionForCurrentLocation(session.language),
        canShareLocation: true,
      };
    }
    return { question: questionForUnknownLocation(slot, session.language) };
  }
  return null;
}

function resetSessionForNewOrder(session: AgentSession): void {
  session.activeDomain = null;
  session.phase = "home";
  session.slots = { vehicle: null, pickup: null, drop: null };
  session.foodSlots = { items: [], deliveryAddress: session.foodSlots.deliveryAddress };
  session.grocerySlots = {
    items: [],
    deliveryAddress: session.grocerySlots.deliveryAddress,
  };
  session.courierSlots = { pickup: null, drop: null, packageType: null };
  session.awaitingSlot = null;
  session.pendingLocationChoice = null;
  session.pendingConfirmation = null;
  session.pendingFamilyApproval = null;
  session.options = [];
}

function buildOrderNotificationMessage(
  option: ProviderOption,
  familyApproved: boolean,
): string {
  const base =
    option.domain === "ride"
      ? `Ride booked (${option.provider}): ${option.meta.pickup} to ${option.meta.drop} for ₹${option.price}.`
      : option.domain === "courier"
        ? `Courier booked (${option.provider}): ${option.meta.packageType} from ${option.meta.pickup} to ${option.meta.drop} for ₹${option.price}.`
        : `${option.domain === "food" ? "Food" : "Grocery"} order placed (${option.provider}): ${option.title} for ₹${option.price}.`;
  return familyApproved ? `${base} Family approved.` : base;
}

async function finalizeOrderPlacement(
  session: AgentSession,
  option: ProviderOption,
  familyContact: FamilyContact,
  familyApproved: boolean,
): Promise<AgentResponse> {
  const provider = providerRegistry.get(option.domain);
  const order = await provider.confirm(option.id, session.userId);
  order.familyApproval = familyApproved ? "mock_approved" : "not_required";
  order.familyNotified = true;

  session.activeDomain = option.domain;
  session.phase = "status";
  session.pendingConfirmation = null;
  session.pendingFamilyApproval = null;
  session.awaitingSlot = null;
  session.updatedAt = new Date().toISOString();
  await repository.createOrder(order, session);

  const notification = await repository.addNotification({
    userId: session.userId,
    contactName: familyContact.name,
    contactPhone: familyContact.phone,
    type: "order_booked",
    orderId: order.id,
    message: buildOrderNotificationMessage(option, familyApproved),
  });

  const events = localizeStatusEvents(
    await provider.track(order.id),
    option.domain,
    session.language,
  );

  return makeResponse(
    session,
    bookedMessageForOption(option, familyApproved, familyContact.name, session.language),
    {
      order,
      events,
      notification,
      familyContact,
      spendingLimitInr: familyContact.spendingLimitInr,
    },
  );
}

async function placeOrderTool(
  session: AgentSession,
  optionId: string,
  currentUserTurn: number,
  explicitActionYes: boolean,
): Promise<AgentResponse> {
  const pending = session.pendingConfirmation;
  const explicitYes =
    explicitActionYes || explicitConfirmation(session.lastUserText ?? "") === "yes";

  if (
    !pending ||
    pending.optionId !== optionId ||
    pending.assistantTurnIndex !== currentUserTurn - 1 ||
    !explicitYes
  ) {
    session.pendingConfirmation = null;
    session.phase = session.options.length > 0 ? "options" : "home";
    return makeResponse(session, cantBookMessage(session.language));
  }

  const option = session.options.find((candidate) => candidate.id === optionId);
  if (!option) {
    session.pendingConfirmation = null;
    session.phase = "options";
    return makeResponse(session, cantBookMessage(session.language));
  }

  const familyContact = await repository.getFamilyContact(session.userId);
  return finalizeOrderPlacement(session, option, familyContact, false);
}

async function processPendingFamilyApproval(
  session: AgentSession,
  request: AgentRequest,
): Promise<ToolResult> {
  const pendingApproval = session.pendingFamilyApproval;
  if (!pendingApproval) {
    return { kind: "continue" };
  }

  const option = session.options.find(
    (candidate) => candidate.id === pendingApproval.optionId,
  );
  const isApproveAction =
    request.action?.type === "family_approve" ||
    /\b(?:family\s+approve(?:d)?|approve\s+order)\b/iu.test(request.text);
  const isRejectAction =
    request.action?.type === "family_reject" ||
    explicitConfirmation(request.text) === "no";

  if (isApproveAction && option) {
    const familyContact = await repository.getFamilyContact(session.userId);
    return {
      kind: "response",
      value: await finalizeOrderPlacement(session, option, familyContact, true),
    };
  }

  if (isRejectAction || !option) {
    session.pendingFamilyApproval = null;
    session.phase = session.options.length > 0 ? "options" : "home";
    session.updatedAt = new Date().toISOString();
    return {
      kind: "response",
      value: makeResponse(session, noBookingMessage(session.language)),
    };
  }

  const familyContact = await repository.getFamilyContact(session.userId);
  return {
    kind: "response",
    value: makeResponse(
      session,
      familyApprovalNeededMessage(option, familyContact, session.language),
      {
        selectedOption: option,
        familyContact,
        spendingLimitInr: familyContact.spendingLimitInr,
      },
    ),
  };
}

async function trySaathiGoVoiceCommand(
  session: AgentSession,
  rawText: string,
): Promise<AgentResponse | null> {
  const normalized = rawText.trim().toLocaleLowerCase("en-IN");
  const lang = session.language;

  if (
    /\b(saved address|saved addresses|saved place|saved places|mera address|addresses dikhao|pata dikhao)\b|पते दिखाओ|सहेजे गए पते/iu.test(
      normalized,
    )
  ) {
    const reply =
      lang === "hi"
        ? "साथीगो में आपके सहेजे गए पते खोल रहा हूँ।"
        : lang === "hinglish"
          ? "SaathiGo mein aapke saved addresses khol raha hoon."
          : "Opening your saved addresses in SaathiGo.";
    session.phase = "collecting";
    return makeResponse(session, reply, {
      navigationTarget: {
        tab: "saathigo",
        saathiGoScreen: "account",
        overlayId: "K3",
      },
    });
  }

  if (
    /\b(last order cancel|cancel last order|cancel my order|cancel order|order cancel karo|pichla order cancel)\b|ऑर्डर रद्द करो/iu.test(
      normalized,
    )
  ) {
    const orders = await repository.listOrders(session.userId);
    const active = orders.find(
      (o) =>
        o.status !== "cancelled" && o.status !== "completed" && o.status !== "delivered",
    );
    const target = active ?? orders[0];
    if (!target) {
      const reply =
        lang === "hi"
          ? "रद्द करने के लिए अभी कोई सक्रिय ऑर्डर नहीं मिला।"
          : lang === "hinglish"
            ? "Cancel karne ke liye abhi koi active order nahi mila."
            : "There is no active order to cancel right now.";
      return makeResponse(session, reply);
    }
    if (target.status === "cancelled") {
      const reply =
        lang === "hi"
          ? "यह ऑर्डर पहले ही रद्द हो चुका है।"
          : lang === "hinglish"
            ? "Yeh order pehle hi cancel ho chuka hai."
            : "That order is already cancelled.";
      return makeResponse(session, reply);
    }
    const cancelled = await repository.cancelOrder(
      target.id,
      "Cancelled via Awaaz voice",
    );
    const statusSnapshot = cancelled ? await getOrderStatus(cancelled.id, lang) : null;
    const reply =
      lang === "hi"
        ? `आपका ऑर्डर ${target.option.title} रद्द कर दिया गया है और साथीगो ऑर्डर्स खोल रहा हूँ।`
        : lang === "hinglish"
          ? `Aapka order "${target.option.title}" cancel kar diya gaya hai. SaathiGo orders mein update dikha raha hoon.`
          : `Cancelled "${target.option.title}" and opening your SaathiGo orders.`;
    return makeResponse(session, reply, {
      order: statusSnapshot?.order ?? cancelled ?? undefined,
      events: statusSnapshot?.events,
      navigationTarget: {
        tab: "saathigo",
        saathiGoScreen: "orders",
        orderId: target.id,
      },
    });
  }

  if (
    /\b(saathigo orders|open orders|mere orders dikhao|order history dikhao|saathigo track)\b|ऑर्डर दिखाओ/iu.test(
      normalized,
    )
  ) {
    const reply =
      lang === "hi"
        ? "साथीगो में आपके ऑर्डर्स खोल रहा हूँ।"
        : lang === "hinglish"
          ? "SaathiGo mein aapke orders aur live tracking khol raha hoon."
          : "Opening your orders in SaathiGo.";
    return makeResponse(session, reply, {
      navigationTarget: { tab: "saathigo", saathiGoScreen: "orders" },
    });
  }

  if (
    /\b(open saathigo|saathigo kholo|show saathigo|saathigo app|saathigo web)\b|साथीगो खोलो/iu.test(
      normalized,
    )
  ) {
    const reply =
      lang === "hi"
        ? "साथीगो वेब पोर्टल खोल रहा हूँ।"
        : lang === "hinglish"
          ? "SaathiGo web app khol raha hoon."
          : "Opening SaathiGo.";
    return makeResponse(session, reply, {
      navigationTarget: { tab: "saathigo", saathiGoScreen: "home" },
    });
  }

  return null;
}

async function triggerEmergencyCall(session: AgentSession): Promise<AgentResponse> {
  const familyContact = await repository.getFamilyContact(session.userId);
  const location = session.currentLocation ?? {
    latitude: 26.873,
    longitude: 80.999,
  };
  const notification = await repository.addNotification({
    userId: session.userId,
    contactName: familyContact.name,
    contactPhone: familyContact.phone,
    type: "emergency_call",
    location,
    message: `Emergency call triggered by voice. Shared location (${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}) with ${familyContact.name} (${familyContact.phone}).`,
  });
  return makeResponse(
    session,
    callFamilyMessage(session.language, familyContact.name, familyContact.phone),
    { notification, familyContact },
  );
}

async function searchRideOptions(session: AgentSession): Promise<AgentResponse> {
  const pickupCoordinates = getSlotCoordinates("pickup", session);
  const dropCoordinates = getSlotCoordinates("drop", session);
  if (
    !session.slots.vehicle ||
    !session.slots.pickup ||
    !session.slots.drop ||
    !pickupCoordinates ||
    !dropCoordinates
  ) {
    session.phase = "collecting";
    const missing = nextMissingRideSlot(session.slots) ?? "pickup";
    session.awaitingSlot = missing;
    return makeResponse(session, questionForSlot(missing, session.language));
  }

  const provider = providerRegistry.get("ride");
  const options = await provider.search({
    ...session.slots,
    pickupCoordinates,
    dropCoordinates,
  } as RideSlots);
  if (options.length === 0) {
    session.phase = "collecting";
    session.awaitingSlot = "pickup";
    return makeResponse(session, questionForUnknownLocation("pickup", session.language));
  }

  session.activeDomain = "ride";
  session.options = options;
  session.phase = "options";
  session.awaitingSlot = null;
  session.pendingLocationChoice = null;
  return makeResponse(session, optionsIntro("ride", session.language));
}

async function searchFoodOptions(session: AgentSession): Promise<AgentResponse> {
  if (session.foodSlots.items.length === 0) {
    session.activeDomain = "food";
    session.phase = "collecting";
    session.awaitingSlot = "food_items";
    return makeResponse(session, questionForSlot("food_items", session.language));
  }
  const missingQty = session.foodSlots.items.filter(
    (item) => item.hasExplicitQuantity === false,
  );
  if (missingQty.length > 0) {
    session.activeDomain = "food";
    session.phase = "collecting";
    session.awaitingSlot = "food_quantities";
    return makeResponse(session, questionForItemQuantities(missingQty, session.language));
  }
  const options = await providerRegistry.get("food").search(session.foodSlots);
  session.activeDomain = "food";
  session.options = options;
  session.phase = "options";
  session.awaitingSlot = null;
  session.pendingLocationChoice = null;
  return makeResponse(session, optionsIntro("food", session.language));
}

async function searchGroceryOptions(session: AgentSession): Promise<AgentResponse> {
  if (session.grocerySlots.items.length === 0) {
    session.activeDomain = "grocery";
    session.phase = "collecting";
    session.awaitingSlot = "grocery_items";
    return makeResponse(session, questionForSlot("grocery_items", session.language));
  }
  const missingQty = session.grocerySlots.items.filter(
    (item) => item.hasExplicitQuantity === false,
  );
  if (missingQty.length > 0) {
    session.activeDomain = "grocery";
    session.phase = "collecting";
    session.awaitingSlot = "grocery_quantities";
    return makeResponse(session, questionForItemQuantities(missingQty, session.language));
  }
  const options = await providerRegistry.get("grocery").search(session.grocerySlots);
  session.activeDomain = "grocery";
  session.options = options;
  session.phase = "options";
  session.awaitingSlot = null;
  session.pendingLocationChoice = null;
  return makeResponse(session, optionsIntro("grocery", session.language));
}

async function searchCourierOptions(session: AgentSession): Promise<AgentResponse> {
  const slots = (session.courierSlots ??= {
    pickup: null,
    drop: null,
    packageType: null,
  });
  const pickupCoordinates = getSlotCoordinates("pickup", session, "courier");
  const dropCoordinates = getSlotCoordinates("drop", session, "courier");
  if (
    !slots.packageType ||
    !slots.pickup ||
    !slots.drop ||
    !pickupCoordinates ||
    !dropCoordinates
  ) {
    session.phase = "collecting";
    const missing = nextMissingCourierSlot(slots) ?? "courier_pickup";
    session.awaitingSlot = missing;
    return makeResponse(session, questionForSlot(missing, session.language));
  }

  const options = await providerRegistry.get("courier").search({
    ...slots,
    pickupCoordinates,
    dropCoordinates,
  });
  session.activeDomain = "courier";
  session.options = options;
  session.phase = "options";
  session.awaitingSlot = null;
  session.pendingLocationChoice = null;
  return makeResponse(session, optionsIntro("courier", session.language));
}

async function repeatLastOrder(
  session: AgentSession,
  requestedDomain?: Domain,
  explicitOrderId?: string,
): Promise<AgentResponse> {
  let targetOrder: Order | null = null;
  if (explicitOrderId) {
    targetOrder = await repository.getOrder(explicitOrderId);
  } else if (session.lastOrderId && !requestedDomain) {
    targetOrder = await repository.getOrder(session.lastOrderId);
  }

  if (!targetOrder) {
    const history = await repository.listOrders(session.userId);
    targetOrder = requestedDomain
      ? (history.find((order) => order.domain === requestedDomain) ?? null)
      : (history[0] ?? null);
  }

  if (!targetOrder || (requestedDomain && targetOrder.domain !== requestedDomain)) {
    return makeResponse(session, noPreviousOrderMessage(session.language));
  }

  let options: ProviderOption[] = [];
  if (targetOrder.option.domain === "ride") {
    session.activeDomain = "ride";
    session.slots = {
      vehicle: targetOrder.option.meta.vehicle,
      pickup: targetOrder.option.meta.pickup,
      drop: targetOrder.option.meta.drop,
    };
    const pickupCoordinates = getSlotCoordinates("pickup", session);
    const dropCoordinates = getSlotCoordinates("drop", session);
    if (pickupCoordinates && dropCoordinates) {
      options = await providerRegistry.get("ride").search({
        ...session.slots,
        pickupCoordinates,
        dropCoordinates,
      } as RideSlots);
    }
  } else if (targetOrder.option.domain === "food") {
    session.activeDomain = "food";
    session.foodSlots = {
      items: targetOrder.option.meta.items.map((item) => ({ ...item })),
      deliveryAddress: targetOrder.option.meta.deliveryAddress,
    };
    options = await providerRegistry.get("food").search(session.foodSlots);
  } else if (targetOrder.option.domain === "courier") {
    session.activeDomain = "courier";
    session.courierSlots = {
      packageType: targetOrder.option.meta.packageType,
      pickup: targetOrder.option.meta.pickup,
      drop: targetOrder.option.meta.drop,
    };
    const pickupCoordinates = getSlotCoordinates("pickup", session, "courier");
    const dropCoordinates = getSlotCoordinates("drop", session, "courier");
    if (pickupCoordinates && dropCoordinates) {
      options = await providerRegistry.get("courier").search({
        ...session.courierSlots,
        pickupCoordinates,
        dropCoordinates,
      });
    }
  } else {
    session.activeDomain = "grocery";
    session.grocerySlots = {
      items: targetOrder.option.meta.items.map((item) => ({ ...item })),
      deliveryAddress: targetOrder.option.meta.deliveryAddress,
    };
    options = await providerRegistry.get("grocery").search(session.grocerySlots);
  }

  const matched =
    options.find((opt) => opt.provider === targetOrder.option.provider) ?? options[0];
  if (!matched) {
    return makeResponse(session, noPreviousOrderMessage(session.language));
  }

  session.options = options;
  session.phase = "confirm";
  session.pendingFamilyApproval = null;
  session.pendingConfirmation = {
    optionId: matched.id,
    assistantTurnIndex: session.turnIndex,
  };
  return makeResponse(session, confirmationPromptForOption(matched, session.language), {
    selectedOption: matched,
  });
}

async function processPendingLocation(
  session: AgentSession,
  text: string,
): Promise<ToolResult> {
  const pending = session.pendingLocationChoice;
  if (!pending) {
    return { kind: "continue" };
  }
  const answer = explicitConfirmation(text);
  const activeRouteDomain = session.activeDomain === "courier" ? "courier" : "ride";
  const updateRouteSlot = (value: string) => {
    if (activeRouteDomain === "courier") {
      session.courierSlots ??= { pickup: null, drop: null, packageType: null };
      session.courierSlots[pending.slot] = value;
    } else {
      session.slots[pending.slot] = value;
    }
  };
  if (answer === "yes") {
    const candidate = pending.candidates[0];
    if (candidate) {
      updateRouteSlot(candidate);
      session.pendingLocationChoice = null;
      return { kind: "continue" };
    }
  }
  if (answer === "no") {
    session.pendingLocationChoice = null;
    session.awaitingSlot =
      activeRouteDomain === "courier"
        ? pending.slot === "pickup"
          ? "courier_pickup"
          : "courier_drop"
        : pending.slot;
    session.phase = "collecting";
    return {
      kind: "response",
      value: makeResponse(
        session,
        questionForUnknownLocation(pending.slot, session.language),
      ),
    };
  }

  const cleanAnswer = text.trim();
  if (cleanAnswer) {
    updateRouteSlot(cleanAnswer);
    session.pendingLocationChoice = null;
    return { kind: "continue" };
  }

  return {
    kind: "response",
    value: makeResponse(
      session,
      questionForCandidate(pending.candidates[0] ?? "", session.language),
    ),
  };
}

async function processConfirmation(
  session: AgentSession,
  currentUserTurn: number,
  request: AgentRequest,
): Promise<ToolResult> {
  if (!session.pendingConfirmation) {
    return { kind: "continue" };
  }

  const explicitActionYes = request.action?.type === "confirm_yes";
  const confirmation = explicitActionYes
    ? "yes"
    : request.action?.type === "confirm_no"
      ? "no"
      : explicitConfirmation(request.text);

  if (confirmation === "yes") {
    session.lastUserText = request.text;
    const optionId = session.pendingConfirmation.optionId;
    return {
      kind: "response",
      value: await placeOrderTool(session, optionId, currentUserTurn, explicitActionYes),
    };
  }
  if (confirmation === "no") {
    session.pendingConfirmation = null;
    session.phase = session.options.length > 0 ? "options" : "home";
    session.updatedAt = new Date().toISOString();
    return {
      kind: "response",
      value: makeResponse(session, noBookingMessage(session.language)),
    };
  }

  session.pendingConfirmation = null;
  return { kind: "continue" };
}

function normalizeClaudeItems(raw: unknown): OrderItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: OrderItem[] = [];
  for (const entry of raw) {
    if (
      typeof entry === "object" &&
      entry !== null &&
      "name" in entry &&
      typeof entry.name === "string" &&
      entry.name.trim().length > 0
    ) {
      const rawQty =
        "quantity" in entry && typeof entry.quantity === "number"
          ? Math.max(1, Math.round(entry.quantity))
          : 1;
      const unit =
        "unit" in entry && typeof entry.unit === "string" && entry.unit.trim()
          ? entry.unit.trim()
          : undefined;
      items.push(
        unit
          ? { name: entry.name.trim(), quantity: rawQty, unit }
          : { name: entry.name.trim(), quantity: rawQty },
      );
    }
  }
  return items;
}

function toRideVehicle(value: unknown): RideVehicle | null {
  if (value === "cab") {
    return "car";
  }
  if (value === "bike" || value === "auto" || value === "car" || value === "xl") {
    return value;
  }
  return null;
}

async function tryLlmOrchestration(
  session: AgentSession,
  request: AgentRequest,
): Promise<AgentResponse | null> {
  let finalResponse: AgentResponse | null = null;

  const executeTool = async (
    name: string,
    input: unknown,
  ): Promise<ToolExecutionOutcome> => {
    const payload =
      typeof input === "object" && input !== null
        ? (input as Record<string, unknown>)
        : {};

    if (name === "ask_user") {
      const question =
        typeof payload.question === "string" && payload.question.trim()
          ? payload.question.trim()
          : homePrompt(session.language);
      session.phase = "collecting";
      finalResponse = makeResponse(session, question);
      return {
        toolResultJson: JSON.stringify({ status: "asked", question }),
        overrideReply: question,
        terminal: true,
      };
    }

    if (name === "call_family") {
      finalResponse = await triggerEmergencyCall(session);
      return {
        toolResultJson: JSON.stringify({ status: "called_family" }),
        overrideReply: finalResponse.assistantText,
        terminal: true,
      };
    }

    if (name === "repeat_last_order") {
      const domainArg =
        payload.domain === "ride" ||
        payload.domain === "food" ||
        payload.domain === "grocery" ||
        payload.domain === "courier"
          ? payload.domain
          : undefined;
      finalResponse = await repeatLastOrder(session, domainArg);
      return {
        toolResultJson: JSON.stringify({
          status: finalResponse.phase,
          selectedOption: finalResponse.selectedOption,
        }),
        overrideReply: finalResponse.assistantText,
        terminal: true,
      };
    }

    if (name === "place_order") {
      const optionId = typeof payload.optionId === "string" ? payload.optionId : "";
      finalResponse = await placeOrderTool(session, optionId, session.turnIndex, false);
      return {
        toolResultJson: JSON.stringify({
          status: finalResponse.phase,
          order: finalResponse.order,
        }),
        overrideReply: finalResponse.assistantText,
        terminal: true,
      };
    }

    if (name === "get_ride_options") {
      session.activeDomain = "ride";
      const parsedVehicle = toRideVehicle(payload.vehicle);
      if (parsedVehicle) {
        session.slots.vehicle = parsedVehicle;
      }
      if (typeof payload.pickup === "string" && payload.pickup.trim()) {
        session.slots.pickup = payload.pickup.trim();
      }
      if (typeof payload.drop === "string" && payload.drop.trim()) {
        session.slots.drop = payload.drop.trim();
      }
      const locationQuestion = applyLocationResolution(session);
      if (locationQuestion) {
        finalResponse = makeResponse(session, locationQuestion.question, {
          canShareLocation: locationQuestion.canShareLocation,
        });
        return {
          toolResultJson: JSON.stringify({
            status: "needs_location_clarification",
            question: locationQuestion.question,
          }),
          overrideReply: locationQuestion.question,
          terminal: true,
        };
      }
      finalResponse = await searchRideOptions(session);
      return {
        toolResultJson: JSON.stringify({
          count: finalResponse.options.length,
          options: finalResponse.options.map((opt) => ({
            id: opt.id,
            provider: opt.provider,
            title: opt.title,
            price: opt.price,
            etaMin: opt.etaMin,
          })),
        }),
        terminal: true,
      };
    }

    if (name === "get_food_options") {
      const items = normalizeClaudeItems(payload.items);
      session.activeDomain = "food";
      session.foodSlots = {
        ...session.foodSlots,
        items,
      };
      finalResponse = await searchFoodOptions(session);
      return {
        toolResultJson: JSON.stringify({
          count: finalResponse.options.length,
          options: finalResponse.options.map((opt) => ({
            id: opt.id,
            provider: opt.provider,
            title: opt.title,
            price: opt.price,
            etaMin: opt.etaMin,
          })),
        }),
        terminal: true,
      };
    }

    if (name === "get_courier_options") {
      session.activeDomain = "courier";
      session.courierSlots ??= { pickup: null, drop: null, packageType: null };
      if (typeof payload.packageType === "string" && payload.packageType.trim()) {
        session.courierSlots.packageType = payload.packageType.trim();
      }
      if (typeof payload.pickup === "string" && payload.pickup.trim()) {
        session.courierSlots.pickup = payload.pickup.trim();
      }
      if (typeof payload.drop === "string" && payload.drop.trim()) {
        session.courierSlots.drop = payload.drop.trim();
      }
      const locationQuestion = applyLocationResolution(session, "courier");
      if (locationQuestion) {
        finalResponse = makeResponse(session, locationQuestion.question, {
          canShareLocation: locationQuestion.canShareLocation,
        });
        return {
          toolResultJson: JSON.stringify({
            status: "needs_location_clarification",
            question: locationQuestion.question,
          }),
          overrideReply: locationQuestion.question,
          terminal: true,
        };
      }
      finalResponse = await searchCourierOptions(session);
      return {
        toolResultJson: JSON.stringify({
          count: finalResponse.options.length,
          options: finalResponse.options.map((opt) => ({
            id: opt.id,
            provider: opt.provider,
            title: opt.title,
            price: opt.price,
            etaMin: opt.etaMin,
          })),
        }),
        terminal: true,
      };
    }

    if (name === "get_grocery_options") {
      const items = normalizeClaudeItems(payload.items);
      session.activeDomain = "grocery";
      session.grocerySlots = {
        ...session.grocerySlots,
        items,
      };
      finalResponse = await searchGroceryOptions(session);
      return {
        toolResultJson: JSON.stringify({
          count: finalResponse.options.length,
          options: finalResponse.options.map((opt) => ({
            id: opt.id,
            provider: opt.provider,
            title: opt.title,
            price: opt.price,
            etaMin: opt.etaMin,
          })),
        }),
        terminal: true,
      };
    }

    return { toolResultJson: JSON.stringify({ error: "unknown_tool" }) };
  };

  const result =
    (await runGeminiToolTurn({
      userText: request.text,
      language: session.language,
      session,
      executeTool,
    })) ??
    (await runClaudeToolTurn({
      userText: request.text,
      language: session.language,
      session,
      executeTool,
    }));

  if (!result) {
    return null;
  }

  if (!finalResponse) {
    if (result.reply) {
      return makeResponse(session, result.reply);
    }
    return null;
  }

  const resolvedResponse: AgentResponse = finalResponse;
  if (
    result.reply &&
    (resolvedResponse.phase === "options" || resolvedResponse.phase === "collecting")
  ) {
    return {
      ...resolvedResponse,
      assistantText: result.reply,
    };
  }
  return resolvedResponse;
}

function appendTurnHistory(
  session: AgentSession,
  userText: string,
  assistantText: string,
): void {
  const cleanedUser = userText.trim();
  const cleanedAssistant = assistantText.trim();
  const history = [...(session.history ?? [])];
  if (cleanedUser) {
    history.push({
      role: "user",
      text: cleanedUser,
      createdAt: new Date().toISOString(),
    });
  }
  if (cleanedAssistant) {
    history.push({
      role: "assistant",
      text: cleanedAssistant,
      createdAt: new Date().toISOString(),
    });
  }
  session.history = history.slice(-16);
}

export async function processAgentTurn(request: AgentRequest): Promise<AgentResponse> {
  const session = await repository.getOrCreateSession(
    request.sessionId,
    request.language,
  );
  if (request.userId) {
    session.userId = request.userId;
  }
  session.turnIndex += 1;
  session.language = request.language;
  session.lastUserText = request.text;
  if (request.currentLocation) {
    session.currentLocation = request.currentLocation;
  }
  session.updatedAt = new Date().toISOString();

  const response = await processAgentTurnCore(session, request);
  appendTurnHistory(session, request.text, response.assistantText);
  await repository.saveSession(session);
  return {
    ...response,
    messages: session.history ?? [],
  };
}

async function processAgentTurnCore(
  session: AgentSession,
  request: AgentRequest,
): Promise<AgentResponse> {
  if (session.phase === "status" && !request.action) {
    resetSessionForNewOrder(session);
  }

  if (
    request.action?.type === "new_ride" ||
    request.action?.type === "new_courier" ||
    request.action?.type === "new_order"
  ) {
    resetSessionForNewOrder(session);
    if (request.action.type === "new_ride") {
      session.activeDomain = "ride";
      session.phase = "collecting";
      session.awaitingSlot = "vehicle";
      const response = makeResponse(
        session,
        questionForSlot("vehicle", session.language),
      );
      await repository.saveSession(session);
      return response;
    }
    if (request.action.type === "new_courier") {
      session.activeDomain = "courier";
      session.phase = "collecting";
      session.awaitingSlot = "courier_package";
      const response = makeResponse(
        session,
        questionForSlot("courier_package", session.language),
      );
      await repository.saveSession(session);
      return response;
    }
    const requestedDomain = detectDomain(request.text, null, null);
    if (!requestedDomain) {
      const response = makeResponse(session, homePrompt(session.language));
      await repository.saveSession(session);
      return response;
    }
  }

  if (request.action?.type === "repeat_order") {
    const response = await repeatLastOrder(session, undefined, request.action.orderId);
    await repository.saveSession(session);
    return response;
  }

  if (request.action?.type === "share_location") {
    const isCourierShare =
      session.activeDomain === "courier" ||
      session.awaitingSlot === "courier_pickup" ||
      session.awaitingSlot === "courier_drop";
    const shareSlot =
      session.awaitingSlot === "drop" || session.awaitingSlot === "courier_drop"
        ? "drop"
        : "pickup";
    if (request.currentLocation) {
      session.currentLocation = request.currentLocation;
      if (isCourierShare) {
        session.courierSlots ??= { pickup: null, drop: null, packageType: null };
        session.courierSlots[shareSlot] = "Your current location";
        session.activeDomain = "courier";
      } else {
        session.slots[shareSlot] = "Your current location";
        session.activeDomain = "ride";
      }
      session.awaitingSlot = null;
    } else {
      session.awaitingSlot = isCourierShare
        ? shareSlot === "drop"
          ? "courier_drop"
          : "courier_pickup"
        : shareSlot;
      session.phase = "collecting";
      const value = makeResponse(session, questionForCurrentLocation(session.language), {
        canShareLocation: true,
      });
      await repository.saveSession(session);
      return value;
    }
  }

  const approvalResult = await processPendingFamilyApproval(session, request);
  if (approvalResult.kind === "response") {
    await repository.saveSession(session);
    return approvalResult.value;
  }

  const confirmation = await processConfirmation(session, session.turnIndex, request);
  if (confirmation.kind === "response") {
    await repository.saveSession(session);
    return confirmation.value;
  }

  const locationResult = await processPendingLocation(session, request.text);
  if (locationResult.kind === "response") {
    await repository.saveSession(session);
    return locationResult.value;
  }

  if (request.action?.type === "select_option" || session.phase === "options") {
    const requestedOptionId =
      request.action?.type === "select_option" ? request.action.optionId : null;
    const selectedOption =
      requestedOptionId !== null
        ? session.options.find((option) => option.id === requestedOptionId)
        : (() => {
            const idx = parseOptionSelection(request.text, session.options);
            return idx !== null ? session.options[idx] : undefined;
          })();

    if (selectedOption) {
      session.pendingConfirmation = {
        optionId: selectedOption.id,
        assistantTurnIndex: session.turnIndex,
      };
      session.phase = "confirm";
      session.updatedAt = new Date().toISOString();
      const response = makeResponse(
        session,
        confirmationPromptForOption(selectedOption, session.language),
        { selectedOption },
      );
      await repository.saveSession(session);
      return response;
    }

    if (session.phase === "options" && isCancelIntent(request.text)) {
      resetSessionForNewOrder(session);
      const response = makeResponse(session, noBookingMessage(session.language));
      await repository.saveSession(session);
      return response;
    }

    const nextIntentDomain = detectDomain(request.text, null, null);
    if (
      session.phase === "options" &&
      !nextIntentDomain &&
      !isRepeatOrderIntent(request.text) &&
      !isCallFamilyIntent(request.text)
    ) {
      const response = makeResponse(session, selectionQuestion(session.language));
      await repository.saveSession(session);
      return response;
    }
  }

  if (!request.action && !session.activeDomain) {
    const deepLinkResponse = await trySaathiGoVoiceCommand(session, request.text);
    if (deepLinkResponse) {
      await repository.saveSession(session);
      return deepLinkResponse;
    }
  }

  if (isCancelIntent(request.text)) {
    resetSessionForNewOrder(session);
    const response = makeResponse(session, noBookingMessage(session.language));
    await repository.saveSession(session);
    return response;
  }

  if (isCallFamilyIntent(request.text)) {
    const response = await triggerEmergencyCall(session);
    await repository.saveSession(session);
    return response;
  }

  if (isRepeatOrderIntent(request.text)) {
    const response = await repeatLastOrder(session);
    await repository.saveSession(session);
    return response;
  }

  if (isDeleteLastOrderIntent(request.text)) {
    const deleted = await repository.deleteLatestOrder(session.userId);
    const reply = deleted
      ? session.language === "hi"
        ? `मैंने आपका पिछला ऑर्डर (${deleted.option.title}) हटा दिया है।`
        : session.language === "hinglish"
          ? `Maine aapka last order (${deleted.option.title}) SaathiGo aur history se delete kar diya hai.`
          : `I've deleted your last order (${deleted.option.title}) from SaathiGo and your history.`
      : session.language === "hi"
        ? "अभी हटाने के लिए कोई पुराना ऑर्डर नहीं मिला।"
        : session.language === "hinglish"
          ? "Abhi delete karne ke liye koi order nahi bacha hai."
          : "There are no saved orders left to delete.";
    return makeResponse(session, reply);
  }

  if (
    !request.action &&
    !session.pendingConfirmation &&
    !canFastTrackAwaitedSlot(session, request.text)
  ) {
    const llmResult = await tryLlmOrchestration(session, request);
    if (llmResult) {
      return llmResult;
    }
  }

  if (!session.activeDomain && isConversationalPrompt(request.text)) {
    session.phase = "collecting";
    const conversationalReply = await replyConversationally(session, request.text);
    return makeResponse(session, conversationalReply);
  }

  const detectedDomain = detectDomain(
    request.text,
    session.activeDomain,
    session.awaitingSlot,
  );

  if (!detectedDomain) {
    session.phase = "collecting";
    const conversationalReply = await replyConversationally(session, request.text);
    const response = makeResponse(session, conversationalReply);
    return response;
  }

  if (detectedDomain !== session.activeDomain) {
    session.activeDomain = detectedDomain;
    session.options = [];
    session.pendingLocationChoice = null;
    session.pendingConfirmation = null;
    session.pendingFamilyApproval = null;
    session.awaitingSlot = null;
  }

  if (detectedDomain === "food") {
    if (
      session.awaitingSlot === "food_quantities" &&
      session.foodSlots.items.length > 0
    ) {
      const updated = applyQuantitiesToItems(request.text, session.foodSlots.items);
      if (updated) {
        session.foodSlots = { ...session.foodSlots, items: updated };
      }
    } else {
      const parsedItems = parseOrderItems(request.text);
      if (parsedItems.length > 0) {
        session.foodSlots = {
          ...session.foodSlots,
          items: parsedItems,
        };
      }
    }
    try {
      const response = await searchFoodOptions(session);
      await repository.saveSession(session);
      return response;
    } catch {
      session.phase = "collecting";
      const response = makeResponse(
        session,
        networkFallbackMessage("food", session.language),
      );
      await repository.saveSession(session);
      return response;
    }
  }

  if (detectedDomain === "grocery") {
    if (
      session.awaitingSlot === "grocery_quantities" &&
      session.grocerySlots.items.length > 0
    ) {
      const updated = applyQuantitiesToItems(request.text, session.grocerySlots.items);
      if (updated) {
        session.grocerySlots = { ...session.grocerySlots, items: updated };
      }
    } else {
      const parsedItems = parseOrderItems(request.text);
      if (parsedItems.length > 0) {
        session.grocerySlots = {
          ...session.grocerySlots,
          items: parsedItems,
        };
      }
    }
    try {
      const response = await searchGroceryOptions(session);
      await repository.saveSession(session);
      return response;
    } catch {
      session.phase = "collecting";
      const response = makeResponse(
        session,
        networkFallbackMessage("grocery", session.language),
      );
      await repository.saveSession(session);
      return response;
    }
  }

  if (detectedDomain === "courier") {
    const previousCourier = session.courierSlots ?? {
      pickup: null,
      drop: null,
      packageType: null,
    };
    const awaitedCourierLocation =
      session.awaitingSlot === "courier_pickup" ||
      session.awaitingSlot === "courier_drop";
    const filledCourier = fillCourierSlots(
      request.action?.type === "share_location" ? "" : request.text,
      previousCourier,
      request.action?.type === "share_location" ? null : session.awaitingSlot,
    );
    session.courierSlots = filledCourier.slots;
    if (filledCourier.changed || session.phase !== "options") {
      session.options = [];
    }

    if (awaitedCourierLocation) {
      const earlyLocationQuestion = applyLocationResolution(session, "courier");
      if (earlyLocationQuestion) {
        session.updatedAt = new Date().toISOString();
        const response = makeResponse(session, earlyLocationQuestion.question, {
          canShareLocation: earlyLocationQuestion.canShareLocation,
        });
        await repository.saveSession(session);
        return response;
      }
    }

    const missingCourierSlot = nextMissingCourierSlot(session.courierSlots);
    if (missingCourierSlot) {
      session.phase = "collecting";
      session.awaitingSlot = missingCourierSlot;
      session.updatedAt = new Date().toISOString();
      const response = makeResponse(
        session,
        questionForSlot(missingCourierSlot, session.language),
      );
      await repository.saveSession(session);
      return response;
    }

    const locationQuestion = applyLocationResolution(session, "courier");
    if (locationQuestion) {
      session.updatedAt = new Date().toISOString();
      const response = makeResponse(session, locationQuestion.question, {
        canShareLocation: locationQuestion.canShareLocation,
      });
      await repository.saveSession(session);
      return response;
    }

    try {
      const response = await searchCourierOptions(session);
      session.updatedAt = new Date().toISOString();
      await repository.saveSession(session);
      return response;
    } catch {
      session.phase = "collecting";
      const response = makeResponse(
        session,
        networkFallbackMessage("courier", session.language),
      );
      await repository.saveSession(session);
      return response;
    }
  }

  const awaitedRideLocation =
    session.awaitingSlot === "pickup" || session.awaitingSlot === "drop";
  const filled = fillRideSlots(
    request.action?.type === "share_location" ? "" : request.text,
    session.slots,
    request.action?.type === "share_location" ? null : session.awaitingSlot,
  );
  session.slots = filled.slots;
  if (filled.changed || session.phase !== "options") {
    session.options = [];
  }

  if (awaitedRideLocation) {
    const earlyLocationQuestion = applyLocationResolution(session);
    if (earlyLocationQuestion) {
      session.updatedAt = new Date().toISOString();
      const response = makeResponse(session, earlyLocationQuestion.question, {
        canShareLocation: earlyLocationQuestion.canShareLocation,
      });
      await repository.saveSession(session);
      return response;
    }
  }

  const missingSlot = nextMissingRideSlot(session.slots);
  if (missingSlot) {
    session.phase = "collecting";
    session.awaitingSlot = missingSlot;
    session.updatedAt = new Date().toISOString();
    const response = makeResponse(
      session,
      questionForSlot(missingSlot, session.language),
    );
    await repository.saveSession(session);
    return response;
  }

  const locationQuestion = applyLocationResolution(session);
  if (locationQuestion) {
    session.updatedAt = new Date().toISOString();
    const response = makeResponse(session, locationQuestion.question, {
      canShareLocation: locationQuestion.canShareLocation,
    });
    await repository.saveSession(session);
    return response;
  }

  try {
    const response = await searchRideOptions(session);
    session.updatedAt = new Date().toISOString();
    await repository.saveSession(session);
    return response;
  } catch {
    session.phase = "collecting";
    const response = makeResponse(
      session,
      networkFallbackMessage("ride", session.language),
    );
    await repository.saveSession(session);
    return response;
  }
}

function computeOrderLiveMetrics(
  order: Order,
  events: StatusEvent[],
): { routeProgress: number; currentCoordinates: Coordinates } {
  const startLabel =
    order.option.domain === "ride" || order.option.domain === "courier"
      ? order.option.meta.pickup
      : order.option.domain === "food"
        ? order.option.meta.restaurant
        : order.option.meta.store;
  const endLabel =
    order.option.domain === "ride" || order.option.domain === "courier"
      ? order.option.meta.drop
      : order.option.meta.deliveryAddress;

  const startCoord = resolveCoordinatesForPlace(startLabel, {
    latitude: 26.852,
    longitude: 80.946,
  });
  const endCoord = resolveCoordinatesForPlace(endLabel, {
    latitude: 26.851,
    longitude: 81.008,
  });

  if (order.status === "cancelled") {
    return { routeProgress: 0, currentCoordinates: startCoord };
  }

  const currentStatus = events.find((e) => e.isCurrent)?.status ?? order.status;
  const elapsedSec = Math.max(
    0,
    (Date.now() - new Date(order.createdAt).getTime()) / 1000,
  );
  let routeProgress = 12;
  if (currentStatus === "completed" || currentStatus === "delivered") {
    routeProgress = 100;
  } else {
    // Advance smoothly up to 96% within 45s of live tracking simulation.
    routeProgress = Math.min(96, Math.max(10, Math.round(10 + (elapsedSec / 45) * 86)));
  }

  const ratio = routeProgress / 100;
  const currentCoordinates: Coordinates = {
    latitude: Number(
      (startCoord.latitude + (endCoord.latitude - startCoord.latitude) * ratio).toFixed(
        5,
      ),
    ),
    longitude: Number(
      (
        startCoord.longitude +
        (endCoord.longitude - startCoord.longitude) * ratio
      ).toFixed(5),
    ),
  };

  return { routeProgress, currentCoordinates };
}

export async function getOrderStatus(orderId: string, language: AppLanguage) {
  const order = await repository.getOrder(orderId);
  if (!order) {
    return null;
  }

  if (order.status === "cancelled") {
    const cancelledEvent: StatusEvent = {
      status: "cancelled",
      title: "Cancelled",
      detail: order.cancelReason ?? "Order cancelled by user.",
      occurredAt: order.cancelledAt ?? new Date().toISOString(),
      isCurrent: true,
    };
    const localized = localizeStatusEvents([cancelledEvent], order.domain, language);
    const metrics = computeOrderLiveMetrics(order, localized);
    return {
      order: { ...order, ...metrics },
      events: localized,
    };
  }

  const rawEvents = await providerRegistry.get(order.domain).track(order.id);
  const localized = localizeStatusEvents(rawEvents, order.domain, language);
  const currentStatus = rawEvents.find((e) => e.isCurrent)?.status as
    Order["status"] | undefined;
  const metrics = computeOrderLiveMetrics(order, localized);
  return {
    order: {
      ...order,
      status: currentStatus ?? order.status,
      ...metrics,
    },
    events: localized,
  };
}

const statusTranslations: Record<
  Domain,
  Record<AppLanguage, Record<string, readonly [string, string]>>
> = {
  ride: {
    en: {
      confirmed: ["Ride booked", "We confirmed your ride."],
      driver_assigned: ["Driver assigned", "Your driver is heading to pickup."],
      driver_arriving: ["Driver arriving", "Your driver reached near pickup."],
      in_progress: ["Ride started", "You are on the way."],
      completed: ["Ride complete", "You reached your destination."],
      cancelled: ["Ride cancelled", "Your ride was cancelled."],
    },
    hi: {
      confirmed: ["राइड बुक हुई", "हमने आपकी राइड पक्की की।"],
      driver_assigned: ["ड्राइवर मिला", "ड्राइवर पिकअप की ओर आ रहा है।"],
      driver_arriving: ["ड्राइवर पास है", "ड्राइवर पिकअप के पास पहुँचा।"],
      in_progress: ["राइड शुरू हुई", "आप रास्ते में हैं।"],
      completed: ["राइड पूरी हुई", "आप मंज़िल पर पहुँच गए।"],
      cancelled: ["राइड रद्द हुई", "आपकी राइड रद्द कर दी गई।"],
    },
    hinglish: {
      confirmed: ["Ride book hui", "Humne aapki ride confirm ki."],
      driver_assigned: ["Driver mila", "Driver pickup ki taraf aa raha hai."],
      driver_arriving: ["Driver paas hai", "Driver pickup ke paas pahuncha."],
      in_progress: ["Ride shuru hui", "Aap raaste mein hain."],
      completed: ["Ride poori hui", "Aap manzil par pahunch gaye."],
      cancelled: ["Ride cancel hui", "Aapki ride cancel kar di gayi."],
    },
  },
  food: {
    en: {
      confirmed: ["Order placed", "We sent your order to the kitchen."],
      preparing: ["Cooking", "The kitchen is preparing your food."],
      out_for_delivery: ["On the way", "A delivery partner picked up your food."],
      delivered: ["Delivered", "Your food arrived."],
      cancelled: ["Order cancelled", "Your food order was cancelled."],
    },
    hi: {
      confirmed: ["ऑर्डर भेजा", "हमने रसोई को ऑर्डर भेजा।"],
      preparing: ["खाना बन रहा है", "रसोई में आपका खाना तैयार हो रहा है।"],
      out_for_delivery: ["रास्ते में है", "डिलीवरी पार्टनर खाना लेकर निकले।"],
      delivered: ["पहुँच गया", "आपका खाना आ गया।"],
      cancelled: ["ऑर्डर रद्द", "आपका खाने का ऑर्डर रद्द कर दिया गया।"],
    },
    hinglish: {
      confirmed: ["Order bheja", "Humne kitchen ko order bheja."],
      preparing: ["Khana ban raha hai", "Kitchen mein khana ban raha hai."],
      out_for_delivery: ["Raaste mein hai", "Delivery partner khana lekar nikle."],
      delivered: ["Pahunch gaya", "Aapka khana aa gaya."],
      cancelled: ["Order cancel", "Aapka food order cancel kar diya gaya."],
    },
  },
  grocery: {
    en: {
      confirmed: ["Order placed", "We sent your list to the store."],
      packing: ["Packing", "The store is packing your items."],
      out_for_delivery: ["On the way", "A delivery partner picked up your bag."],
      delivered: ["Delivered", "Your groceries arrived."],
      cancelled: ["Order cancelled", "Your grocery order was cancelled."],
    },
    hi: {
      confirmed: ["ऑर्डर भेजा", "हमने दुकान को सूची भेजी।"],
      packing: ["सामान पैक हो रहा है", "दुकानदार आपका सामान रख रहे हैं।"],
      out_for_delivery: ["रास्ते में है", "डिलीवरी पार्टनर सामान लेकर निकले।"],
      delivered: ["पहुँच गया", "आपका राशन आ गया।"],
      cancelled: ["ऑर्डर रद्द", "आपका किराना ऑर्डर रद्द कर दिया गया।"],
    },
    hinglish: {
      confirmed: ["Order bheja", "Humne store ko list bheji."],
      packing: ["Packing chal rahi hai", "Store aapka saman pack kar raha hai."],
      out_for_delivery: ["Raaste mein hai", "Delivery partner bag lekar nikle."],
      delivered: ["Pahunch gaya", "Aapka kirana aa gaya."],
      cancelled: ["Order cancel", "Aapka kirana order cancel kar diya gaya."],
    },
  },
  courier: {
    en: {
      confirmed: ["Parcel booked", "Your courier request is confirmed."],
      pickup_assigned: ["Partner assigned", "Courier partner is heading to pickup."],
      picked_up: ["Parcel picked up", "Your parcel has been collected."],
      in_transit: ["In transit", "Courier partner is heading to drop-off."],
      delivered: ["Delivered", "Parcel delivered safely."],
      cancelled: ["Courier cancelled", "Your parcel delivery was cancelled."],
    },
    hi: {
      confirmed: ["पार्सल बुक", "आपका कूरियर अनुरोध पक्का हुआ।"],
      pickup_assigned: ["पार्टनर मिला", "डिलीवरी पार्टनर पिकअप की ओर आ रहा है।"],
      picked_up: ["पार्सल उठाया", "पिकअप से आपका पार्सल ले लिया गया।"],
      in_transit: ["रास्ते में", "पार्सल मंज़िल की ओर जा रहा है।"],
      delivered: ["पहुँच गया", "आपका पार्सल सुरक्षित पहुँच गया।"],
      cancelled: ["कूरियर रद्द", "आपका कूरियर ऑर्डर रद्द कर दिया गया।"],
    },
    hinglish: {
      confirmed: ["Parcel book", "Aapka courier order confirm hua."],
      pickup_assigned: ["Partner mila", "Delivery partner pickup ki taraf aa raha hai."],
      picked_up: ["Parcel pickup hua", "Pickup se aapka parcel le liya gaya."],
      in_transit: ["Raaste mein", "Parcel delivery location ki taraf ja raha hai."],
      delivered: ["Pahunch gaya", "Aapka parcel safe deliver ho gaya."],
      cancelled: ["Courier cancel", "Aapka courier order cancel kar diya gaya."],
    },
  },
};

export function localizeStatusEvents(
  events: StatusEvent[],
  domain: Domain,
  language: AppLanguage,
): StatusEvent[] {
  const domainMap = statusTranslations[domain][language];
  return events.map((event) => {
    const pair = domainMap[event.status];
    return {
      ...event,
      title: pair?.[0] ?? event.title,
      detail: pair?.[1] ?? event.detail,
    };
  });
}

export type { Order };
