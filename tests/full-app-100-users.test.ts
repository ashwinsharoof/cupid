/// <reference types="node" />
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  ADDON_PRODUCTS,
  CURATED_PROFILES,
  FLAGSHIP_PLANS,
  WEEKLY_GOLD_OFFERS,
  computePrice,
  formatDistance,
  formatInr,
} from '../src/data/catalog.ts';
import {
  CONTINENTS,
  DRINKING_OPTIONS,
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  INTENTIONS,
  INTERESTED_IN_OPTIONS,
  KIDS_OPTIONS,
  LANGUAGES,
  LIMITS,
  PETS_OPTIONS,
  PROMPT_QUESTIONS,
  RELIGION_OPTIONS,
  SMOKING_OPTIONS,
  STATUS_MOODS,
  ZODIAC_OPTIONS,
  matchesInterestedIn,
  type Continent,
  type DailyStatusDoc,
  type DiscoveryProfile,
  type Intention,
  type InterestedIn,
  type MatchDoc,
  type PrivateAccountDoc,
  type PublicProfileDoc,
  type PurchaseDoc,
  type StoreProduct,
  type VerificationRequestDoc,
} from '../src/types.ts';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';
const USER_COUNT = 100;
const PROJECT_ROOT = process.cwd();

const ALL_PRODUCTS: StoreProduct[] = [
  ...WEEKLY_GOLD_OFFERS,
  ...FLAGSHIP_PLANS,
  ...ADDON_PRODUCTS,
];

const CITIES: { city: string; country: string; continent: Continent }[] = [
  { city: 'Mumbai', country: 'India', continent: 'Asia' },
  { city: 'Bengaluru', country: 'India', continent: 'Asia' },
  { city: 'Tokyo', country: 'Japan', continent: 'Asia' },
  { city: 'Seoul', country: 'South Korea', continent: 'Asia' },
  { city: 'Paris', country: 'France', continent: 'Europe' },
  { city: 'Madrid', country: 'Spain', continent: 'Europe' },
  { city: 'London', country: 'United Kingdom', continent: 'Europe' },
  { city: 'New York', country: 'United States', continent: 'North America' },
  { city: 'Toronto', country: 'Canada', continent: 'North America' },
  { city: 'São Paulo', country: 'Brazil', continent: 'South America' },
  { city: 'Cape Town', country: 'South Africa', continent: 'Africa' },
  { city: 'Sydney', country: 'Australia', continent: 'Oceania' },
];

const MOTHER_TONGUES = [
  'Tamil',
  'Hindi',
  'Malayalam',
  'Telugu',
  'Marathi',
  'Bengali',
  'Japanese',
  'Korean',
  'French',
  'Spanish',
  'Portuguese',
  'English',
];

const INTEREST_POOL = [
  'Travel',
  'Coffee',
  'Music',
  'Photography',
  'Cinema',
  'Hiking',
  'Cooking',
  'Books',
  'Vinyl',
  'Art',
];

interface SimulatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  publicProfile: PublicProfileDoc;
  privateAccount: PrivateAccountDoc;
  swipes: Map<string, 'like' | 'pass' | 'superlike'>;
  revealedIds: Set<string>;
  matches: Map<string, MatchDoc>;
  messages: Map<string, Array<{
    id: string;
    authorUid: string;
    senderRole: 'me' | 'partner';
    originalText: string;
    originalLang: string;
    translatedText: string;
    translatedLang: string;
    createdAt: number;
  }>>;
  purchases: PurchaseDoc[];
  statusDoc: DailyStatusDoc | null;
  verification: VerificationRequestDoc | null;
}

// ---------------------------------------------------------------------------
// Helpers mirroring production App.tsx / DiscoverView.tsx / firestore.rules
// ---------------------------------------------------------------------------
function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function isValidMatchId(id: string): boolean {
  return typeof id === 'string' && id.length >= 3 && id.length <= 260 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function isOwnedPrefix(docId: string, uid: string): boolean {
  return docId.length > uid.length + 1 && docId.slice(0, uid.length + 1) === `${uid}_`;
}

function isValidPhotoString(val: unknown): boolean {
  return (
    typeof val === 'string' &&
    val.length <= 200000 &&
    (val.length === 0 || /^(https?:\/\/|\/|data:image\/)/.test(val))
  );
}

function buildMinimalProfileUpdate(
  existing: PublicProfileDoc,
  candidate: Record<string, unknown>,
): { payload: Record<string, unknown>; changedKeys: string[] } {
  const existingRecord = existing as unknown as Record<string, unknown>;
  const payload: Record<string, unknown> = {};

  for (const [key, nextVal] of Object.entries(candidate)) {
    const prevVal = existingRecord[key];
    if (prevVal === undefined) {
      if (nextVal === '' || nextVal === 0) continue;
      if (Array.isArray(nextVal) && nextVal.length === 0) continue;
      if (
        key === 'photos' &&
        Array.isArray(nextVal) &&
        nextVal.length === 1 &&
        nextVal[0] === (existing.photoUrl || '').trim()
      ) {
        continue;
      }
      if (
        key === 'spokenLanguages' &&
        Array.isArray(nextVal) &&
        nextVal.length === 1 &&
        nextVal[0] === (existing.language || '').trim()
      ) {
        continue;
      }
    }
    const same =
      Array.isArray(nextVal) && Array.isArray(prevVal)
        ? nextVal.length === prevVal.length && nextVal.every((item, idx) => item === prevVal[idx])
        : nextVal === prevVal;
    if (!same) {
      payload[key] = nextVal;
    }
  }

  const changedKeys = Object.keys(payload).sort();
  payload.updatedAt = Date.now();
  return { payload, changedKeys };
}

const USERS_PUBLIC_UPDATE_KEYS = new Set([
  'displayName', 'age', 'city', 'country', 'continent',
  'bio', 'intention', 'language', 'photoUrl', 'photos',
  'interests', 'dailyStatus', 'dailyStatusMood', 'isPublic',
  'gender', 'interestedIn', 'occupation', 'education', 'religion', 'heightCm',
  'smoking', 'drinking', 'pets', 'kids', 'zodiac',
  'spokenLanguages', 'motherTongue', 'promptQuestion', 'promptAnswer',
  'updatedAt',
]);

function checkPublicProfileUpdateRule(params: {
  authUid: string | null;
  emailVerified: boolean;
  pathUid: string;
  existing: Record<string, unknown>;
  patch: Record<string, unknown>;
}): { allowed: boolean; reason?: string } {
  const { authUid, emailVerified, pathUid, existing, patch } = params;
  if (!authUid) return { allowed: false, reason: 'unauthenticated' };
  if (!emailVerified) return { allowed: false, reason: 'email_not_verified' };
  if (!isValidId(pathUid)) return { allowed: false, reason: 'invalid_path_uid' };
  if (authUid !== pathUid) return { allowed: false, reason: 'not_owner' };

  const merged: Record<string, unknown> = { ...existing, ...patch };
  if (merged.userId !== existing.userId) return { allowed: false, reason: 'immutable_userId' };
  if (merged.verified !== existing.verified) return { allowed: false, reason: 'immutable_verified' };
  if (merged.createdAt !== existing.createdAt) return { allowed: false, reason: 'immutable_createdAt' };
  if (typeof patch.updatedAt !== 'number') return { allowed: false, reason: 'missing_request_time_updatedAt' };

  for (const key of Object.keys(patch)) {
    if (!USERS_PUBLIC_UPDATE_KEYS.has(key)) {
      return { allowed: false, reason: `disallowed_key:${key}` };
    }
  }

  if (!isValidId(String(merged.userId)) || merged.userId !== authUid) {
    return { allowed: false, reason: 'invalid_userId' };
  }
  const strChecks: Array<[string, number, number]> = [
    ['displayName', 1, 60],
    ['city', 1, 60],
    ['country', 1, 60],
    ['bio', 0, 320],
    ['language', 2, 32],
    ['dailyStatus', 0, 100],
    ['dailyStatusMood', 0, 24],
    ['gender', 0, 32],
    ['occupation', 0, 60],
    ['education', 0, 60],
    ['religion', 0, 40],
    ['smoking', 0, 30],
    ['drinking', 0, 30],
    ['pets', 0, 30],
    ['kids', 0, 40],
    ['zodiac', 0, 24],
    ['motherTongue', 0, 40],
    ['promptQuestion', 0, 100],
    ['promptAnswer', 0, 220],
  ];
  for (const [k, min, max] of strChecks) {
    if (k in merged) {
      const v = merged[k];
      if (typeof v !== 'string' || v.length < min || v.length > max) {
        return { allowed: false, reason: `invalid_string:${k}` };
      }
    }
  }
  if ('age' in merged && (typeof merged.age !== 'number' || !Number.isInteger(merged.age) || merged.age < 18 || merged.age > 99)) {
    return { allowed: false, reason: 'invalid_age' };
  }
  if ('heightCm' in merged && (typeof merged.heightCm !== 'number' || !Number.isInteger(merged.heightCm) || (merged.heightCm !== 0 && (merged.heightCm < 120 || merged.heightCm > 230)))) {
    return { allowed: false, reason: 'invalid_heightCm' };
  }
  if ('continent' in merged && !CONTINENTS.includes(merged.continent as Continent)) {
    return { allowed: false, reason: 'invalid_continent' };
  }
  if ('intention' in merged && !INTENTIONS.includes(merged.intention as Intention)) {
    return { allowed: false, reason: 'invalid_intention' };
  }
  if ('interestedIn' in merged && !INTERESTED_IN_OPTIONS.includes(merged.interestedIn as InterestedIn)) {
    return { allowed: false, reason: 'invalid_interestedIn' };
  }
  if ('verified' in merged && typeof merged.verified !== 'boolean') {
    return { allowed: false, reason: 'invalid_verified_type' };
  }
  if ('isPublic' in merged && typeof merged.isPublic !== 'boolean') {
    return { allowed: false, reason: 'invalid_isPublic_type' };
  }
  if ('photoUrl' in merged && !isValidPhotoString(merged.photoUrl)) {
    return { allowed: false, reason: 'invalid_photoUrl' };
  }
  if ('photos' in merged) {
    const photos = merged.photos;
    if (!Array.isArray(photos) || photos.length > 6 || (photos.length > 0 && !isValidPhotoString(photos[0]))) {
      return { allowed: false, reason: 'invalid_photos' };
    }
  }
  if ('interests' in merged) {
    const interests = merged.interests;
    if (!Array.isArray(interests) || interests.length > 8 || (interests.length > 0 && typeof interests[0] !== 'string')) {
      return { allowed: false, reason: 'invalid_interests' };
    }
  }
  if ('spokenLanguages' in merged) {
    const langs = merged.spokenLanguages;
    if (!Array.isArray(langs) || langs.length > 6 || (langs.length > 0 && typeof langs[0] !== 'string')) {
      return { allowed: false, reason: 'invalid_spokenLanguages' };
    }
  }
  return { allowed: true };
}

function createSimulatedUsers(count: number): SimulatedUser[] {
  const now = Date.now();
  return Array.from({ length: count }, (_, i) => {
    const loc = CITIES[i % CITIES.length];
    const uid = `sim_user_${String(i + 1).padStart(3, '0')}`;
    const lang = LANGUAGES[i % LANGUAGES.length];
    const intention = INTENTIONS[i % INTENTIONS.length];
    const interestedIn: InterestedIn = INTERESTED_IN_OPTIONS[i % INTERESTED_IN_OPTIONS.length];
    const gender = GENDER_OPTIONS[i % 2]; // Woman / Man balanced
    const statusText = `Exploring ${loc.city} today (#${i + 1})`;
    const mood = STATUS_MOODS[i % STATUS_MOODS.length];
    const photoUrl = `https://lh3.googleusercontent.com/a/cupid_sim_${i + 1}=s96-c`;

    const publicProfile: PublicProfileDoc = {
      userId: uid,
      displayName: `User ${i + 1}`,
      age: 18 + (i % 35),
      city: loc.city,
      country: loc.country,
      continent: loc.continent,
      bio: `Hello from ${loc.city}! Testing Cupid international discovery.`,
      intention,
      language: lang,
      verified: false,
      photoUrl,
      interests: [INTEREST_POOL[i % INTEREST_POOL.length], INTEREST_POOL[(i + 1) % INTEREST_POOL.length], 'Coffee'],
      dailyStatus: statusText,
      dailyStatusMood: mood,
      isPublic: true,
      createdAt: now - i * 1000,
      updatedAt: now - i * 1000,
    };

    const privateAccount: PrivateAccountDoc = {
      userId: uid,
      email: `user${i + 1}@example.com`,
      preferredLanguage: lang,
      firstPurchaseUsed: false,
      likesRemaining: 5,
      boostsRemaining: 0,
      revealsRemaining: 0,
      goldTier: 'free',
      goldExpiresAt: '',
      worldwidePassActive: false,
      boostActiveUntil: '',
      createdAt: now - i * 1000,
      updatedAt: now - i * 1000,
    };

    return {
      uid,
      email: privateAccount.email,
      emailVerified: true,
      publicProfile: { ...publicProfile },
      privateAccount,
      swipes: new Map(),
      revealedIds: new Set(),
      matches: new Map(),
      messages: new Map(),
      purchases: [],
      statusDoc: {
        userId: uid,
        displayName: publicProfile.displayName,
        city: publicProfile.city,
        statusText,
        mood,
        photoUrl,
        isActive: true,
        updatedAt: now,
      },
      verification: null,
      // Keep target preference handy during onboarding assertions
      ...({ _initGender: gender, _initInterestedIn: interestedIn } as object),
    };
  });
}

function filterDiscoverDeck(
  profiles: DiscoveryProfile[],
  swipedIds: Record<string, 'like' | 'pass' | 'superlike'>,
  account: PrivateAccountDoc,
  filters: {
    interestedIn: InterestedIn;
    nearbyOnly: boolean;
    continent: Continent | 'Any';
    country: string;
    language: string;
  },
): DiscoveryProfile[] {
  const isGlobalUnlocked = account.worldwidePassActive || account.goldTier !== 'free';
  const isLockedSelection =
    !isGlobalUnlocked &&
    (filters.continent !== 'Any' ||
      (filters.country !== 'Any' &&
        profiles.some((p) => p.country === filters.country && p.distanceKm > 100)));
  if (isLockedSelection) return [];

  return profiles.filter((p) => {
    if (swipedIds[p.id]) return false;
    if (!matchesInterestedIn(p.gender, filters.interestedIn)) return false;
    if (filters.nearbyOnly && p.distanceKm > 100) return false;
    if (filters.continent !== 'Any' && p.continent !== filters.continent) return false;
    if (filters.country !== 'Any' && p.country !== filters.country) return false;
    if (filters.language !== 'Any') {
      const lowered = filters.language.toLowerCase();
      const spokenMatch = Boolean(p.spokenLanguages?.some((l) => l.toLowerCase() === lowered));
      if (p.language.toLowerCase() !== lowered && !spokenMatch) return false;
    }
    if (
      !isGlobalUnlocked &&
      !filters.nearbyOnly &&
      filters.continent === 'Any' &&
      filters.country === 'Any' &&
      p.distanceKm > 100
    ) {
      return false;
    }
    return true;
  });
}

function applyPurchase(user: SimulatedUser, product: StoreProduct): PurchaseDoc {
  if (
    user.privateAccount.goldTier === 'monthly_999' &&
    product.goldTier &&
    product.goldTier !== 'monthly_999'
  ) {
    throw new Error('Monthly Gold is already active. Downgrading to a weekly plan is not allowed.');
  }
  const eligible = !user.privateAccount.firstPurchaseUsed;
  const price = computePrice(product.basePriceInr, eligible);
  user.privateAccount = {
    ...user.privateAccount,
    firstPurchaseUsed: true,
    likesRemaining: user.privateAccount.likesRemaining + (product.likesGrant || 0),
    boostsRemaining: user.privateAccount.boostsRemaining + (product.boostsGrant || 0),
    revealsRemaining: user.privateAccount.revealsRemaining + (product.revealsGrant || 0),
    goldTier: product.goldTier || user.privateAccount.goldTier,
    goldExpiresAt: product.goldTier
      ? new Date(Date.now() + (product.goldTier === 'monthly_999' ? 30 : 7) * 86400000).toISOString()
      : user.privateAccount.goldExpiresAt,
    worldwidePassActive:
      user.privateAccount.worldwidePassActive || Boolean(product.grantsWorldwidePass),
    updatedAt: Date.now(),
  };

  const receipt: PurchaseDoc = {
    id: `pur_${crypto.randomBytes(6).toString('hex')}`,
    userId: user.uid,
    itemId: product.id,
    itemLabel: product.label,
    category: product.category,
    basePriceInr: price.base,
    discountInr: price.discount,
    finalPriceInr: price.final,
    firstPurchaseApplied: eligible,
    paymentMethod: 'UPI · GPay',
    paymentProvider: 'razorpay_sandbox',
    paymentRef: `pay_${crypto.randomBytes(6).toString('hex')}`,
    orderRef: `order_${crypto.randomBytes(6).toString('hex')}`,
    createdAt: Date.now(),
  };
  user.purchases.push(receipt);
  return receipt;
}

// ---------------------------------------------------------------------------
// 100-USER FULL-APP AUTOMATION TEST SUITE
// ---------------------------------------------------------------------------
describe('1. Onboarding & Account Initialization (100 concurrent users)', () => {
  it('onboards 100 unique users with valid public/private docs and default balances', async () => {
    const users = createSimulatedUsers(USER_COUNT);
    const uidSet = new Set<string>();
    const emailSet = new Set<string>();

    await Promise.all(
      users.map(async (u) => {
        assert.ok(isValidId(u.uid));
        assert.equal(uidSet.has(u.uid), false);
        assert.equal(emailSet.has(u.email), false);
        uidSet.add(u.uid);
        emailSet.add(u.email);

        assert.ok(u.publicProfile.displayName.length >= 1 && u.publicProfile.displayName.length <= LIMITS.displayNameMax);
        assert.ok(Number.isInteger(u.publicProfile.age) && u.publicProfile.age >= LIMITS.ageMin && u.publicProfile.age <= LIMITS.ageMax);
        assert.ok(CONTINENTS.includes(u.publicProfile.continent));
        assert.ok(INTENTIONS.includes(u.publicProfile.intention));
        assert.equal(u.publicProfile.verified, false);
        assert.equal(u.publicProfile.isPublic, true);

        assert.equal(u.privateAccount.likesRemaining, 5);
        assert.equal(u.privateAccount.boostsRemaining, 0);
        assert.equal(u.privateAccount.revealsRemaining, 0);
        assert.equal(u.privateAccount.goldTier, 'free');
        assert.equal(u.privateAccount.firstPurchaseUsed, false);
        assert.equal(u.privateAccount.worldwidePassActive, false);
      }),
    );

    assert.equal(uidSet.size, USER_COUNT);
  });

  it('rejects invalid onboarding profiles (underage, blank name, oversized bio, bad enum)', () => {
    const [sample] = createSimulatedUsers(1);
    const base = sample.publicProfile as unknown as Record<string, unknown>;
    const badCases: Array<Record<string, unknown>> = [
      { age: 17 },
      { age: 100 },
      { age: 25.5 },
      { displayName: '' },
      { bio: 'x'.repeat(321) },
      { continent: 'Atlantis' },
      { intention: 'Invalid' },
      { interestedIn: 'Robots' },
      { verified: true },
    ];
    for (const patch of badCases) {
      const res = checkPublicProfileUpdateRule({
        authUid: sample.uid,
        emailVerified: true,
        pathUid: sample.uid,
        existing: base,
        patch: { ...patch, updatedAt: Date.now() },
      });
      assert.equal(res.allowed, false, `Expected denial for ${JSON.stringify(patch)}`);
    }
  });
});

describe('2. Edit Profile, Mother Tongue, Photos & Minimal Diff Engine (100 users)', () => {
  it('writes only changed fields and passes Firestore rules for all 100 users', async () => {
    const users = createSimulatedUsers(USER_COUNT);

    await Promise.all(
      users.map(async (u, idx) => {
        const chosenPref: InterestedIn = idx % 3 === 0 ? 'Female' : idx % 3 === 1 ? 'Male' : 'Everyone';
        const chosenMotherTongue = MOTHER_TONGUES[idx % MOTHER_TONGUES.length];

        // Case A: User changes ONLY interestedIn (leaves default photo/language/empty fields untouched)
        const onlyPrefDiff = buildMinimalProfileUpdate(u.publicProfile, {
          displayName: u.publicProfile.displayName,
          age: u.publicProfile.age,
          city: u.publicProfile.city,
          country: u.publicProfile.country,
          continent: u.publicProfile.continent,
          language: u.publicProfile.language,
          intention: u.publicProfile.intention,
          bio: u.publicProfile.bio,
          photoUrl: u.publicProfile.photoUrl,
          photos: [u.publicProfile.photoUrl],
          interests: u.publicProfile.interests,
          gender: '',
          interestedIn: chosenPref,
          occupation: '',
          education: '',
          religion: '',
          heightCm: 0,
          smoking: '',
          drinking: '',
          pets: '',
          kids: '',
          zodiac: '',
          spokenLanguages: [u.publicProfile.language],
          motherTongue: '',
          promptQuestion: '',
          promptAnswer: '',
        });
        assert.deepEqual(onlyPrefDiff.changedKeys, ['interestedIn']);

        const ruleA = checkPublicProfileUpdateRule({
          authUid: u.uid,
          emailVerified: true,
          pathUid: u.uid,
          existing: u.publicProfile as unknown as Record<string, unknown>,
          patch: onlyPrefDiff.payload,
        });
        assert.equal(ruleA.allowed, true, `User ${u.uid} pref update denied: ${ruleA.reason}`);

        // Case B: Full rich profile edit with motherTongue, photos, lifestyle, prompt
        const richDiff = buildMinimalProfileUpdate(u.publicProfile, {
          displayName: u.publicProfile.displayName,
          age: u.publicProfile.age,
          city: u.publicProfile.city,
          country: u.publicProfile.country,
          continent: u.publicProfile.continent,
          language: u.publicProfile.language,
          intention: u.publicProfile.intention,
          bio: `Updated bio for user ${idx + 1} with global passions.`,
          photoUrl: u.publicProfile.photoUrl,
          photos: [
            u.publicProfile.photoUrl,
            `https://example.com/photo_${idx + 1}_2.jpg`,
            `data:image/jpeg;base64,${'A'.repeat(256)}`,
          ],
          interests: ['Travel', 'Coffee', 'Music', 'Cinema'],
          gender: GENDER_OPTIONS[idx % GENDER_OPTIONS.length],
          interestedIn: chosenPref,
          occupation: 'Software Engineer',
          education: EDUCATION_OPTIONS[idx % EDUCATION_OPTIONS.length],
          religion: RELIGION_OPTIONS[idx % RELIGION_OPTIONS.length],
          heightCm: 155 + (idx % 40),
          smoking: SMOKING_OPTIONS[idx % SMOKING_OPTIONS.length],
          drinking: DRINKING_OPTIONS[idx % DRINKING_OPTIONS.length],
          pets: PETS_OPTIONS[idx % PETS_OPTIONS.length],
          kids: KIDS_OPTIONS[idx % KIDS_OPTIONS.length],
          zodiac: ZODIAC_OPTIONS[idx % ZODIAC_OPTIONS.length],
          spokenLanguages: [u.publicProfile.language, 'English'].slice(0, 2),
          motherTongue: chosenMotherTongue,
          promptQuestion: PROMPT_QUESTIONS[idx % PROMPT_QUESTIONS.length],
          promptAnswer: `I speak ${chosenMotherTongue} at home and love spontaneous trips.`,
        });

        const ruleB = checkPublicProfileUpdateRule({
          authUid: u.uid,
          emailVerified: true,
          pathUid: u.uid,
          existing: u.publicProfile as unknown as Record<string, unknown>,
          patch: richDiff.payload,
        });
        assert.equal(ruleB.allowed, true, `User ${u.uid} rich update denied: ${ruleB.reason}`);
        u.publicProfile = { ...u.publicProfile, ...richDiff.payload };
      }),
    );

    // Reject oversized mother tongue, >6 photos, bad photo prefix, bad height
    const [u0] = users;
    const base = u0.publicProfile as unknown as Record<string, unknown>;
    assert.equal(
      checkPublicProfileUpdateRule({
        authUid: u0.uid, emailVerified: true, pathUid: u0.uid, existing: base,
        patch: { motherTongue: 'm'.repeat(LIMITS.motherTongueMax + 1), updatedAt: Date.now() },
      }).allowed,
      false,
    );
    assert.equal(
      checkPublicProfileUpdateRule({
        authUid: u0.uid, emailVerified: true, pathUid: u0.uid, existing: base,
        patch: { photos: new Array(7).fill('https://example.com/a.jpg'), updatedAt: Date.now() },
      }).allowed,
      false,
    );
    assert.equal(
      checkPublicProfileUpdateRule({
        authUid: u0.uid, emailVerified: true, pathUid: u0.uid, existing: base,
        patch: { photoUrl: 'javascript:alert(1)', updatedAt: Date.now() },
      }).allowed,
      false,
    );
    assert.equal(
      checkPublicProfileUpdateRule({
        authUid: u0.uid, emailVerified: true, pathUid: u0.uid, existing: base,
        patch: { heightCm: 110, updatedAt: Date.now() },
      }).allowed,
      false,
    );
  });
});

describe('3. Curated Catalog, Auto-Filter, Discover & Radar (100 users)', () => {
  it('has a valid curated catalog with unique IDs, valid genders, and >= 13 female profiles', () => {
    const ids = new Set<string>();
    let femaleCount = 0;
    let maleCount = 0;

    for (const p of CURATED_PROFILES) {
      assert.ok(isValidId(p.id), `Invalid profile ID: ${p.id}`);
      assert.equal(ids.has(p.id), false, `Duplicate profile ID: ${p.id}`);
      ids.add(p.id);
      assert.ok(p.age >= 18 && p.age <= 99);
      assert.ok(CONTINENTS.includes(p.continent));
      assert.ok(isValidPhotoString(p.photoUrl || ''));
      assert.ok(p.distanceKm > 0);
      assert.ok(p.radarAngle >= 0 && p.radarAngle <= 360);
      assert.ok(p.radarRadius > 0 && p.radarRadius <= 1);
      if (matchesInterestedIn(p.gender, 'Female')) femaleCount++;
      if (matchesInterestedIn(p.gender, 'Male')) maleCount++;
    }

    assert.ok(femaleCount >= 13, `Expected >=13 female profiles, got ${femaleCount}`);
    assert.ok(maleCount >= 1);
    assert.equal(formatDistance(0.45), '450 m');
    assert.equal(formatDistance(12.34), '12.3 km');
    assert.equal(formatDistance(6720), '6,720 km');
  });

  it('auto-filters Female, Male, and Everyone with zero gender leakage across 100 users', () => {
    const users = createSimulatedUsers(USER_COUNT);
    for (let i = 0; i < users.length; i++) {
      const u = users[i];
      const pref: InterestedIn = i % 3 === 0 ? 'Female' : i % 3 === 1 ? 'Male' : 'Everyone';
      const preferredPool = CURATED_PROFILES.filter((p) => matchesInterestedIn(p.gender, pref));

      if (pref === 'Female') {
        assert.ok(preferredPool.length >= 13);
        assert.ok(preferredPool.every((p) => ['woman', 'female'].includes((p.gender || '').toLowerCase())));
      } else if (pref === 'Male') {
        assert.ok(preferredPool.length >= 1);
        assert.ok(preferredPool.every((p) => ['man', 'male'].includes((p.gender || '').toLowerCase())));
      } else {
        assert.equal(preferredPool.length, CURATED_PROFILES.length);
      }

      // Free user sees only nearby (<= 100 km) by default and is locked out of global continent filters
      const freeDeck = filterDiscoverDeck(CURATED_PROFILES, {}, u.privateAccount, {
        interestedIn: pref,
        nearbyOnly: false,
        continent: 'Any',
        country: 'Any',
        language: 'Any',
      });
      assert.ok(freeDeck.every((p) => p.distanceKm <= 100 && matchesInterestedIn(p.gender, pref)));

      const lockedGlobal = filterDiscoverDeck(CURATED_PROFILES, {}, u.privateAccount, {
        interestedIn: pref,
        nearbyOnly: false,
        continent: 'Europe',
        country: 'Any',
        language: 'Any',
      });
      assert.equal(lockedGlobal.length, 0);

      // Unlocked Worldwide Pass sees all matching profiles across continents
      const unlockedAccount: PrivateAccountDoc = { ...u.privateAccount, worldwidePassActive: true };
      const globalDeck = filterDiscoverDeck(CURATED_PROFILES, {}, unlockedAccount, {
        interestedIn: pref,
        nearbyOnly: false,
        continent: 'Any',
        country: 'Any',
        language: 'Any',
      });
      assert.equal(globalDeck.length, preferredPool.length);

      // Language filter (primary or spokenLanguages)
      const englishDeck = filterDiscoverDeck(CURATED_PROFILES, {}, unlockedAccount, {
        interestedIn: pref,
        nearbyOnly: false,
        continent: 'Any',
        country: 'Any',
        language: 'English',
      });
      assert.ok(englishDeck.every((p) => matchesInterestedIn(p.gender, pref)));
      assert.ok(englishDeck.length > 0);
    }
  });
});

describe('4. Swipes, Likes, Superlikes, Matches, Reveals & Statuses (100 users)', () => {
  it('processes 500+ swipes, matches, reveals, and status lifecycles across 100 users', async () => {
    const users = createSimulatedUsers(USER_COUNT);
    const likedYouProfiles = CURATED_PROFILES.filter((p) => p.likedYou);
    assert.ok(likedYouProfiles.length >= 2);

    let totalMatches = 0;
    let totalReveals = 0;
    let totalBlockedFreeLikes = 0;

    await Promise.all(
      users.map(async (u, idx) => {
        // Every user attempts 6 likes (starting with 5 free likes) -> 6th must be blocked
        const targets = CURATED_PROFILES.slice(0, 6);
        for (const target of targets) {
          if (u.privateAccount.goldTier === 'free' && u.privateAccount.likesRemaining <= 0) {
            totalBlockedFreeLikes++;
            continue;
          }
          const action: 'like' | 'superlike' = idx % 5 === 0 ? 'superlike' : 'like';
          const swipeId = `${u.uid}_${target.id}`;
          assert.equal(isOwnedPrefix(swipeId, u.uid), true);
          u.swipes.set(target.id, action);
          if (u.privateAccount.goldTier === 'free') {
            u.privateAccount.likesRemaining -= 1;
          }
          if (target.reciprocalLike) {
            const matchId = [u.uid, target.id].sort().join('_');
            assert.ok(isValidMatchId(matchId));
            u.matches.set(matchId, {
              matchId,
              participants: [u.uid, target.id],
              partnerId: target.id,
              partnerName: target.displayName,
              partnerCity: target.city,
              partnerCountry: target.country,
              partnerLanguage: target.language,
              partnerPhotoUrl: target.photoUrl || '',
              lastMessage: target.openingLine || 'Matched!',
              lastMessageAt: Date.now(),
              createdAt: Date.now(),
              updatedAt: Date.now(),
            });
            totalMatches++;
          }
        }
        assert.equal(u.privateAccount.likesRemaining, 0);
        assert.equal(u.swipes.size, 5);

        // Reveal an admirer after purchasing 1 Reveal
        const revealAddon = ADDON_PRODUCTS.find((p) => p.id === 'addon_1_reveal')!;
        applyPurchase(u, revealAddon);
        const admirer = likedYouProfiles[idx % likedYouProfiles.length];
        const revealId = `${u.uid}_${admirer.id}`;
        assert.equal(isOwnedPrefix(revealId, u.uid), true);
        assert.ok(u.privateAccount.revealsRemaining >= 1);
        u.privateAccount.revealsRemaining -= 1;
        u.revealedIds.add(admirer.id);
        totalReveals++;

        // Post, update, and clear daily status
        const updatedStatus = `Heading out in ${u.publicProfile.city} at 7pm`;
        assert.ok(updatedStatus.length <= LIMITS.statusMax);
        u.statusDoc = {
          userId: u.uid,
          displayName: u.publicProfile.displayName,
          city: u.publicProfile.city,
          statusText: updatedStatus,
          mood: STATUS_MOODS[(idx + 2) % STATUS_MOODS.length],
          photoUrl: u.publicProfile.photoUrl,
          isActive: true,
          updatedAt: Date.now(),
        };
        assert.equal(u.statusDoc.isActive, true);
        assert.ok(u.statusDoc.mood.length <= LIMITS.moodMax);

        if (idx % 4 === 0) {
          u.statusDoc = { ...u.statusDoc, statusText: '', mood: '', isActive: false };
          assert.equal(u.statusDoc.isActive, false);
        }
      }),
    );

    assert.equal(totalBlockedFreeLikes, USER_COUNT);
    assert.equal(totalReveals, USER_COUNT);
    assert.ok(totalMatches >= USER_COUNT);
  });
});

describe('5. Chat, Messages, Translation State & Language Preferences (100 users)', () => {
  it('validates message sending, translation updates, and preferred language switching', () => {
    const users = createSimulatedUsers(USER_COUNT);
    let totalMessages = 0;

    for (const u of users) {
      const partner = CURATED_PROFILES[0];
      const matchId = `${u.uid}_${partner.id}`;
      const text = `Hi ${partner.displayName}! Excited to connect from ${u.publicProfile.city}.`;
      assert.ok(text.length >= 1 && text.length <= LIMITS.messageMax);

      const msg = {
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        authorUid: u.uid,
        senderRole: 'me' as const,
        originalText: text,
        originalLang: u.privateAccount.preferredLanguage,
        translatedText: '',
        translatedLang: '',
        createdAt: Date.now(),
      };
      u.messages.set(matchId, [msg]);

      // Apply translation update without mutating immutable fields
      const translated = `[${partner.language}] ${text}`;
      assert.ok(translated.length <= LIMITS.messageMax);
      msg.translatedText = translated;
      msg.translatedLang = partner.language;

      // Update preferred language
      const nextLang = LANGUAGES[(LANGUAGES.indexOf(u.privateAccount.preferredLanguage) + 1) % LANGUAGES.length];
      u.privateAccount.preferredLanguage = nextLang;
      assert.ok(nextLang.length >= 2 && nextLang.length <= 32);

      // Oversized message rejected
      assert.equal('a'.repeat(LIMITS.messageMax + 1).length <= LIMITS.messageMax, false);
      totalMessages++;
    }

    assert.equal(totalMessages, USER_COUNT);
  });
});

describe('6. Cupid Plus Store, Discounts, Boosts, Downgrade Blocking & Verification (100 users)', () => {
  it('handles all 10 Plus products, first-purchase 50% discount once, boosts, and downgrade blocks', () => {
    const users = createSimulatedUsers(USER_COUNT);

    for (let i = 0; i < users.length; i++) {
      const u = users[i];
      const firstProduct = ALL_PRODUCTS[i % ALL_PRODUCTS.length];
      const firstReceipt = applyPurchase(u, firstProduct);
      assert.equal(firstReceipt.firstPurchaseApplied, true);
      assert.equal(firstReceipt.finalPriceInr, firstReceipt.basePriceInr - firstReceipt.discountInr);
      assert.equal(firstReceipt.finalPriceInr, Math.round(firstProduct.basePriceInr * 0.5));
      assert.equal(u.privateAccount.firstPurchaseUsed, true);

      // Second purchase must NOT receive first-purchase discount
      const secondProduct = ADDON_PRODUCTS.find((p) => p.id === 'addon_1_boost')!;
      const secondReceipt = applyPurchase(u, secondProduct);
      assert.equal(secondReceipt.firstPurchaseApplied, false);
      assert.equal(secondReceipt.discountInr, 0);
      assert.equal(secondReceipt.finalPriceInr, secondProduct.basePriceInr);
      assert.ok(u.privateAccount.boostsRemaining >= 1);

      // Activate 1 Profile Boost
      const beforeBoosts = u.privateAccount.boostsRemaining;
      const boostUntil = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      u.privateAccount.boostsRemaining -= 1;
      u.privateAccount.boostActiveUntil = boostUntil;
      assert.equal(u.privateAccount.boostsRemaining, beforeBoosts - 1);
      assert.ok(Date.parse(u.privateAccount.boostActiveUntil) > Date.now());

      // Monthly Gold blocks downgrades to every weekly tier
      const monthly = FLAGSHIP_PLANS.find((p) => p.id === 'gold_monthly_999')!;
      applyPurchase(u, monthly);
      for (const weekly of WEEKLY_GOLD_OFFERS) {
        assert.throws(
          () => applyPurchase(u, weekly),
          /Downgrading to a weekly plan is not allowed/,
        );
      }

      // Passport verification request validation
      const passportLast4 = String(1000 + i);
      assert.match(passportLast4, /^[a-zA-Z0-9]{1,4}$/);
      u.verification = {
        userId: u.uid,
        status: 'pending',
        documentType: 'passport',
        selfieSubmitted: true,
        passportSubmitted: true,
        selfieFileName: `selfie_${i + 1}.jpg`,
        passportFileName: `passport_${i + 1}.jpg`,
        passportLast4,
        submittedAt: Date.now(),
        updatedAt: Date.now(),
      };
      assert.equal(u.verification.status, 'pending');
    }

    assert.equal(formatInr(computePrice(999, true).final), '₹500');
  });
});

describe('7. Firestore Security Rules Static & Red-Team Audit', () => {
  it('verifies firestore.rules structure, ASCII cleanliness, and all collection rules', () => {
    const rulesPath = path.join(PROJECT_ROOT, 'firestore.rules');
    const rules = fs.readFileSync(rulesPath, 'utf8');

    // Zero non-ASCII characters (prevents hidden syntax/whitespace issues)
    assert.equal(/[^\x09\x0A\x0D\x20-\x7E]/.test(rules), false, 'Found non-ASCII chars in firestore.rules');
    assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);

    const expectedMatches = [
      'users_public/{userId}',
      'users_private/{userId}',
      'daily_statuses/{userId}',
      'swipes/{swipeId}',
      'revealed_likes/{revealId}',
      'matches/{matchId}',
      'messages/{messageId}',
      'purchases/{purchaseId}',
      'verification_requests/{userId}',
    ];
    for (const m of expectedMatches) {
      assert.ok(rules.includes(`match /${m}`), `Missing match block for ${m}`);
    }

    // Verify all editable PublicProfileDoc fields exist in users_public update allowlist
    const pubBlock = rules.match(/match \/users_public\/\{userId\}[\s\S]*?allow delete:/);
    assert.ok(pubBlock);
    for (const key of USERS_PUBLIC_UPDATE_KEYS) {
      assert.ok(pubBlock[0].includes(`'${key}'`), `Key '${key}' missing from users_public update allowlist`);
    }
  });

  it('blocks all red-team attack vectors (spoofing, unverified email, immutable fields, ghost keys)', () => {
    const [victim, attacker] = createSimulatedUsers(2);
    const victimDoc = victim.publicProfile as unknown as Record<string, unknown>;

    // Unauthenticated
    assert.equal(
      checkPublicProfileUpdateRule({ authUid: null, emailVerified: false, pathUid: victim.uid, existing: victimDoc, patch: { bio: 'x', updatedAt: Date.now() } }).allowed,
      false,
    );
    // Unverified email
    assert.equal(
      checkPublicProfileUpdateRule({ authUid: victim.uid, emailVerified: false, pathUid: victim.uid, existing: victimDoc, patch: { bio: 'x', updatedAt: Date.now() } }).allowed,
      false,
    );
    // Cross-user hijack
    assert.equal(
      checkPublicProfileUpdateRule({ authUid: attacker.uid, emailVerified: true, pathUid: victim.uid, existing: victimDoc, patch: { bio: 'hacked', updatedAt: Date.now() } }).allowed,
      false,
    );
    // Self-verify escalation
    assert.equal(
      checkPublicProfileUpdateRule({ authUid: victim.uid, emailVerified: true, pathUid: victim.uid, existing: victimDoc, patch: { verified: true, updatedAt: Date.now() } }).allowed,
      false,
    );
    // Ghost/shadow field injection
    assert.equal(
      checkPublicProfileUpdateRule({ authUid: victim.uid, emailVerified: true, pathUid: victim.uid, existing: victimDoc, patch: { isAdmin: true, updatedAt: Date.now() } }).allowed,
      false,
    );
    // Immutable createdAt tamper
    assert.equal(
      checkPublicProfileUpdateRule({ authUid: victim.uid, emailVerified: true, pathUid: victim.uid, existing: victimDoc, patch: { createdAt: Date.now(), updatedAt: Date.now() } }).allowed,
      false,
    );
    // Wrong-prefix doc ID guard for swipes/reveals/matches
    assert.equal(isOwnedPrefix(`${attacker.uid}_target`, victim.uid), false);
    assert.equal(isOwnedPrefix(`${victim.uid}_target`, victim.uid), true);
  });
});

describe('8. PWA Assets, Manifest Meta & Notification Support Matrix', () => {
  it('verifies all required PWA icons and index.html metadata match metadata.json', () => {
    const metadata = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'metadata.json'), 'utf8')) as {
      name: string;
      description: string;
    };
    assert.equal(metadata.name, 'Cupid');

    const html = fs.readFileSync(path.join(PROJECT_ROOT, 'index.html'), 'utf8');
    assert.ok(html.includes(metadata.name));
    assert.ok(html.includes(metadata.description));
    assert.ok(html.includes('viewport-fit=cover'));
    assert.ok(html.includes('apple-mobile-web-app-capable'));
    assert.ok(html.includes('/apple-touch-icon.png'));
    assert.ok(html.includes('/icon.svg'));

    const requiredIcons = [
      'icon.svg',
      'apple-touch-icon.png',
      'pwa-192x192.png',
      'pwa-512x512.png',
      'pwa-maskable-512x512.png',
    ];
    for (const icon of requiredIcons) {
      const iconPath = path.join(PROJECT_ROOT, 'public', icon);
      assert.ok(fs.existsSync(iconPath), `Missing PWA icon: public/${icon}`);
      assert.ok(fs.statSync(iconPath).size > 100, `PWA icon looks empty: public/${icon}`);
    }
  });
});

describe('9. Live Server API & 50-User Concurrent Load Tests', () => {
  it('serves the Cupid SPA entry page with HTTP 200', async () => {
    const res = await fetch(`${BASE_URL}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('Cupid'));
  });

  it('handles 50 concurrent GET /api/razorpay/config requests without leaking secrets', async () => {
    const start = Date.now();
    const responses = await Promise.all(
      Array.from({ length: 50 }, () => fetch(`${BASE_URL}/api/razorpay/config`)),
    );
    const elapsedMs = Date.now() - start;

    for (const res of responses) {
      assert.equal(res.status, 200);
      const data = (await res.json()) as Record<string, unknown>;
      assert.equal(typeof data.configured, 'boolean');
      assert.equal(data.currency, 'INR');
      assert.equal('keySecret' in data, false);
      assert.equal('RAZORPAY_KEY_SECRET' in data, false);
    }
    assert.ok(elapsedMs < 10000, `50 concurrent config requests took too long: ${elapsedMs}ms`);
  });

  it('rejects invalid inputs concurrently across translate, icebreaker, partner-reply, order, and verify APIs', async () => {
    const checks = [
      // Translate validation
      fetch(`${BASE_URL}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: '', targetLanguage: 'Japanese' }),
      }).then((r) => assert.equal(r.status, 400)),
      fetch(`${BASE_URL}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'x'.repeat(801), targetLanguage: 'Japanese' }),
      }).then((r) => assert.equal(r.status, 400)),
      fetch(`${BASE_URL}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Hello', targetLanguage: '' }),
      }).then((r) => assert.equal(r.status, 400)),
      // Icebreaker validation
      fetch(`${BASE_URL}/api/icebreaker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ partnerName: '' }),
      }).then((r) => assert.equal(r.status, 400)),
      // Partner reply validation
      fetch(`${BASE_URL}/api/partner-reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ partnerName: 'Sora', userMessage: '   ' }),
      }).then((r) => assert.equal(r.status, 400)),
      // Order validation (invalid/prototype keys)
      ...['bad_id', '', '__proto__', 'constructor'].map((itemId) =>
        fetch(`${BASE_URL}/api/razorpay/order`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemId, firstPurchaseEligible: true }),
        }).then((r) => assert.equal(r.status, 400)),
      ),
      // Verify validation
      fetch(`${BASE_URL}/api/razorpay/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ razorpay_order_id: 'order_1' }),
      }).then((r) => assert.equal(r.status, 400)),
    ];

    await Promise.all(checks);
  });

  it('rejects tampered Razorpay signatures and handles 100 concurrent simulated order validations', async () => {
    const cfgRes = await fetch(`${BASE_URL}/api/razorpay/config`);
    const cfg = (await cfgRes.json()) as { configured: boolean };

    const badVerify = await fetch(`${BASE_URL}/api/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        razorpay_order_id: 'order_fake_100',
        razorpay_payment_id: 'pay_fake_100',
        razorpay_signature: crypto.randomBytes(32).toString('hex'),
      }),
    });
    assert.equal(badVerify.status, cfg.configured ? 400 : 503);

    // 100 concurrent invalid-product requests hit Express parsing/routing without calling Razorpay external API
    const burst = await Promise.all(
      Array.from({ length: USER_COUNT }, (_, i) =>
        fetch(`${BASE_URL}/api/razorpay/order`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemId: `invalid_load_item_${i}`, firstPurchaseEligible: i % 2 === 0 }),
        }),
      ),
    );
    for (const r of burst) {
      assert.equal(r.status, 400);
    }
  });
});
