import type { AppLanguage } from "@/features/voice/types";
import type { AgentSession } from "@/server/domain";
import { repository } from "@/server/storage/json-repository";

function formatIstClock(): { hour: number; timeText: string; dayText: string } {
  const now = new Date();
  const istParts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    weekday: "long",
  }).formatToParts(now);

  const hour24 = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).format(now),
  );
  const weekday = istParts.find((p) => p.type === "weekday")?.value ?? "Today";
  const hour = istParts.find((p) => p.type === "hour")?.value ?? "12";
  const minute = istParts.find((p) => p.type === "minute")?.value ?? "00";
  const period = istParts.find((p) => p.type === "dayPeriod")?.value ?? "";

  return {
    hour: Number.isFinite(hour24) ? hour24 : 12,
    timeText: `${hour}:${minute} ${period}`.trim(),
    dayText: weekday,
  };
}

function getGreetingBucket(hour: number): "morning" | "afternoon" | "evening" {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  return "evening";
}

function looksUnintelligibleNoise(raw: string): boolean {
  const cleaned = raw.trim();
  if (!cleaned) return true;
  if (/[\u0900-\u097F]/.test(cleaned)) {
    return false;
  }
  const tokens = cleaned.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  // Detect random consonant clusters like "blrgh mmm kzz" with missing vowels or nonsense patterns.
  const withoutVowels = tokens.filter((t) => t.length >= 3 && !/[aeiouy]/.test(t));
  return withoutVowels.length >= Math.max(2, Math.ceil(tokens.length * 0.6));
}

export function isConversationalPrompt(rawText: string): boolean {
  const text = rawText.trim();
  const normalized = text.toLocaleLowerCase("en-IN");

  // Explicit ordering verbs/dishes should proceed to the booking pipeline.
  if (
    /\b(book|order|mangwana|mangwani|mangwa|mangana|mangani|khareedna|kharidna|courier|parcel|package|bhejna|bhejni|dal chawal|biryani|paneer|roti|doodh|milk|bread|rice)\b|बुक|मंगाना|ऑर्डर|कूरियर|पार्सल|भेजना/iu.test(
      normalized,
    )
  ) {
    return false;
  }

  return /\b(hi|hello|hey|namaste|namaskar|salam|good morning|good afternoon|good evening|kaise ho|kya haal|how are you|who are you|what are you|kaun ho|kya kar sakte|gemini|baat karo|chat|bhook|bhookh|hungry|craving|kya khau|kya khayein|kya khana|suggest|recommend|what time|kitne baje|last order|pichla order|mera order|status|history|saathigo|thank|thanks|shukriya|dhanyawad|bye|goodbye|lucknow mein)\b|नमस्ते|कैसे हो|क्या खाऊँ|क्या समय|पिछला ऑर्डर/iu.test(
    normalized,
  );
}

export async function replyConversationally(
  session: AgentSession,
  rawText: string,
): Promise<string> {
  const language: AppLanguage = session.language;
  const text = rawText.trim();
  const normalized = text.toLocaleLowerCase("en-IN");
  const { hour, timeText, dayText } = formatIstClock();
  const period = getGreetingBucket(hour);
  const prevAssistant = [...(session.history ?? [])]
    .reverse()
    .find((entry) => entry.role === "assistant")?.text;

  // 1. Gratitude / compliments
  if (
    /\b(thank|thanks|thank you|thx|shukriya|dhanyawad|bahut badhiya|awesome|amazing|nice|great)\b/u.test(
      normalized,
    ) ||
    /(धन्यवाद|शुक्रिया|बहुत बढ़िया|अच्छा लगा)/u.test(text)
  ) {
    if (language === "hi") {
      return "आपका स्वागत है! मुझे मदद करके अच्छा लगा। बताइए, आगे किस विषय पर बात करें?";
    }
    if (language === "hinglish") {
      return "Aapka swagat hai! Mujhe baat karke achha laga. Boliye, aur kisi cheez par baat karni hai ya kuch order karna hai?";
    }
    return "You're very welcome! I'm always happy to chat or help. What would you like to talk about next?";
  }

  // 2. Farewell
  if (
    /\b(bye|goodbye|see you|good night|alvida|chalta hoon|chalti hoon|baad mein)\b/u.test(
      normalized,
    ) ||
    /(अलविदा|शुभ रात्रि|फिर मिलते)/u.test(text)
  ) {
    if (language === "hi") {
      return "ठीक है, अपना ध्यान रखिएगा। जब भी बात करनी हो या कुछ मंगाना हो, बस बोल दीजिए।";
    }
    if (language === "hinglish") {
      return "Theek hai, apna dhyan rakhiyega! Jab bhi baat karni ho ya koi help chahiye, bas mic dabakar bol dijiye.";
    }
    return "Take care! Whenever you want to talk or need a hand with a ride or order, I'll be right here.";
  }

  // 3. Time & date
  if (
    /\b(time|clock|date|day|today|kitne baje|kya time|kya samay|aaj kaun)\b/u.test(
      normalized,
    ) ||
    /(कितने बजे|क्या समय|आज कौन सा दिन|तारीख)/u.test(text)
  ) {
    if (language === "hi") {
      return `अभी ${timeText} हो रहे हैं और आज ${dayText} है। बताइए, आज का दिन कैसा चल रहा है?`;
    }
    if (language === "hinglish") {
      return `Abhi ${timeText} baj rahe hain aur aaj ${dayText} hai. Boliye, aapka din kaisa chal raha hai?`;
    }
    return `It is ${timeText} (${dayText}). How is your day going so far?`;
  }

  // 4. Greetings / well-being check
  if (
    /\b(hi|hello|hey|namaste|namaskar|salam|good morning|good afternoon|good evening|kaise ho|kya haal|how are you|how r u|theek ho|kaisa hai)\b/u.test(
      normalized,
    ) ||
    /(नमस्ते|नमस्कार|कैसे हो|क्या हाल|सुप्रभात)/u.test(text)
  ) {
    if (language === "hi") {
      return "नमस्ते! मैं बिल्कुल ठीक हूँ और आपकी बात सुन रहा हूँ। बताइए, आज मैं आपसे किस बारे में बात करूँ या आपकी क्या मदद करूँ?";
    }
    if (language === "hinglish") {
      const greeting =
        period === "morning"
          ? "Good morning"
          : period === "afternoon"
            ? "Namaste"
            : "Good evening";
      return `${greeting}! Main bilkul theek hoon. Aap bataiye kaise hain? Bas baat karni ho, khane ya ghoomne ki salah leni ho, ya kuch book karna ho, boliye.`;
    }
    return `Hello! I'm doing great and ready to talk. Tell me what's on your mind today, or ask me for ideas on food, rides around town, or your orders.`;
  }

  // 5. Identity & Gemini-like conversational capabilities
  if (
    /\b(who are you|what are you|kaun ho|kya kar sakte|capabilities|gemini|real talk|baat karo|chat with me)\b/u.test(
      normalized,
    ) ||
    /(आप कौन|तुम कौन|क्या कर सकते|बात करनी)/u.test(text)
  ) {
    if (language === "hi") {
      return "मैं आवाज़ हूँ, आपका बातचीत करने वाला साथी। आप मुझसे किसी भी बारे में बात कर सकते हैं, खाने या घूमने की सलाह पूछ सकते हैं, और साथीगो के ज़रिए राइड, खाना या किराना भी मंगा सकते हैं।";
    }
    if (language === "hinglish") {
      return "Main Awaaz hoon, aapka real-time voice companion! Aap mujhse bilkul Gemini ki tarah khul kar baat kar sakte hain, dining ya travel ideas pooch sakte hain, aur jab chahein SaathiGo par ride, food ya grocery bhi book kar sakte hain.";
    }
    return "I'm Awaaz, your conversational voice companion. You can chat with me naturally about your day, ask for meal or travel ideas, check past orders, or book rides, food, and groceries anytime via SaathiGo.";
  }

  // 6. Food cravings, suggestions & weather/time dining talk
  if (
    /\b(hungry|craving|bhook|bhookh|kya khau|kya khayein|suggest food|recommend|lunch|dinner|breakfast|nashta|tasty|healthy|thandi|chai|tea|coffee|samosa)\b/u.test(
      normalized,
    ) ||
    /(भूख|क्या खाऊँ|क्या खाएं|नाश्ता|दोपहर का खाना|रात का खाना)/u.test(text)
  ) {
    if (period === "morning") {
      if (language === "hi") {
        return "सुबह के समय गरम पोहा, आलू पराठा या इडली सांभर बढ़िया रहेगा, साथ में अदरक की चाय! कहें तो मैं अभी इसके दाम दिखाऊँ?";
      }
      if (language === "hinglish") {
        return "Subah ke liye garma-garam poha, aloo paratha ya idli sambar bahut badhiya rahega, aur saath mein adrak chai! Chahiye toh abhi prices check kar doon?";
      }
      return "For morning, warm poha, aloo paratha, or idli sambar with ginger tea would hit the spot. Should I pull up restaurant prices for any of those?";
    }
    if (language === "hi") {
      return "इस समय दाल चावल, पनीर बटर मसाला और रोटी या हल्की खिचड़ी बहुत अच्छा विकल्प है। बताइए आपका क्या खाने का मन है?";
    }
    if (language === "hinglish") {
      return "Abhi ke liye tazi dal chawal, paneer butter masala aur garma-garam roti, ya veg biryani bahut acchi choice rahegi! Aapko spicy chahiye ya kuch halka-phulka?";
    }
    return "A warm bowl of dal chawal, paneer butter masala with rotis, or a classic veg biryani would be great right now. Are you in the mood for something light or a full meal?";
  }

  // 7. Lucknow travel / destinations / weather & ride ideas
  if (
    /\b(lucknow|hazratganj|gomti|aminabad|indira nagar|ghoom|ghumne|safar|weather|mausam|bahar|travel|visit|park|market)\b/u.test(
      normalized,
    ) ||
    /(लखनऊ|हज़रतगंज|गोमती|घूमने|सफर|मौसम|बाहर जाना)/u.test(text)
  ) {
    if (language === "hi") {
      return "शाम के समय हज़रतगंज टहलने या गोमती नगर जाने के लिए बढ़िया माहौल रहता है। आरामदायक सफ़र के लिए ऑटो या कैब चुन सकते हैं। कहाँ चलने का प्लान है?";
    }
    if (language === "hinglish") {
      return "Lucknow mein Hazratganj ki shaam ya Gomti Nagar Riverfront bahut badhiya lagta hai! Traffic dekh kar main aapko bike, auto ya AC car ka best fare dila sakta hoon. Kahan jaane ka mann hai?";
    }
    return "Hazratganj or Gomti Nagar Riverfront is great to visit, especially if you want an easy trip. Tell me your pickup and destination whenever you want me to compare bike, auto, or cab options.";
  }

  // 8. Orders & tracking questions
  if (
    /\b(last order|previous order|my orders|pichla order|mera order|status|history|saathigo|delivered|tracking)\b/u.test(
      normalized,
    ) ||
    /(मेरा ऑर्डर|पिछला ऑर्डर|ऑर्डर कहाँ|स्टेटस)/u.test(text)
  ) {
    const orders = await repository.listOrders(session.userId);
    const latest = orders[0];
    if (!latest) {
      if (language === "hi") {
        return "अभी कोई पुराना ऑर्डर नहीं दिख रहा है। आप जब चाहें खाना, राइड या किराना मंगा सकते हैं।";
      }
      if (language === "hinglish") {
        return "Abhi tak koi order record nahi hua hai. Aap chahein toh abhi kuch try kar sakte hain ya SaathiGo Web par dekh sakte hain.";
      }
      return "You don't have any past orders yet. Tell me anytime if you'd like to try food, a ride, or groceries.";
    }
    if (language === "hi") {
      return `आपका आखिरी ऑर्डर ${latest.option.provider} से ${latest.option.title} था, कीमत ₹${latest.option.price}। इसका लाइव विवरण आप साथीगो पर देख सकते हैं।`;
    }
    if (language === "hinglish") {
      return `Aapka aakhri order ${latest.option.provider} se "${latest.option.title}" (₹${latest.option.price}) tha, status abhi "${latest.status}" hai. Isko SaathiGo par track ya repeat kar sakte hain!`;
    }
    return `Your latest order was "${latest.option.title}" from ${latest.option.provider} for ₹${latest.option.price} (${latest.status}). You can track it on SaathiGo or ask me to repeat it.`;
  }

  // 9. Family & safety info
  if (
    /\b(family|guardian|priya|limit|spending|safety|emergency|bachao|madad)\b/u.test(
      normalized,
    ) ||
    /(परिवार|घरवाले|मदद|सुरक्षा)/u.test(text)
  ) {
    const contact = await repository.getFamilyContact(session.userId);
    if (language === "hi") {
      return `आपके परिवार संपर्क में ${contact.name} (${contact.relation}) जुड़े हैं और खर्च सीमा ₹${contact.spendingLimitInr} तय है। क्या मैं उन्हें कॉल लगाऊँ?`;
    }
    if (language === "hinglish") {
      return `Aapke Family Guard mein ${contact.name} (${contact.relation}) saved hain, aur monthly/order safety limit ₹${contact.spendingLimitInr} hai. Kya unhe call karoon?`;
    }
    return `${contact.name} (${contact.relation}) is your saved family contact with an order approval limit of ₹${contact.spendingLimitInr}. Let me know if you want me to call them.`;
  }

  // 10. Short contextual agreement / continuation referencing prior assistant message
  if (
    /\b(haan|han|yes|ji|ok|okay|theek|accha|achha|sure|aur|batao|tell me more|more)\b/u.test(
      normalized,
    ) &&
    prevAssistant
  ) {
    if (/dal chawal|paneer|paratha|poha|biryani/iu.test(prevAssistant)) {
      if (language === "hinglish") {
        return "Badhiya! Kitni plate ya kya dish mangwani hai bataiye, main abhi best restaurants aur prices compare kar deta hoon.";
      }
      if (language === "hi") {
        return "बहुत बढ़िया! बताइए कौन सी डिश और कितनी प्लेट मंगानी है, मैं अभी दाम निकालता हूँ।";
      }
      return "Sounds good! Tell me the dish and how many portions you want, and I will pull up live prices.";
    }
    if (/hazratganj|gomti|bike|auto|cab/iu.test(prevAssistant)) {
      if (language === "hinglish") {
        return "Zaroor! Kahan se kahan jaana hai aur bike, auto ya cab mein se kya pasand karenge?";
      }
      if (language === "hi") {
        return "ज़रूर! कहाँ से कहाँ जाना है और कौन सी गाड़ी चाहिए बताइए।";
      }
      return "Sure! Share your pickup, destination, and whether you'd prefer a bike, auto, or cab.";
    }
  }

  // 11. Garbled STT noise fallback
  if (looksUnintelligibleNoise(text)) {
    if (language === "hi") {
      return "माफ़ कीजिए, आवाज़ साफ़ समझ नहीं आई। कृपया दोबारा बोलें, मैं सुन रहा हूँ।";
    }
    if (language === "hinglish") {
      return "Maaf kijiye, awaaz thodi saaf nahi aayi. Dobara bolein, main dhyan se sun raha hoon.";
    }
    return "I didn't quite catch that. Could you please say that again?";
  }

  // 12. Warm open-ended response that actually responds to what user asked/shared
  if (language === "hi") {
    return `आपने "${text}" के बारे में पूछा। लाइव इंटरनेट AI जवाब के लिए सर्वर पर GEMINI_API_KEY जोड़ सकते हैं; अभी भी आप मुझसे खाने, लखनऊ में सफर, पिछले ऑर्डर या परिवार सुरक्षा के बारे में पूछ सकते हैं।`;
  }
  if (language === "hinglish") {
    return `Maine aapki baat suni: "${text}". Agar aapko deep general knowledge chat chahiye toh .env.local mein GEMINI_API_KEY add karein, warna aap mujhse Lucknow places, meal ideas, orders ya family updates par aaram se baat kar sakte hain!`;
  }
  return `I heard you mention "${text}". Add a GEMINI_API_KEY in .env.local for full open-world Gemini knowledge, or keep chatting with me about local food ideas, Lucknow rides, your recent orders, and family safety.`;
}
