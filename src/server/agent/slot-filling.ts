import type {
  CourierSlots,
  Domain,
  OrderItem,
  ProviderOption,
  RideSlots,
  RideVehicle,
} from "@/types/agent";
import type { RequiredDomainSlot } from "@/server/domain";

export interface SlotFillResult {
  slots: RideSlots;
  changed: boolean;
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  dozen: 12,
  ek: 1,
  do: 2,
  teen: 3,
  tin: 3,
  char: 4,
  chaar: 4,
  panch: 5,
  paanch: 5,
  chhe: 6,
  cheh: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पांच: 5,
  पाँच: 5,
  छह: 6,
  सात: 7,
  आठ: 8,
  नौ: 9,
  दस: 10,
};

const UNIT_ALIASES: Record<string, string> = {
  kg: "kg",
  kilo: "kg",
  kilos: "kg",
  kilogram: "kg",
  kilograms: "kg",
  किलो: "kg",
  g: "g",
  gm: "g",
  gms: "g",
  gram: "g",
  grams: "g",
  ग्राम: "g",
  l: "liter",
  ltr: "liter",
  liter: "liter",
  liters: "liter",
  litre: "liter",
  litres: "liter",
  लीटर: "liter",
  ml: "ml",
  packet: "packet",
  packets: "packet",
  pkt: "packet",
  pack: "packet",
  packs: "packet",
  पैकेट: "packet",
  plate: "plate",
  plates: "plate",
  प्लेट: "plate",
  piece: "piece",
  pieces: "piece",
  pc: "piece",
  pcs: "piece",
  पीस: "piece",
  dozen: "dozen",
  दर्जन: "dozen",
  bottle: "bottle",
  bottles: "bottle",
  बोतल: "bottle",
  cup: "cup",
  cups: "cup",
  कप: "cup",
  bowl: "bowl",
  bowls: "bowl",
  कटोरी: "bowl",
  box: "box",
  boxes: "box",
};

const GENERIC_DOMAIN_WORDS = new Set([
  "food",
  "meal",
  "meals",
  "dinner",
  "lunch",
  "breakfast",
  "khana",
  "khaana",
  "bhojan",
  "खाना",
  "भोजन",
  "grocery",
  "groceries",
  "kirana",
  "rashan",
  "raashan",
  "ration",
  "saman",
  "saaman",
  "items",
  "item",
  "things",
  "stuff",
  "राशन",
  "किराना",
  "सामान",
  "सब्जी",
  "सब्ज़ी",
  "vegetables",
  "something",
  "kuch",
  "कुछ",
]);

const GROCERY_KEYWORD_RE =
  /\b(grocer(?:y|ies)|kirana|rashan|raashan|ration|blinkit|bigbasket|zepto|milk|doodh|dudh|bread|egg|eggs|ande|atta|flour|sugar|cheeni|chini|namak|salt|butter|makkhan|curd|dahi|potato|aloo|tomato|tamatar|onion|pyaz|oil|tel|banana|kela|apple|seb|biscuit|biscuits|soap|sabun|tea\s*leaves|chai\s*patti|sabzi|vegetables|fruits)\b|राशन|किराना|दूध|ब्रेड|अंडे|अंडा|आटा|चीनी|शक्कर|नमक|मक्खन|दही|आलू|टमाटर|प्याज|प्याज़|तेल|केला|सेब|बिस्कुट|साबुन|चाय\s*पत्ती|सब्ज़ी|सब्जी/iu;

const FOOD_KEYWORD_RE =
  /\b(food|khana|khaana|bhojan|eat|meal|dinner|lunch|breakfast|restaurant|zomato|swiggy|eatsure|thali|biryani|dosa|idli|poha|khichdi|paneer|dal|roti|chapati|chapatti|naan|paratha|samosa|chai|tea|coffee|soup|pizza|burger|raita|sabzi)\b|खाना|भोजन|थाली|बिरयानी|डोसा|इडली|पोहा|खिचड़ी|पनीर|दाल|रोटी|चपाती|नान|पराठा|समोसा|चाय|कॉफ़ी|कॉफी|सूप|पिज़्ज़ा|बर्गर|रायता/iu;

const RIDE_KEYWORD_RE =
  /\b(ride|bike|bicycle|scooter|scooty|motorbike|motorcycle|auto|rickshaw|cab|car|xl|suv|innova|taxi|uber|ola|rapido|pickup|drop|driver|from|to|se|tak|jana|jaana|jane|jaane|going|destination)\b|बाइक|स्कूटर|स्कूटी|ऑटो|रिक्शा|कार|कैब|टैक्सी|एक्सएल|सवारी|राइड|पिकअप|ड्रॉप|जाना|जाने/iu;

const COURIER_KEYWORD_RE =
  /\b(courier|parcel|package|deliver\s+parcel|send\s+(?:parcel|package|keys|documents?|box|tiffin|dabba)|bhejna|bhej\s+do|bhejni|dabba|tiffin|documents?|envelope|keys|chabi|saman\s+bhej|porter|delhivery|shadowfax|dunzo)\b|कूरियर|पार्सल|पैकेट|डाक|टिफिन|डब्बा|चाबी|कागज़|कागज|सामान\s*भेज/iu;

const ROUTE_PATTERN_RE =
  /(?:\bfrom\s+.+?\s+(?:to|towards)\s+.+|.+?\s+se\s+.+|[\p{L}\p{M}\p{N} .'-]+\s+से\s+[\p{L}\p{M}\p{N} .'-]+)/iu;

export function parseVehicle(text: string): RideVehicle | null {
  if (
    /\b(xl|xl\s*car|xl\s*cab|suv|innova|ertiga|6\s*seater|7\s*seater|badi\s*car|badi\s*gaadi)\b|एक्सएल|बड़ी\s*कार/iu.test(
      text,
    )
  ) {
    return "xl";
  }
  if (
    /\b(bike|bicycle|scooter|scooty|motorbike|motorcycle|rapido\s*bike)\b|बाइक|स्कूटर|स्कूटी/iu.test(
      text,
    )
  ) {
    return "bike";
  }
  if (/\b(auto|auto-rickshaw|rickshaw|tuk[- ]?tuk)\b|ऑटो|रिक्शा/iu.test(text)) {
    return "auto";
  }
  if (/\b(car|cab|taxi|mini|sedan|gaadi|gadi)\b|कार|कैब|टैक्सी|गाड़ी/iu.test(text)) {
    return "car";
  }
  return null;
}

function cleanPlace(value: string): string {
  let result = value.replace(/^[\s,.;:!?-]+|[\s,.;:!?-]+$/gu, "").trim();

  const leadingPrefixes =
    /^(?:i\s+(?:mean|need|want|am going to|would like)\s+|mujhe\s+|mjhe\s+|mjh\s+|mujhko\s+|mere\s+ko\s+|please\s+|ek\s+|book\s+|booking\s+|ride\s+|karna\s+hai\s+|karni\s+hai\s+|karin\s+hai\s+|karo\s+|chahiye\s+|hai\s+|h\s+|my\s+pickup\s+(?:is\s+)?|pickup\s+(?:is\s+)?|drop(?:-off)?\s+(?:is\s+)?|from\s+|to\s+|at\s+|मुझे\s+|मुझको\s+|एक\s+|राइड\s+|बुक\s+|करनी\s+है\s+|करना\s+है\s+|चाहिए\s+|से\s+|तक\s+)/iu;

  for (let i = 0; i < 6; i += 1) {
    const next = result.replace(leadingPrefixes, "").trim();
    if (next === result) {
      break;
    }
    result = next;
  }

  const trailingSuffixes =
    /\s+(?:ki|ka|ke|ko|me|mein|par|pe|tak|please|book|booking|ride|by|using|jana|jaana|jaana\s+hai|jane|karni\s+hai|karna\s+hai|karin\s+hai|chahiye|h|hai|की|का|के|को|में|पर|तक|जाना\s+है|जाने\s+के\s+लिए|बुक\s+करनी\s+है|बुक\s+करना\s+है)$/iu;

  for (let i = 0; i < 5; i += 1) {
    const next = result.replace(trailingSuffixes, "").trim();
    if (next === result) {
      break;
    }
    result = next;
  }

  return result.replace(/^[\s,.;:!?-]+|[\s,.;:!?-]+$/gu, "").trim();
}

function extractRoute(text: string): Pick<RideSlots, "pickup" | "drop"> {
  const explicitRoute = text.match(
    /\bfrom\s+(.+?)\s+(?:to|towards)\s+(.+?)(?=\s+(?:by|using|please|book|booking|ride|on a|with)\b|[,.!?]|$)/iu,
  );
  if (explicitRoute?.[1] && explicitRoute[2]) {
    return {
      pickup: cleanPlace(explicitRoute[1]) || null,
      drop: cleanPlace(explicitRoute[2]) || null,
    };
  }

  const romanHindiRoute = text.match(
    /(.+?)\s+se\s+(.+?)(?=\s+(?:tak|jana|jaana|jane|book|booking|karni|karna|karin|chahiye|bike|auto|cab|car|xl|please|ride|courier|parcel|bhejna|bhej)\b|[,.!?]|$)/iu,
  );
  if (romanHindiRoute?.[1] && romanHindiRoute[2]) {
    return {
      pickup: cleanPlace(romanHindiRoute[1]) || null,
      drop: cleanPlace(romanHindiRoute[2]) || null,
    };
  }

  const devanagariRoute = text.match(
    /([\p{L}\p{M}\p{N} .'-]+?)\s+से\s+([\p{L}\p{M}\p{N} .'-]+?)(?=\s+(?:तक|जाना|जाने|बुक|बाइक|ऑटो|कार|कैब|चाहिए|कूरियर|पार्सल|भेजना)|[,.!?।]|$)/u,
  );
  if (devanagariRoute?.[1] && devanagariRoute[2]) {
    return {
      pickup: cleanPlace(devanagariRoute[1]) || null,
      drop: cleanPlace(devanagariRoute[2]) || null,
    };
  }

  const pickupMatch = text.match(
    /(?:pickup|pick me up|start(?:ing)?\s+(?:from|at)|from)\s*(?:is|at|from)?\s+(.+?)(?=\s+(?:and\s+)?(?:drop|destination|to)\b|[,.!?]|$)/iu,
  );
  const dropMatch = text.match(
    /(?:drop(?:-off)?|destination|take me to|going to|i need to go to|i want to go to|to)\s*(?:is|at)?\s+(.+?)(?=\s+(?:by|using|please|book|booking|ride|jana|jaana|jaane|bike|auto|cab|car|xl)\b|[,.!?]|$)/iu,
  );
  const romanHindiDestination = text.match(
    /(?:mujhe|mjhe|mjh)\s+(.+?)\s+(?:jana hai|jaana hai|jaane ke liye)(?=[,.!?]|$)/iu,
  );
  const devanagariDestination = text.match(
    /मुझे\s+([\p{L}\p{M}\p{N} .'-]+?)\s+(?:जाना है|जाने के लिए)(?=[,.!?।]|$)/u,
  );
  return {
    pickup: pickupMatch?.[1] ? cleanPlace(pickupMatch[1]) || null : null,
    drop: romanHindiDestination?.[1]
      ? cleanPlace(romanHindiDestination[1]) || null
      : devanagariDestination?.[1]
        ? cleanPlace(devanagariDestination[1]) || null
        : dropMatch?.[1]
          ? cleanPlace(dropMatch[1]) || null
          : null,
  };
}

export function fillRideSlots(
  text: string,
  previous: RideSlots,
  awaitingSlot: RequiredDomainSlot | null,
): SlotFillResult {
  const parsedVehicle = parseVehicle(text);
  const route = extractRoute(text);
  let pickup = route.pickup ?? previous.pickup;
  let drop = route.drop ?? previous.drop;
  let vehicle = parsedVehicle ?? previous.vehicle;

  if (awaitingSlot === "vehicle" && !parsedVehicle) {
    vehicle = parseVehicle(text) ?? previous.vehicle;
  } else if (awaitingSlot === "pickup" && !route.pickup && !isConfirmationWord(text)) {
    pickup = cleanPlace(text) || previous.pickup;
  } else if (awaitingSlot === "drop" && !route.drop && !isConfirmationWord(text)) {
    drop = cleanPlace(text) || previous.drop;
  }

  const slots = { vehicle, pickup, drop };
  return {
    slots,
    changed:
      slots.vehicle !== previous.vehicle ||
      slots.pickup !== previous.pickup ||
      slots.drop !== previous.drop,
  };
}

export function parsePackageType(text: string): string | null {
  if (
    /\b(doc|documents?|paper|papers|file|files|letter|envelope)\b|कागज़|कागज|दस्तावेज़/iu.test(
      text,
    )
  ) {
    return "Documents";
  }
  if (/\b(keys?|chabi|chaabi)\b|चाबी/iu.test(text)) {
    return "Keys";
  }
  if (/\b(tiffin|dabba|lunch\s*box)\b|टिफिन|डब्बा/iu.test(text)) {
    return "Tiffin / Lunchbox";
  }
  if (
    /\b(box|carton|heavy|luggage|bag|clothes|kapde)\b|बड़ा\s*सामान|बैग|कपड़े/iu.test(text)
  ) {
    return "Box / Bag";
  }
  if (/\b(small\s*parcel|parcel|package|gift|packet)\b|पार्सल|पैकेट/iu.test(text)) {
    return "Small Parcel";
  }
  return null;
}

export function fillCourierSlots(
  text: string,
  previous: CourierSlots,
  awaitingSlot: RequiredDomainSlot | null,
): { slots: CourierSlots; changed: boolean } {
  const parsedPackage = parsePackageType(text);
  const route = extractRoute(text);
  let packageType = parsedPackage ?? previous.packageType;
  let pickup = route.pickup ?? previous.pickup;
  let drop = route.drop ?? previous.drop;

  if (awaitingSlot === "courier_package" && !parsedPackage && !isConfirmationWord(text)) {
    const cleanedPkg = cleanPlace(text);
    if (cleanedPkg) {
      packageType = cleanedPkg;
    }
  } else if (
    awaitingSlot === "courier_pickup" &&
    !route.pickup &&
    !isConfirmationWord(text)
  ) {
    pickup = cleanPlace(text) || previous.pickup;
  } else if (
    awaitingSlot === "courier_drop" &&
    !route.drop &&
    !isConfirmationWord(text)
  ) {
    drop = cleanPlace(text) || previous.drop;
  }

  const slots: CourierSlots = { pickup, drop, packageType };
  return {
    slots,
    changed:
      slots.packageType !== previous.packageType ||
      slots.pickup !== previous.pickup ||
      slots.drop !== previous.drop,
  };
}

function stripOrderBoilerplate(text: string): string {
  return text
    .replace(/[।?!.]+/gu, " ")
    .replace(
      /^(?:please\s+|i\s+(?:want|would like|need)\s+(?:to\s+)?(?:order|get|buy|have)\s+|can you\s+(?:please\s+)?(?:order|get|bring)\s+|order\s+(?:me\s+|some\s+)?|get\s+(?:me\s+)?|bring\s+(?:me\s+)?|send\s+(?:me\s+)?|mujhe\s+|mjhe\s+|mjh\s+|mujhko\s+|hamein\s+|humko\s+|कृपया\s+|मुझे\s+|हमें\s+)/giu,
      "",
    )
    .replace(
      /\b(?:from\s+(?:zomato|swiggy|eatsure|blinkit|bigbasket|zepto|ondc)|for\s+(?:breakfast|lunch|dinner)|groceries\s+of|food\s+of|khane\s+mein|खाने\s+में)\b/giu,
      " ",
    )
    .replace(
      /\s+(?:please|order\s+karo|order\s+karni\s+hai|order\s+karna\s+hai|mangwana\s+hai|mangani\s+hai|mangana\s+hai|mangwa\s+do|mangao|bhej\s+do|bhejo|de\s+do|la\s+do|chahiye|kar\s+do|करना\s+है|करनी\s+है|मंगाना\s+है|मंगानी\s+है|मंगवा\s+दो|मंगाओ|भेज\s+दो|दे\s+दो|ला\s+दो|चाहिए|ऑर्डर\s+करो|ऑर्डर\s+करना\s+है)$/giu,
      "",
    )
    .replace(/\s+/gu, " ")
    .trim();
}

function parseSingleOrderItem(chunk: string): OrderItem | null {
  const cleaned = stripOrderBoilerplate(chunk)
    .replace(/^[\s,.;:!?-]+|[\s,.;:!?-]+$/gu, "")
    .trim();
  if (!cleaned) {
    return null;
  }

  const tokens = cleaned.split(/\s+/u);
  let quantity = 1;
  let hasExplicitQuantity = false;
  let unit: string | undefined;
  let index = 0;

  const first = tokens[0]?.toLocaleLowerCase("en-IN") ?? "";
  const attachedMatch = first.match(/^(\d+)([a-zA-Z]+)$/u);
  if (attachedMatch?.[1] && attachedMatch[2]) {
    const parsedQty = Number(attachedMatch[1]);
    const maybeUnit = UNIT_ALIASES[attachedMatch[2].toLocaleLowerCase("en-IN")];
    if (Number.isFinite(parsedQty) && parsedQty > 0 && maybeUnit) {
      quantity = parsedQty;
      unit = maybeUnit;
      hasExplicitQuantity = true;
      index = 1;
    }
  } else if (/^\d+$/u.test(first)) {
    const parsedQty = Number(first);
    if (Number.isFinite(parsedQty) && parsedQty > 0) {
      quantity = Math.min(20, parsedQty);
      hasExplicitQuantity = true;
      index = 1;
    }
  } else if (first in NUMBER_WORDS) {
    quantity = NUMBER_WORDS[first] ?? 1;
    hasExplicitQuantity = true;
    index = 1;
  }

  if (index < tokens.length) {
    const nextToken = tokens[index]?.toLocaleLowerCase("en-IN") ?? "";
    if (nextToken in UNIT_ALIASES) {
      unit = UNIT_ALIASES[nextToken];
      hasExplicitQuantity = true;
      index += 1;
    }
  }

  const remaining = tokens
    .slice(index)
    .join(" ")
    .replace(/^(?:of|ka|ki|ke|का|की|के)\s+/iu, "")
    .trim();

  if (!remaining || GENERIC_DOMAIN_WORDS.has(remaining.toLocaleLowerCase("en-IN"))) {
    return null;
  }

  return unit
    ? { name: remaining, quantity, unit, hasExplicitQuantity }
    : { name: remaining, quantity, hasExplicitQuantity };
}

export function parseOrderItems(text: string): OrderItem[] {
  const cleanedWhole = stripOrderBoilerplate(text);
  if (!cleanedWhole) {
    return [];
  }
  const parts = cleanedWhole
    .split(/\s*(?:,|&|\+|\band\b|\baur\b|\bwith\b|(?<=\s|^)(?:और|तथा)(?=\s|$))\s*/iu)
    .map((part) => part.trim())
    .filter(Boolean);

  const items: OrderItem[] = [];
  for (const part of parts) {
    const item = parseSingleOrderItem(part);
    if (item) {
      items.push(item);
    }
  }
  return items;
}

export function applyQuantitiesToItems(
  text: string,
  existingItems: OrderItem[],
): OrderItem[] | null {
  const reparsed = parseOrderItems(text);
  if (reparsed.length > 0 && reparsed.every((item) => item.hasExplicitQuantity)) {
    return reparsed;
  }

  const chunks = text
    .split(/\s*(?:,|&|\+|\band\b|\baur\b|(?<=\s|^)(?:और|तथा)(?=\s|$))\s*/iu)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  const parsedPairs: { quantity: number; unit?: string }[] = [];
  for (const chunk of chunks) {
    const tokens = chunk.split(/\s+/u);
    const first = tokens[0]?.toLocaleLowerCase("en-IN") ?? "";
    let qty: number | null = null;
    let unit: string | undefined;

    const attached = first.match(/^(\d+)([a-zA-Z]+)$/u);
    if (attached?.[1] && attached[2]) {
      qty = Number(attached[1]);
      unit = UNIT_ALIASES[attached[2].toLocaleLowerCase("en-IN")];
    } else if (/^\d+$/u.test(first)) {
      qty = Math.min(20, Number(first));
    } else if (first in NUMBER_WORDS) {
      qty = NUMBER_WORDS[first] ?? 1;
    }

    if (qty !== null && tokens[1]) {
      const maybeUnit = UNIT_ALIASES[tokens[1].toLocaleLowerCase("en-IN")];
      if (maybeUnit) {
        unit = maybeUnit;
      }
    }
    if (qty !== null && Number.isFinite(qty) && qty > 0) {
      parsedPairs.push({ quantity: qty, unit });
    }
  }

  if (parsedPairs.length === 0) {
    return null;
  }

  return existingItems.map((item, idx) => {
    const match = parsedPairs[idx] ?? parsedPairs[0];
    return {
      name: item.name,
      quantity: match?.quantity ?? item.quantity,
      unit: match?.unit ?? item.unit,
      hasExplicitQuantity: true,
    };
  });
}

export function detectDomain(
  text: string,
  currentDomain: Domain | null,
  awaitingSlot: RequiredDomainSlot | null,
): Domain | null {
  const hasCourier = COURIER_KEYWORD_RE.test(text);
  const hasGrocery = GROCERY_KEYWORD_RE.test(text);
  const hasFood = FOOD_KEYWORD_RE.test(text);
  const hasRide =
    (RIDE_KEYWORD_RE.test(text) || ROUTE_PATTERN_RE.test(text)) &&
    !hasFood &&
    !hasGrocery &&
    !hasCourier;

  if (hasCourier && !hasGrocery) {
    return "courier";
  }
  if (hasGrocery && !hasFood) {
    return "grocery";
  }
  if (hasFood && !hasGrocery) {
    return "food";
  }
  if (hasGrocery && hasFood) {
    return /\b(grocer(?:y|ies)|kirana|rashan|raashan|milk|doodh|bread|eggs|ande|atta|sugar|cheeni)\b|राशन|किराना|दूध|ब्रेड|अंडे|आटा|चीनी/iu.test(
      text,
    )
      ? "grocery"
      : "food";
  }
  if (hasRide) {
    return "ride";
  }
  if (
    awaitingSlot === "courier_package" ||
    awaitingSlot === "courier_pickup" ||
    awaitingSlot === "courier_drop"
  ) {
    return "courier";
  }
  if (awaitingSlot === "food_items" || awaitingSlot === "food_quantities") {
    return "food";
  }
  if (awaitingSlot === "grocery_items" || awaitingSlot === "grocery_quantities") {
    return "grocery";
  }
  if (
    awaitingSlot === "vehicle" ||
    awaitingSlot === "pickup" ||
    awaitingSlot === "drop"
  ) {
    return "ride";
  }
  return currentDomain;
}

export function isRideIntent(text: string): boolean {
  return RIDE_KEYWORD_RE.test(text) || ROUTE_PATTERN_RE.test(text);
}

export function isRepeatOrderIntent(text: string): boolean {
  return /\b(same as yesterday|repeat(?:\s+my)?\s+last\s+order|repeat\s+order|order\s+again|wahi\s+jo\s+kal|kal\s+wala|pichla\s+order|dobara\s+mangao|phir\s+se\s+mangao)\b|वही\s+जो\s+कल|कल\s+वाला|पिछला\s+ऑर्डर|दोबारा\s+मंगाओ|फिर\s+से\s+मंगाओ/iu.test(
    text,
  );
}

export function isDeleteLastOrderIntent(text: string): boolean {
  return /\b(?:delete|remove|clear|hata(?:o| do)?)\s+(?:my\s+|the\s+|saathigo\s+|recent\s+)?last\s+order\b|\blast\s+order\s+(?:delete|remove|hata(?:o| do)?)\b|पिछला\s+ऑर्डर\s+(?:हटा|डिलीट)/iu.test(
    text,
  );
}

export function isCallFamilyIntent(text: string): boolean {
  return /\b(call\s+(?:my\s+)?family|emergency|call\s+son|call\s+daughter|family\s+ko\s+call|ghar\s+pe\s+call|madad\s+chahiye)\b|परिवार\s+को\s+कॉल|मदद\s+चाहिए|आपातकाल/iu.test(
    text,
  );
}

export function isCancelIntent(text: string): boolean {
  return /^(?:cancel|stop|ruko|band karo|rehne do|छोड़ो|रद्द करो|बंद करो)$/iu.test(
    text.trim(),
  );
}

export function parseOptionSelection(
  text: string,
  options: readonly ProviderOption[] = [],
): number | null {
  const normalized = text.toLocaleLowerCase("en-IN").trim();
  if (/^(?:first|1|one|option one|option 1|pehla|पहला|पहली|एक|पहले)$/u.test(normalized)) {
    return 0;
  }
  if (
    /^(?:second|2|two|option two|option 2|doosra|dusra|दूसरा|दूसरी|दो)$/u.test(normalized)
  ) {
    return 1;
  }
  if (
    /^(?:third|3|three|option three|option 3|teesra|tisra|तीसरा|तीसरी|तीन)$/u.test(
      normalized,
    )
  ) {
    return 2;
  }
  if (
    /^(?:fourth|4|four|option four|option 4|chautha|चौथा|चौथी|चार)$/u.test(normalized)
  ) {
    return 3;
  }
  const numberMatch = normalized.match(/^(?:option\s*)?([1-4])$/u);
  if (numberMatch?.[1]) {
    return Number(numberMatch[1]) - 1;
  }
  if (options.length > 0 && normalized.length >= 3) {
    const byProvider = options.findIndex((opt) =>
      opt.provider.toLocaleLowerCase("en-IN").includes(normalized),
    );
    if (byProvider >= 0) {
      return byProvider;
    }
  }
  return null;
}

export const parseRideSelection = parseOptionSelection;

export function explicitConfirmation(text: string): "yes" | "no" | null {
  const normalized = text
    .toLocaleLowerCase("en-IN")
    .replace(/[.,!?।؟]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  const yes =
    /^(?:yes|yes please|yeah|yep|haan|han|ha|haan ji|ji haan|theek hai|thik hai|kar do|book it|order it|go ahead|okay|ok|हाँ|हां|जी हाँ|जी हां|ठीक है|कर दो|बुक कर दो|ऑर्डर कर दो)$/u;
  const no =
    /^(?:no|no thanks|no thank you|nahin|nahi|na|mat karo|cancel|stop|nahi chahiye|नहीं|नही|ना|मत करो|रद्द करो|कैंसल)$/u;
  if (yes.test(normalized)) {
    return "yes";
  }
  if (no.test(normalized)) {
    return "no";
  }
  return null;
}

export function cleanLocationAnswer(text: string): string {
  return cleanPlace(text);
}

function isConfirmationWord(text: string): boolean {
  return explicitConfirmation(text) !== null;
}
