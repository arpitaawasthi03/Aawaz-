import type { Domain, FamilyContact, OrderItem, ProviderOption } from "@/types/agent";
import type { RequiredDomainSlot } from "@/server/domain";
import type { AppLanguage } from "@/features/voice/types";

const slotQuestions: Record<AppLanguage, Record<RequiredDomainSlot, string>> = {
  en: {
    vehicle: "Which ride do you want: bike, auto, car, or XL car?",
    pickup: "Where do you want pickup?",
    drop: "Where do you want to go?",
    food_items: "Which food items and quantities do you want?",
    food_quantities: "How many of each food item do you want?",
    grocery_items: "Which grocery items and quantities do you need?",
    grocery_quantities: "How much of each grocery item do you need?",
    courier_package:
      "What do you want to send by courier: documents, keys, tiffin, or a box?",
    courier_pickup: "Where should the courier partner pick up the parcel?",
    courier_drop: "Where should the parcel be delivered?",
  },
  hi: {
    vehicle: "कौन सी राइड चाहिए: बाइक, ऑटो, कार या एक्सएल कार?",
    pickup: "पिकअप कहाँ से करना है?",
    drop: "आपको कहाँ जाना है?",
    food_items: "खाने में क्या और कितना मंगाना है?",
    food_quantities: "खाने की कितनी मात्रा चाहिए?",
    grocery_items: "राशन में क्या और कितना चाहिए?",
    grocery_quantities: "राशन की कितनी मात्रा चाहिए?",
    courier_package: "कूरियर से क्या भेजना है: कागज़, चाबी, टिफिन या पार्सल बॉक्स?",
    courier_pickup: "पार्सल कहाँ से पिकअप करना है?",
    courier_drop: "पार्सल कहाँ पहुँचाना है?",
  },
  hinglish: {
    vehicle: "Kaunsi ride chahiye: bike, auto, car ya XL car?",
    pickup: "Pickup kahan se karna hai?",
    drop: "Aapko kahan jaana hai?",
    food_items: "Khane mein kya aur kitna mangwana hai?",
    food_quantities: "Khane ki kitni quantity chahiye?",
    grocery_items: "Kirana mein kya aur kitna chahiye?",
    grocery_quantities: "Kirana ki kitni quantity chahiye?",
    courier_package: "Courier se kya bhejna hai: documents, keys, tiffin ya box?",
    courier_pickup: "Parcel pickup kahan se karna hai?",
    courier_drop: "Parcel kahan deliver karna hai?",
  },
};

export function questionForSlot(slot: RequiredDomainSlot, language: AppLanguage): string {
  return slotQuestions[language][slot];
}

export function questionForItemQuantities(
  items: readonly OrderItem[],
  language: AppLanguage,
): string {
  const names = items.map((item) => item.name).join(", ");
  if (!names) {
    return questionForSlot("food_quantities", language);
  }
  if (language === "hi") {
    return `${names} की कितनी मात्रा चाहिए?`;
  }
  if (language === "hinglish") {
    return `${names} ki kitni quantity chahiye?`;
  }
  return `How much ${names} do you want?`;
}

export function homePrompt(language: AppLanguage): string {
  if (language === "hi") {
    return "राइड, खाना या राशन में से क्या चाहिए?";
  }
  if (language === "hinglish") {
    return "Ride, khana ya kirana mein se kya chahiye?";
  }
  return "Do you want a ride, food, or groceries?";
}

export function questionForUnknownLocation(
  slot: "pickup" | "drop",
  language: AppLanguage,
): string {
  if (slot === "pickup") {
    if (language === "hi") {
      return "जगह नहीं मिली। पिकअप की पूरी जगह बोलें।";
    }
    if (language === "hinglish") {
      return "Jagah nahi mili. Pickup ka poora naam bolein.";
    }
    return "Place not found. Say the full pickup name.";
  }
  if (language === "hi") {
    return "जगह नहीं मिली। जाने की पूरी जगह बोलें।";
  }
  if (language === "hinglish") {
    return "Jagah nahi mili. Jaane ki jagah ka poora naam bolein.";
  }
  return "Place not found. Say the full drop-off name.";
}

export function questionForCurrentLocation(language: AppLanguage): string {
  if (language === "hi") {
    return "लाइव GPS के लिए नीचे 'लोकेशन भेजें' दबाएँ, या पास की कोई जगह जैसे हज़रतगंज या इंदिरा नगर बताएँ।";
  }
  if (language === "hinglish") {
    return "Live GPS ke liye neeche 'Share location' button dabayein, ya paas ka koi landmark jaise Hazratganj ya Indira Nagar batayein.";
  }
  return "Tap 'Share location' below for live GPS, or tell me any nearby landmark like Hazratganj or Indira Nagar.";
}

export function questionForCandidate(candidate: string, language: AppLanguage): string {
  if (language === "hi") {
    return `क्या आपका मतलब ${candidate} है? हाँ या नहीं कहें।`;
  }
  if (language === "hinglish") {
    return `Kya aapka matlab ${candidate} hai? Haan ya nahi bolein.`;
  }
  return `Did you mean ${candidate}? Say yes or no.`;
}

export function cantBookMessage(language: AppLanguage): string {
  if (language === "hi") {
    return "ऑर्डर पक्का नहीं हुआ। दोबारा कोशिश करें।";
  }
  if (language === "hinglish") {
    return "Order confirm nahi hua. Dobara try karein.";
  }
  return "Order confirmation failed. Try again.";
}

export function networkFallbackMessage(domain: Domain, language: AppLanguage): string {
  if (domain === "food") {
    if (language === "hi") {
      return "खाना सेवा बंद है। थोड़ी देर बाद कोशिश करें।";
    }
    if (language === "hinglish") {
      return "Food service band hai. Thodi der baad try karein.";
    }
    return "The food service is down. Try again soon.";
  }
  if (domain === "grocery") {
    if (language === "hi") {
      return "राशन सेवा बंद है। थोड़ी देर बाद कोशिश करें।";
    }
    if (language === "hinglish") {
      return "Grocery service band hai. Thodi der baad try karein.";
    }
    return "The grocery service is down. Try again soon.";
  }
  if (domain === "courier") {
    if (language === "hi") {
      return "कूरियर सेवा बंद है। थोड़ी देर बाद कोशिश करें।";
    }
    if (language === "hinglish") {
      return "Courier service band hai. Thodi der baad try karein.";
    }
    return "The courier service is down. Try again soon.";
  }
  if (language === "hi") {
    return "राइड सेवा बंद है। थोड़ी देर बाद कोशिश करें।";
  }
  if (language === "hinglish") {
    return "Ride service band hai. Thodi der baad try karein.";
  }
  return "The ride service is down. Try again soon.";
}

export function optionsIntro(domain: Domain, language: AppLanguage): string {
  if (domain === "food") {
    if (language === "hi") {
      return "सभी ऐप के खाने के दाम आ गए। पहला, दूसरा, तीसरा या चौथा बोलें।";
    }
    if (language === "hinglish") {
      return "Sabhi apps ke khane ke prices aa gaye. Pehla, doosra, teesra ya chautha bolein.";
    }
    return "Food prices from all apps are ready. Say 1st, 2nd, 3rd, or 4th.";
  }
  if (domain === "grocery") {
    if (language === "hi") {
      return "सभी ऐप के राशन के दाम आ गए। पहला, दूसरा, तीसरा या चौथा बोलें।";
    }
    if (language === "hinglish") {
      return "Sabhi apps ke kirana prices aa gaye. Pehla, doosra, teesra ya chautha bolein.";
    }
    return "Grocery prices from all apps are ready. Say 1st, 2nd, 3rd, or 4th.";
  }
  if (domain === "courier") {
    if (language === "hi") {
      return "सभी कूरियर पार्टनर्स के रेट आ गए। पहला, दूसरा, तीसरा या चौथा बोलें।";
    }
    if (language === "hinglish") {
      return "Sabhi courier apps ke prices aa gaye. Pehla, doosra, teesra ya chautha bolein.";
    }
    return "Courier prices from all partners are ready. Say 1st, 2nd, 3rd, or 4th.";
  }
  if (language === "hi") {
    return "सभी ऐप के किराए आ गए। पहला, दूसरा, तीसरा या चौथा बोलें।";
  }
  if (language === "hinglish") {
    return "Sabhi ride apps ke prices aa gaye. Pehla, doosra, teesra ya chautha bolein.";
  }
  return "Ride prices from all apps are ready. Say 1st, 2nd, 3rd, or 4th.";
}

export function confirmationPromptForOption(
  option: ProviderOption,
  language: AppLanguage,
): string {
  const amount = `₹${option.price}`;
  if (option.domain === "ride" || option.domain === "courier") {
    const { pickup, drop } = option.meta;
    if (language === "hi") {
      return `${option.provider} की ${option.title} ${pickup} से ${drop} तक, ${amount}। बुक करें? हाँ या नहीं बोलें।`;
    }
    if (language === "hinglish") {
      return `${pickup} se ${drop} tak ${option.provider} (${option.title}), ${amount}. Book karein? Haan ya nahi bolein.`;
    }
    return `Book ${option.provider} ${option.title} from ${pickup} to ${drop} for ${amount}? Say yes or no.`;
  }

  if (language === "hi") {
    return `${option.provider} से ${option.title}, कुल ${amount}। ऑर्डर करें? हाँ या नहीं बोलें।`;
  }
  if (language === "hinglish") {
    return `${option.provider} se ${option.title}, total ${amount}. Order karein? Haan ya nahi bolein.`;
  }
  return `Order ${option.title} from ${option.provider} for ${amount}? Say yes or no.`;
}

export function familyApprovalNeededMessage(
  option: ProviderOption,
  contact: FamilyContact,
  language: AppLanguage,
): string {
  const amount = `₹${option.price}`;
  const limit = `₹${contact.spendingLimitInr}`;
  if (language === "hi") {
    return `यह ऑर्डर ${amount} का है और आपकी ${limit} सीमा से ऊपर है। हमने ${contact.name} को मंज़ूरी के लिए संदेश भेजा।`;
  }
  if (language === "hinglish") {
    return `Yeh order ${amount} ka hai, jo ${limit} limit se upar hai. Humne ${contact.name} ko approval bheja hai.`;
  }
  return `This ${amount} order exceeds your ${limit} limit. We asked ${contact.name} to approve it.`;
}

export function noBookingMessage(language: AppLanguage): string {
  if (language === "hi") {
    return "बुकिंग रद्द रही। आप दूसरा विकल्प चुन सकते हैं।";
  }
  if (language === "hinglish") {
    return "Order nahi hua. Aap doosra option chun sakte hain.";
  }
  return "No order placed. Pick another option.";
}

export function bookedMessageForOption(
  option: ProviderOption,
  _familyApproved: boolean,
  _contactName: string,
  language: AppLanguage,
): string {
  const amount = `₹${option.price}`;
  if (option.domain === "ride" || option.domain === "courier") {
    const { pickup, drop } = option.meta;
    if (language === "hi") {
      return `हमने ${option.provider} (${option.title}) ${pickup} से ${drop} तक ${amount} में बुक की।`;
    }
    if (language === "hinglish") {
      return `Humne ${option.provider} (${option.title}) ${pickup} se ${drop} tak ${amount} mein book ki.`;
    }
    return `We booked ${option.provider} (${option.title}) from ${pickup} to ${drop} for ${amount}.`;
  }

  if (language === "hi") {
    return `हमने ${option.provider} से ${option.title} ${amount} में ऑर्डर किया।`;
  }
  if (language === "hinglish") {
    return `Humne ${option.provider} se ${option.title} ${amount} mein order kiya.`;
  }
  return `We ordered ${option.title} from ${option.provider} for ${amount}.`;
}

export function selectionQuestion(language: AppLanguage): string {
  if (language === "hi") {
    return "पहला, दूसरा, तीसरा या चौथा विकल्प बोलें।";
  }
  if (language === "hinglish") {
    return "Pehla, doosra, teesra ya chautha option bolein.";
  }
  return "Say 1st, 2nd, 3rd, or 4th.";
}

export function noPreviousOrderMessage(language: AppLanguage): string {
  if (language === "hi") {
    return "कोई पिछला ऑर्डर नहीं मिला। नया ऑर्डर बोलें।";
  }
  if (language === "hinglish") {
    return "Koi pichla order nahi mila. Naya order bolein.";
  }
  return "No past order found. Say what you want to order.";
}

export function callFamilyMessage(
  language: AppLanguage,
  contactName = "Family",
  contactPhone?: string,
): string {
  const phonePart = contactPhone ? ` (${contactPhone})` : "";
  if (language === "hi") {
    return `${contactName}${phonePart} को कॉल लग रही है और आपकी लोकेशन भेजी गई।`;
  }
  if (language === "hinglish") {
    return `${contactName}${phonePart} ko call lag rahi hai aur location bheji gayi.`;
  }
  return `Calling ${contactName}${phonePart} and sharing your location.`;
}

export function orderNotFoundMessage(language: AppLanguage): string {
  if (language === "hi") {
    return "ऑर्डर नहीं मिला। दोबारा कोशिश करें।";
  }
  if (language === "hinglish") {
    return "Order nahi mila. Dobara try karein.";
  }
  return "Order not found. Try again.";
}
