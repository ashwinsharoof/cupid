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
  | 'monthly_999';

export type AppView = 'discover' | 'map' | 'likes' | 'chat' | 'store' | 'profile';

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
  ageMin: 18,
  ageMax: 99,
  heightMin: 120,
  heightMax: 230,
};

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

export interface VerificationRequestDoc {
  userId: string;
  status: VerificationStatus;
  documentType: 'passport';
  selfieSubmitted: boolean;
  passportSubmitted: boolean;
  selfieFileName: string;
  passportFileName: string;
  passportLast4: string;
  submittedAt?: unknown;
  updatedAt?: unknown;
}

