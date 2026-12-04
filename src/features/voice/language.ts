import type { AppLanguage, VoiceErrorCode } from "@/features/voice/types";

export interface LanguageCopy {
  languageSelection: string;
  navHome: string;
  navHistory: string;
  navFamily: string;
  navSettings: string;
  eyebrow: string;
  greeting: string;
  introduction: string;
  prompt: string;
  tapToSpeak: string;
  seeAllLabel: string;
  recentActivityLabel: string;
  noRecentActivity: string;
  familyGuardTitle: string;
  familyGuardSub: string;
  manageLabel: string;
  awaazReadyTitle: string;
  awaazReadySub: string;
  heroTopLine: string;
  heroBottomPrefix: string;
  heroBottomSuffix: string;
  listening: string;
  listeningSub: string;
  tapToStop: string;
  micLabel: string;
  micStopLabel: string;
  stopReplyLabel: string;
  speakingLabel: string;
  listeningHint: string;
  filterAll: string;
  filterRides: string;
  filterFood: string;
  filterGrocery: string;
  filterCourier: string;
  emergencySubtitle: string;
  keyboardToggleLabel: string;
  quickActionsLabel: string;
  quickRideTitle: string;
  quickRideSub: string;
  quickRidePrompt: string;
  quickFoodTitle: string;
  quickFoodSub: string;
  quickFoodPrompt: string;
  quickGroceryTitle: string;
  quickGrocerySub: string;
  quickGroceryPrompt: string;
  quickCourierTitle: string;
  quickCourierSub: string;
  quickCourierPrompt: string;
  optionOrdinals: readonly [string, string, string, string];
  textLabel: string;
  textPlaceholder: string;
  sendLabel: string;
  examplesLabel: string;
  examplesHint: string;
  textHint: string;
  youSaid: string;
  optionsHeadingRide: string;
  optionsHeadingFood: string;
  optionsHeadingGrocery: string;
  optionsHeadingCourier: string;
  cheapestLabel: string;
  priceLabel: string;
  etaLabel: string;
  deliveryEtaLabel: string;
  deliveryFeeLabel: string;
  deliverToLabel: string;
  confirmationHeading: string;
  yesLabel: string;
  noLabel: string;
  approvalHeading: string;
  approvalApproveLabel: string;
  approvalRejectLabel: string;
  familyNotifiedBadge: string;
  statusHeading: string;
  bookAnotherLabel: string;
  shareLocationLabel: string;
  workingLabel: string;
  historyHeading: string;
  historyEmpty: string;
  repeatOrderLabel: string;
  familyHeading: string;
  familyNameLabel: string;
  familyRelationLabel: string;
  familyPhoneLabel: string;
  spendingLimitLabel: string;
  saveFamilyLabel: string;
  familySavedLabel: string;
  notificationsHeading: string;
  notificationsEmpty: string;
  settingsHeading: string;
  themeLabel: string;
  themeLight: string;
  themeDark: string;
  textSizeLabel: string;
  textStandard: string;
  textLarge: string;
  textExtraLarge: string;
  speechSpeedLabel: string;
  speedSlow: string;
  speedNormal: string;
  speedFast: string;
  speedSampleText: string;
  offlineBanner: string;
  examplePhrases: readonly string[];
  echoPrefix: string;
  repeatReply: string;
  emergencyLabel: string;
  emergencyReply: string;
  latestCaption: string;
  initialCaption: string;
  voiceUnavailable: string;
  serviceError: string;
  locationUnavailable: string;
  liveChatOnLabel: string;
  liveChatOffLabel: string;
  errors: Record<VoiceErrorCode, string>;
}

export const languageOptions: readonly {
  value: AppLanguage;
  label: string;
  ariaLabel: string;
}[] = [
  { value: "hi", label: "हिन्दी", ariaLabel: "हिन्दी भाषा चुनें" },
  { value: "en", label: "English", ariaLabel: "Choose English" },
  { value: "hinglish", label: "Hinglish", ariaLabel: "Choose Hinglish" },
];

export const languageCopy: Record<AppLanguage, LanguageCopy> = {
  en: {
    languageSelection: "Language",
    navHome: "Home",
    navHistory: "History",
    navFamily: "Family",
    navSettings: "Settings",
    eyebrow: "VOICE ASSISTANT",
    greeting: "Hello, I am Awaaz.",
    introduction: "Book a ride, order food, groceries, or send a parcel.",
    prompt: "Speak a request",
    tapToSpeak: "Tap to speak",
    seeAllLabel: "See all",
    recentActivityLabel: "Recent Activity",
    noRecentActivity: "No recent activity yet.",
    familyGuardTitle: "Family Guard",
    familyGuardSub: "Spending limit and alerts",
    manageLabel: "Manage",
    awaazReadyTitle: "Awaaz is ready",
    awaazReadySub: "Speak a request anytime.",
    heroTopLine: "Hello,",
    heroBottomPrefix: "I am ",
    heroBottomSuffix: ".",
    listening: "Listening...",
    listeningSub: "Speak now, Awaaz is listening",
    tapToStop: "Tap to stop",
    micLabel: "Speak",
    micStopLabel: "Stop",
    stopReplyLabel: "Stop audio",
    speakingLabel: "Speaking...",
    listeningHint: "Tap the mic and speak.",
    filterAll: "All",
    filterRides: "Rides",
    filterFood: "Food",
    filterGrocery: "Grocery",
    filterCourier: "Courier",
    emergencySubtitle: "Call your family and share location",
    keyboardToggleLabel: "Keyboard",
    quickActionsLabel: "Start a request",
    quickRideTitle: "Book a Ride",
    quickRideSub: "Bike, auto, cab",
    quickRidePrompt: "I need a ride",
    quickFoodTitle: "Order Food",
    quickFoodSub: "Meals and snacks",
    quickFoodPrompt: "I want to order food",
    quickGroceryTitle: "Groceries",
    quickGrocerySub: "Milk, bread, staples",
    quickGroceryPrompt: "I want to order groceries",
    quickCourierTitle: "Send Parcel",
    quickCourierSub: "Docs, keys, box",
    quickCourierPrompt: "I want to send a courier parcel",
    optionOrdinals: ["1st", "2nd", "3rd", "4th"],
    textLabel: "Type a request",
    textPlaceholder: "Enter your request",
    sendLabel: "Send",
    examplesLabel: "Examples",
    examplesHint: "Tap to fill",
    textHint: "Keyboard input",
    youSaid: "You",
    optionsHeadingRide: "Pick a ride",
    optionsHeadingFood: "Pick a restaurant",
    optionsHeadingGrocery: "Pick a store",
    optionsHeadingCourier: "Pick a courier partner",
    cheapestLabel: "Cheapest",
    priceLabel: "Price",
    etaLabel: "Pickup in",
    deliveryEtaLabel: "Delivery in",
    deliveryFeeLabel: "Delivery fee",
    deliverToLabel: "Address",
    confirmationHeading: "Confirm your order",
    yesLabel: "YES, CONFIRM",
    noLabel: "NO, GO BACK",
    approvalHeading: "Family approval required",
    approvalApproveLabel: "DEMO: APPROVE AS FAMILY",
    approvalRejectLabel: "CANCEL, PICK ANOTHER",
    familyNotifiedBadge: "Family notified",
    statusHeading: "Order status",
    bookAnotherLabel: "New request",
    shareLocationLabel: "Share location",
    workingLabel: "Working...",
    historyHeading: "Past orders",
    historyEmpty: "No past orders.",
    repeatOrderLabel: "Repeat order",
    familyHeading: "Family contact and spending limit",
    familyNameLabel: "Contact name",
    familyRelationLabel: "Relation",
    familyPhoneLabel: "Phone number",
    spendingLimitLabel: "Per-order limit (₹)",
    saveFamilyLabel: "Save settings",
    familySavedLabel: "Settings saved.",
    notificationsHeading: "Family notifications (demo)",
    notificationsEmpty: "No notifications.",
    settingsHeading: "Display and voice settings",
    themeLabel: "Theme",
    themeLight: "Light",
    themeDark: "Dark",
    textSizeLabel: "Text size",
    textStandard: "Standard",
    textLarge: "Large",
    textExtraLarge: "Extra large",
    speechSpeedLabel: "Voice speed",
    speedSlow: "Slow",
    speedNormal: "Normal",
    speedFast: "Fast",
    speedSampleText: "Awaaz speaks at this speed.",
    offlineBanner: "You are offline. Check your connection.",
    examplePhrases: [
      "I need a cab from Charbagh to Gomti Nagar",
      "Order 2 plate dal chawal and 4 roti",
      "Order 2 liter milk and 1 bread",
    ],
    echoPrefix: "You said:",
    repeatReply: "Speech sounded unclear. Say it again.",
    emergencyLabel: "Call family",
    emergencyReply: "Calling family and sharing your location.",
    latestCaption: "Awaaz",
    initialCaption: "Your speech and replies appear here.",
    voiceUnavailable: "Browser voice input is off. Type below.",
    serviceError: "Request failed. Try again.",
    locationUnavailable: "Location failed. Type a pickup place.",
    liveChatOnLabel: "Live voice ON · Hands-free",
    liveChatOffLabel: "Hands-free live chat",
    errors: {
      "not-supported": "Browser voice input is off. Type below.",
      "permission-denied": "Allow microphone access in your browser, or type below.",
      "no-speech": "No speech detected. Speak again.",
      network: "Voice input needs internet access. Type below.",
      unknown: "Microphone failed. Try again or type below.",
    },
  },
  hi: {
    languageSelection: "भाषा",
    navHome: "होम",
    navHistory: "इतिहास",
    navFamily: "परिवार",
    navSettings: "सेटिंग्स",
    eyebrow: "आवाज़ सहायक",
    greeting: "नमस्ते, मैं आवाज़ हूँ।",
    introduction: "राइड, खाना, राशन या कूरियर पार्सल के लिए बोलें।",
    prompt: "बोलकर बताएँ",
    tapToSpeak: "बोलने के लिए दबाएँ",
    seeAllLabel: "सभी देखें",
    recentActivityLabel: "ताज़ा गतिविधि",
    noRecentActivity: "अभी कोई गतिविधि नहीं है।",
    familyGuardTitle: "परिवार सुरक्षा",
    familyGuardSub: "खर्च सीमा और सूचनाएँ",
    manageLabel: "देखें",
    awaazReadyTitle: "आवाज़ तैयार है",
    awaazReadySub: "कभी भी बोलकर काम बताएँ।",
    heroTopLine: "नमस्ते,",
    heroBottomPrefix: "मैं ",
    heroBottomSuffix: " हूँ।",
    listening: "सुन रहा हूँ...",
    listeningSub: "बोलिए, मैं सुन रहा हूँ",
    tapToStop: "रोकने के लिए दबाएँ",
    micLabel: "बोलें",
    micStopLabel: "रोकें",
    stopReplyLabel: "आवाज़ रोकें",
    speakingLabel: "बोल रहा हूँ...",
    listeningHint: "माइक दबाएँ और बोलें।",
    filterAll: "सभी",
    filterRides: "राइड",
    filterFood: "खाना",
    filterGrocery: "राशन",
    filterCourier: "कूरियर",
    emergencySubtitle: "परिवार को कॉल करें और लोकेशन भेजें",
    keyboardToggleLabel: "कीबोर्ड",
    quickActionsLabel: "सीधे शुरू करें",
    quickRideTitle: "राइड बुक करें",
    quickRideSub: "बाइक, ऑटो, कैब",
    quickRidePrompt: "मुझे राइड बुक करनी है",
    quickFoodTitle: "खाना मंगाएँ",
    quickFoodSub: "भोजन और नाश्ता",
    quickFoodPrompt: "मुझे खाना मंगाना है",
    quickGroceryTitle: "राशन मंगाएँ",
    quickGrocerySub: "दूध, ब्रेड, अनाज",
    quickGroceryPrompt: "मुझे राशन मंगाना है",
    quickCourierTitle: "पार्सल भेजें",
    quickCourierSub: "कागज़, चाबी, बॉक्स",
    quickCourierPrompt: "मुझे कूरियर पार्सल भेजना है",
    optionOrdinals: ["पहला (1)", "दूसरा (2)", "तीसरा (3)", "चौथा (4)"],
    textLabel: "लिखकर बताएँ",
    textPlaceholder: "अपनी बात लिखें",
    sendLabel: "भेजें",
    examplesLabel: "उदाहरण",
    examplesHint: "भरने के लिए दबाएँ",
    textHint: "कीबोर्ड विकल्प",
    youSaid: "आप",
    optionsHeadingRide: "राइड चुनें",
    optionsHeadingFood: "रेस्तराँ चुनें",
    optionsHeadingGrocery: "दुकान चुनें",
    optionsHeadingCourier: "कूरियर पार्टनर चुनें",
    cheapestLabel: "सबसे सस्ता",
    priceLabel: "कीमत",
    etaLabel: "पिकअप",
    deliveryEtaLabel: "डिलीवरी",
    deliveryFeeLabel: "डिलीवरी शुल्क",
    deliverToLabel: "पता",
    confirmationHeading: "ऑर्डर पक्का करें",
    yesLabel: "हाँ, पक्का करें",
    noLabel: "नहीं, वापस जाएँ",
    approvalHeading: "परिवार की मंज़ूरी ज़रूरी",
    approvalApproveLabel: "डेमो: परिवार की मंज़ूरी दें",
    approvalRejectLabel: "रद्द करें, दूसरा चुनें",
    familyNotifiedBadge: "परिवार को सूचना दी",
    statusHeading: "ऑर्डर की स्थिति",
    bookAnotherLabel: "नया ऑर्डर",
    shareLocationLabel: "लोकेशन भेजें",
    workingLabel: "रुकें...",
    historyHeading: "पिछले ऑर्डर",
    historyEmpty: "कोई पिछला ऑर्डर नहीं है।",
    repeatOrderLabel: "दोबारा मंगाएँ",
    familyHeading: "परिवार संपर्क और खर्च सीमा",
    familyNameLabel: "सदस्य का नाम",
    familyRelationLabel: "रिश्ता",
    familyPhoneLabel: "फ़ोन नंबर",
    spendingLimitLabel: "प्रति ऑर्डर सीमा (₹)",
    saveFamilyLabel: "सहेजें",
    familySavedLabel: "सेटिंग्स सहेजी गईं।",
    notificationsHeading: "परिवार सूचनाएँ (डेमो)",
    notificationsEmpty: "कोई सूचना नहीं है।",
    settingsHeading: "स्क्रीन और आवाज़",
    themeLabel: "रंग",
    themeLight: "हल्का",
    themeDark: "गहरा",
    textSizeLabel: "अक्षर आकार",
    textStandard: "सामान्य",
    textLarge: "बड़ा",
    textExtraLarge: "सबसे बड़ा",
    speechSpeedLabel: "बोलने की गति",
    speedSlow: "धीमा",
    speedNormal: "सामान्य",
    speedFast: "तेज़",
    speedSampleText: "आवाज़ इसी गति से बोलेगा।",
    offlineBanner: "इंटरनेट बंद है। कनेक्शन जाँचें।",
    examplePhrases: [
      "एमएमएम से हज़रतगंज बाइक बुक करनी है",
      "2 प्लेट दाल चावल और 4 रोटी मंगाना है",
      "2 लीटर दूध और 1 ब्रेड मंगाना है",
    ],
    echoPrefix: "आपने कहा:",
    repeatReply: "आवाज़ साफ नहीं आई। दोबारा बोलें।",
    emergencyLabel: "परिवार को कॉल",
    emergencyReply: "परिवार को कॉल लग रही है और लोकेशन भेजी गई।",
    latestCaption: "आवाज़",
    initialCaption: "आपकी बात और जवाब यहाँ दिखेंगे।",
    voiceUnavailable: "ब्राउज़र में माइक उपलब्ध नहीं है। नीचे लिखें।",
    serviceError: "अनुरोध पूरा नहीं हुआ। दोबारा कोशिश करें।",
    locationUnavailable: "लोकेशन नहीं मिली। पिकअप की जगह लिखें।",
    liveChatOnLabel: "लाइव बातचीत चालू है",
    liveChatOffLabel: "लगातार लाइव बातचीत",
    errors: {
      "not-supported": "ब्राउज़र में माइक उपलब्ध नहीं है। नीचे लिखें।",
      "permission-denied": "ब्राउज़र में माइक की अनुमति दें या नीचे लिखें।",
      "no-speech": "आवाज़ नहीं मिली। दोबारा बोलें।",
      network: "बोलने के लिए इंटरनेट चालू रखें या नीचे लिखें।",
      unknown: "माइक शुरू नहीं हुआ। दोबारा कोशिश करें या लिखें।",
    },
  },
  hinglish: {
    languageSelection: "Bhasha",
    navHome: "Home",
    navHistory: "History",
    navFamily: "Family",
    navSettings: "Settings",
    eyebrow: "AWAAZ ASSISTANT",
    greeting: "Namaste, main Awaaz hoon.",
    introduction: "Ride, khana, kirana ya parcel bhejne ke liye boliye.",
    prompt: "Bolkar batayein",
    tapToSpeak: "Tap to speak",
    seeAllLabel: "See all",
    recentActivityLabel: "Recent Activity",
    noRecentActivity: "Abhi koi activity nahi hai.",
    familyGuardTitle: "Family Guard",
    familyGuardSub: "Spending limit aur alerts",
    manageLabel: "Manage",
    awaazReadyTitle: "Awaaz ready hai",
    awaazReadySub: "Kabhi bhi bolkar batayein.",
    heroTopLine: "Namaste,",
    heroBottomPrefix: "main ",
    heroBottomSuffix: " hoon.",
    listening: "Sun raha hoon...",
    listeningSub: "Boliye, main sun raha hoon",
    tapToStop: "Rokne ke liye dabayein",
    micLabel: "Bolein",
    micStopLabel: "Rokein",
    stopReplyLabel: "Awaaz rokein",
    speakingLabel: "Bol raha hoon...",
    listeningHint: "Mic dabayein aur bolein.",
    filterAll: "All",
    filterRides: "Rides",
    filterFood: "Food",
    filterGrocery: "Grocery",
    filterCourier: "Courier",
    emergencySubtitle: "Family ko call karein aur location bhejein",
    keyboardToggleLabel: "Keyboard",
    quickActionsLabel: "Shuru karein",
    quickRideTitle: "Ride Book Karein",
    quickRideSub: "Bike, auto, cab",
    quickRidePrompt: "Mujhe ride book karni hai",
    quickFoodTitle: "Khana Mangwayein",
    quickFoodSub: "Meals aur snacks",
    quickFoodPrompt: "Mujhe khana mangwana hai",
    quickGroceryTitle: "Kirana Mangwayein",
    quickGrocerySub: "Doodh, bread, rashan",
    quickGroceryPrompt: "Mujhe kirana mangwana hai",
    quickCourierTitle: "Parcel Bhejein",
    quickCourierSub: "Docs, keys, box",
    quickCourierPrompt: "Mujhe courier parcel bhejna hai",
    optionOrdinals: ["Pehla (1)", "Doosra (2)", "Teesra (3)", "Chautha (4)"],
    textLabel: "Type karein",
    textPlaceholder: "Apni baat likhein",
    sendLabel: "Bhejein",
    examplesLabel: "Examples",
    examplesHint: "Bharne ke liye dabayein",
    textHint: "Keyboard input",
    youSaid: "Aap",
    optionsHeadingRide: "Ride chunein",
    optionsHeadingFood: "Restaurant chunein",
    optionsHeadingGrocery: "Store chunein",
    optionsHeadingCourier: "Courier partner chunein",
    cheapestLabel: "Sabse sasta",
    priceLabel: "Keemat",
    etaLabel: "Pickup",
    deliveryEtaLabel: "Delivery",
    deliveryFeeLabel: "Delivery fee",
    deliverToLabel: "Address",
    confirmationHeading: "Order confirm karein",
    yesLabel: "HAAN, CONFIRM KAREIN",
    noLabel: "NAHI, WAPAS JAYEIN",
    approvalHeading: "Family approval chahiye",
    approvalApproveLabel: "DEMO: FAMILY APPROVE KAREIN",
    approvalRejectLabel: "CANCEL, DOOSRA CHUNEIN",
    familyNotifiedBadge: "Family ko bataya",
    statusHeading: "Order status",
    bookAnotherLabel: "Naya order",
    shareLocationLabel: "Location bhejein",
    workingLabel: "Rukiye...",
    historyHeading: "Pichle orders",
    historyEmpty: "Koi pichla order nahi hai.",
    repeatOrderLabel: "Dobara mangayein",
    familyHeading: "Family contact aur limit",
    familyNameLabel: "Naam",
    familyRelationLabel: "Rishta",
    familyPhoneLabel: "Phone number",
    spendingLimitLabel: "Per-order limit (₹)",
    saveFamilyLabel: "Save karein",
    familySavedLabel: "Settings save ho gayi.",
    notificationsHeading: "Family notifications (demo)",
    notificationsEmpty: "Koi notification nahi hai.",
    settingsHeading: "Screen aur awaaz",
    themeLabel: "Theme",
    themeLight: "Light",
    themeDark: "Dark",
    textSizeLabel: "Text size",
    textStandard: "Normal",
    textLarge: "Bada",
    textExtraLarge: "Sabse bada",
    speechSpeedLabel: "Bolne ki speed",
    speedSlow: "Dheema",
    speedNormal: "Normal",
    speedFast: "Tez",
    speedSampleText: "Awaaz is speed par bolega.",
    offlineBanner: "Internet band hai. Connection check karein.",
    examplePhrases: [
      "MMM se Hazratganj bike book karni hai",
      "2 plate dal chawal aur 4 roti mangani hai",
      "2 liter doodh aur 1 bread chahiye",
    ],
    echoPrefix: "Aapne kaha:",
    repeatReply: "Awaaz saaf nahi aayi. Dobara bolein.",
    emergencyLabel: "Family ko call",
    emergencyReply: "Family ko call lag rahi hai aur location share ho gayi.",
    latestCaption: "Awaaz",
    initialCaption: "Aapki baat aur jawab yahan dikhenge.",
    voiceUnavailable: "Browser mein mic nahi chal raha. Neeche likhein.",
    serviceError: "Request fail ho gayi. Dobara try karein.",
    locationUnavailable: "Location nahi mili. Pickup place likhein.",
    liveChatOnLabel: "Live baat chalu hai",
    liveChatOffLabel: "Hands-free live chat",
    errors: {
      "not-supported": "Browser mein mic nahi chal raha. Neeche likhein.",
      "permission-denied": "Browser mein mic allow karein ya neeche likhein.",
      "no-speech": "Awaaz nahi mili. Dobara bolein.",
      network: "Voice ke liye internet chahiye. Neeche likhein.",
      unknown: "Mic shuru nahi hua. Dobara try karein ya likhein.",
    },
  },
};

export function getEchoReply(language: AppLanguage, text: string): string {
  return languageCopy[language].echoPrefix + " " + text;
}
