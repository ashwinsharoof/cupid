export type Continent =
  | 'Asia'
  | 'Europe'
  | 'North America'
  | 'South America'
  | 'Africa'
  | 'Oceania';

export type Intention =
  | 'Long-term relationship'
  | 'Cultural exchange'
  | 'Local friends & dating'
  | 'Open to anything';

export type GoldTier =
  | 'free'
  | 'weekly_199'
  | 'weekly_299'
  | 'weekly_499'
  | 'weekly_599'
  | 'monthly_699'
  | 'monthly_999'
  | 'yearly_7999';

export type CurrencyCode = 'INR' | 'USD';

export type AppView = 'discover' | 'blind' | 'map' | 'likes' | 'chat' | 'store' | 'profile';

export const LIVE_PLAN_CATEGORIES = [
  'Coffee',
  'Dinner',
  'Walk',
  'Music',
  'Gallery',
  'Exploring',
  'Drinks',
  'Workout',
] as const;

export type LivePlanCategory = (typeof LIVE_PLAN_CATEGORIES)[number];

export const CONTINENTS: Continent[] = [
  'Asia',
  'Europe',
  'North America',
  'South America',
  'Africa',
  'Oceania',
];

export const INTENTIONS: Intention[] = [
  'Long-term relationship',
  'Cultural exchange',
  'Local friends & dating',
  'Open to anything',
];

export const LANGUAGES = [
  'English',
  'Hindi',
  'Japanese',
  'Spanish',
  'French',
  'Korean',
  'Portuguese',
  'German',
  'Italian',
  'Arabic',
];

export const STATUS_MOODS = [
  'Coffee',
  'Exploring',
  'Music',
  'Dinner',
  'Movie night',
  'Workout',
  'Travel',
  'Late chat',
];

export const GENDER_OPTIONS = ['Woman', 'Man', 'Non-binary', 'Prefer not to say'];

export type InterestedIn = 'Female' | 'Male' | 'Everyone';

export const INTERESTED_IN_OPTIONS: InterestedIn[] = ['Female', 'Male', 'Everyone'];

export function matchesInterestedIn(
  gender: string | undefined,
  interestedIn: InterestedIn,
): boolean {
  if (interestedIn === 'Everyone') return true;
  const g = (gender || '').trim().toLowerCase();
  if (interestedIn === 'Female') return g === 'woman' || g === 'female';
  if (interestedIn === 'Male') return g === 'man' || g === 'male';
  return true;
}

export const EDUCATION_OPTIONS = [
  'High school',
  'Trade / Diploma',
  "Bachelor's",
  "Master's",
  'Doctorate',
  'Self-taught',
];

export const RELIGION_OPTIONS = [
  'Hindu',
  'Muslim',
  'Christian',
  'Sikh',
  'Buddhist',
  'Jain',
  'Spiritual',
  'Agnostic',
  'Atheist',
  'Other',
  'Prefer not to say',
];

export const SMOKING_OPTIONS = ['Non-smoker', 'Socially', 'Regularly'];
export const DRINKING_OPTIONS = ['Never', 'Socially', 'Often'];
export const PETS_OPTIONS = ['Dog lover', 'Cat lover', 'Both', 'Other pets', 'No pets'];
export const KIDS_OPTIONS = [
  'Want someday',
  "Don't want",
  'Have & want more',
  "Have & don't want more",
  'Open / unsure',
];
export const ZODIAC_OPTIONS = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
];

export const PROMPT_QUESTIONS = [
  'A perfect Sunday with me looks like…',
  'One thing you should know about my culture…',
  'My next dream destination is…',
  'The quickest way to my heart is…',
  'Two truths and a lie…',
];

// Blueprint validation constants (synchronized with firebase-blueprint.json & firestore.rules)
export const LIMITS = {
  displayNameMax: 60,
  cityMax: 60,
  countryMax: 60,
  bioMax: 320,
  statusMax: 100,
  moodMax: 24,
  messageMax: 800,
  interestsMax: 8,
  spokenLanguagesMax: 6,
  motherTongueMax: 40,
  photosMax: 6,
  occupationMax: 60,
  promptAnswerMax: 220,
  timeZoneMax: 60,
  pronunciationMax: 60,
  voiceIntroMax: 160000,
  voiceDurationMax: 30,
  planTitleMax: 80,
  planSpotMax: 80,
  safetyLocationMax: 120,
  safetyPhoneMax: 30,
  reportCommentMax: 500,
  vouchQuoteMax: 220,
  firstThreeDatesMax: 3,
  ageMin: 18,
  ageMax: 99,
  heightMin: 120,
  heightMax: 230,
};

export const ACTIVE_CHAT_CAP_FREE = 5;

export const VOUCH_RELATIONSHIPS = [
  'Best friend',
  'Sibling',
  'College mate',
  'Colleague',
  'Travel buddy',
  'Family',
] as const;

export type VouchRelationship = (typeof VOUCH_RELATIONSHIPS)[number];

export interface VouchDoc {
  id?: string;
  targetUid: string;
  targetName: string;
  authorUid: string;
  authorName: string;
  relationship: VouchRelationship;
  quote: string;
  createdAt?: unknown;
}

export const RHYTHM_STYLE_OPTIONS = ['Morning person', 'Night owl', 'Flexible'] as const;
export type RhythmStyle = (typeof RHYTHM_STYLE_OPTIONS)[number];

export const SOCIAL_ENERGY_OPTIONS = ['Cozy & quiet', 'Balanced', 'Social & lively'] as const;
export type SocialEnergy = (typeof SOCIAL_ENERGY_OPTIONS)[number];

export const PLANNING_STYLE_OPTIONS = ['Spontaneous', 'Go with flow', 'Planner'] as const;
export type PlanningStyle = (typeof PLANNING_STYLE_OPTIONS)[number];

export const FIRST_DATE_CARDS = [
  { id: 'coffee_walk', label: 'Specialty coffee walk', category: 'Chill' },
  { id: 'street_food', label: 'Street food crawl', category: 'Foodie' },
  { id: 'sunset_view', label: 'Sunset viewpoint', category: 'Scenic' },
  { id: 'indie_film', label: 'Indie film & gelato', category: 'Cozy' },
  { id: 'art_gallery', label: 'Art gallery hop', category: 'Culture' },
  { id: 'park_run', label: 'Morning park run', category: 'Active' },
  { id: 'live_music', label: 'Live acoustic / jazz', category: 'Night' },
  { id: 'bookstore', label: 'Bookstore & pastries', category: 'Cozy' },
  { id: 'cooking_night', label: 'Cook dinner together', category: 'Foodie' },
  { id: 'beach_drive', label: 'Coastal drive', category: 'Scenic' },
  { id: 'board_games', label: 'Board games cafe', category: 'Playful' },
  { id: 'rooftop', label: 'Rooftop city lights', category: 'Night' },
] as const;

export type FirstDateCardId = (typeof FIRST_DATE_CARDS)[number]['id'];

export interface DiscoveryProfile {
  id: string;
  displayName: string;
  age: number;
  city: string;
  country: string;
  continent: Continent;
  distanceKm: number;
  bio: string;
  intention: Intention;
  language: string;
  verified: boolean;
  photoUrl?: string;
  fallbackGradient: string;
  initials: string;
  interests: string[];
  dailyStatus: string;
  dailyStatusMood: string;
  gender?: string;
  occupation?: string;
  education?: string;
  religion?: string;
  heightCm?: number;
  smoking?: string;
  drinking?: string;
  pets?: string;
  kids?: string;
  zodiac?: string;
  spokenLanguages?: string[];
  motherTongue?: string;
  promptQuestion?: string;
  promptAnswer?: string;
  timeZone?: string;
  namePronunciation?: string;
  voiceIntroData?: string;
  voiceIntroDuration?: number;
  voiceIntroScript?: string;
  travelCity?: string;
  travelCountry?: string;
  travelContinent?: Continent | '';
  travelStartDate?: string;
  travelEndDate?: string;
  fastResponder?: boolean;
  firstThreeDates?: string[];
  rhythmStyle?: RhythmStyle | '';
  socialEnergy?: SocialEnergy | '';
  planningStyle?: PlanningStyle | '';
  /** Polar angle in degrees for stylized radar map */
  radarAngle: number;
  /** Normalized radius (0.18 - 0.88) for local/global radar */
  radarRadius: number;
  /** True if this profile has already liked the current user */
  likedYou?: boolean;
  /** True if liking this profile triggers an instant match */
  reciprocalLike?: boolean;
  isRealUser?: boolean;
  openingLine?: string;
}

export interface PublicProfileDoc {
  userId: string;
  displayName: string;
  age: number;
  city: string;
  country: string;
  continent: Continent;
  bio: string;
  intention: Intention;
  language: string;
  verified: boolean;
  photoUrl: string;
  photos?: string[];
  interests: string[];
  dailyStatus: string;
  dailyStatusMood: string;
  isPublic: boolean;
  gender?: string;
  interestedIn?: InterestedIn;
  occupation?: string;
  education?: string;
  religion?: string;
  heightCm?: number;
  smoking?: string;
  drinking?: string;
  pets?: string;
  kids?: string;
  zodiac?: string;
  spokenLanguages?: string[];
  motherTongue?: string;
  promptQuestion?: string;
  promptAnswer?: string;
  timeZone?: string;
  namePronunciation?: string;
  voiceIntroData?: string;
  voiceIntroDuration?: number;
  travelCity?: string;
  travelCountry?: string;
  travelContinent?: Continent | '';
  travelStartDate?: string;
  travelEndDate?: string;
  fastResponder?: boolean;
  firstThreeDates?: string[];
  rhythmStyle?: RhythmStyle | '';
  socialEnergy?: SocialEnergy | '';
  planningStyle?: PlanningStyle | '';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateAccountDoc {
  userId: string;
  email: string;
  preferredLanguage: string;
  firstPurchaseUsed: boolean;
  likesRemaining: number;
  boostsRemaining: number;
  revealsRemaining: number;
  goldTier: GoldTier;
  goldExpiresAt: string;
  worldwidePassActive: boolean;
  boostActiveUntil: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyStatusDoc {
  userId: string;
  displayName: string;
  city: string;
  statusText: string;
  mood: string;
  photoUrl: string;
  isActive: boolean;
  updatedAt?: unknown;
}

export interface MatchDoc {
  matchId: string;
  participants: [string, string];
  partnerId: string;
  partnerName: string;
  partnerCity: string;
  partnerCountry: string;
  partnerLanguage: string;
  partnerPhotoUrl: string;
  lastMessage: string;
  lastMessageAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessageDoc {
  id?: string;
  authorUid: string;
  senderRole: 'me' | 'partner';
  originalText: string;
  originalLang: string;
  translatedText: string;
  translatedLang: string;
  createdAt?: unknown;
}

export interface PurchaseDoc {
  id?: string;
  userId: string;
  itemId: string;
  itemLabel: string;
  category: 'gold' | 'pass' | 'addon';
  basePriceInr: number;
  discountInr: number;
  finalPriceInr: number;
  currency?: CurrencyCode;
  baseAmount?: number;
  discountAmount?: number;
  finalAmount?: number;
  firstPurchaseApplied: boolean;
  paymentMethod?: string;
  paymentProvider?: 'razorpay' | 'razorpay_sandbox';
  paymentRef?: string;
  orderRef?: string;
  createdAt?: unknown;
}

export interface StoreProduct {
  id: string;
  label: string;
  subtitle: string;
  category: 'gold' | 'pass' | 'addon';
  basePriceInr: number;
  basePriceUsd: number;
  cadence?: string;
  offerTag?: string;
  eligibilityNote?: string;
  goldTier?: GoldTier;
  likesGrant?: number;
  boostsGrant?: number;
  revealsGrant?: number;
  grantsWorldwidePass?: boolean;
  perks: string[];
}

export type VerificationStatus = 'pending' | 'verified' | 'rejected';

export interface VerificationAiResult {
  status: VerificationStatus;
  confidence: number;
  passportValid: boolean;
  selfieValid: boolean;
  faceMatch: boolean;
  detailsMatch: boolean;
  extractedName: string;
  extractedCountry: string;
  extractedAge: string;
  extractedLast4: string;
  summary: string;
  issues: string[];
}

export interface VerificationRequestDoc {
  userId: string;
  status: VerificationStatus;
  documentType: 'passport';
  selfieSubmitted: boolean;
  passportSubmitted: boolean;
  selfieFileName: string;
  passportFileName: string;
  passportLast4: string;
  aiStatus?: VerificationStatus;
  aiConfidence?: number;
  aiSummary?: string;
  aiPassportValid?: boolean;
  aiSelfieValid?: boolean;
  aiFaceMatch?: boolean;
  aiDetailsMatch?: boolean;
  aiExtractedName?: string;
  aiExtractedCountry?: string;
  aiExtractedAge?: string;
  submittedAt?: unknown;
  updatedAt?: unknown;
}

export const REPORT_REASONS = [
  'Fake profile / Catfish',
  'Harassment or abuse',
  'Inappropriate photos or content',
  'Scam or spam',
  'Underage concern',
  'Other',
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportStatus = 'open' | 'reviewed' | 'dismissed';

export interface ReportDoc {
  id?: string;
  reporterUid: string;
  reporterName: string;
  reportedUid: string;
  reportedName: string;
  reason: ReportReason;
  comment: string;
  status: ReportStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LivePlanDoc {
  userId: string;
  displayName: string;
  city: string;
  country: string;
  title: string;
  spot: string;
  category: LivePlanCategory;
  startsInLabel: string;
  expiresAt: string;
  photoUrl: string;
  radarAngle: number;
  radarRadius: number;
  isActive: boolean;
  isCurated?: boolean;
  updatedAt?: unknown;
}

export type SafetyCheckInStatus = 'active' | 'safe' | 'alert';

export interface SafetyCheckInDoc {
  userId: string;
  matchName: string;
  location: string;
  contactName: string;
  contactPhone: string;
  checkInAt: string;
  status: SafetyCheckInStatus;
  updatedAt?: unknown;
}

export interface CulturalContextResult {
  tone: string;
  nuance: string;
  literalMeaning: string;
  replyTip: string;
}

export type MiniGameType = 'two_truths' | 'would_you_rather' | 'first_date';

export interface GameCardPayload {
  type: MiniGameType;
  title: string;
  items?: string[];
  lieIndex?: number;
  question?: string;
  optionA?: string;
  optionB?: string;
  dateVibe?: string;
  dateTime?: string;
  dateSpot?: string;
  city?: string;
}

export type SpeedChatStatus = 'waiting' | 'pending' | 'active' | 'ended';

export const SPEED_CHAT_RANGES_KM = [5, 10, 15, 20] as const;
export type SpeedChatRangeKm = (typeof SPEED_CHAT_RANGES_KM)[number];

export interface SpeedChatSessionDoc {
  sessionId: string;
  hostUid: string;
  hostName: string;
  hostCity: string;
  hostCountry: string;
  hostPhotoUrl: string;
  hostLanguage: string;
  hostInterests: string[];
  hostVoiceIntroData: string;
  hostVoiceIntroDuration: number;
  hostLat: number;
  hostLng: number;
  mood: string;
  status: SpeedChatStatus;
  guestUid: string;
  guestName: string;
  guestCity: string;
  guestCountry: string;
  guestPhotoUrl: string;
  guestLanguage: string;
  guestInterests: string[];
  participants: string[];
  revealedBy: string[];
  likedBy: string[];
  endsAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SpeedChatMessageDoc {
  id?: string;
  authorUid: string;
  text: string;
  language: string;
  createdAt?: unknown;
}

