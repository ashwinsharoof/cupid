import {
  FIRST_DATE_CARDS,
  type DiscoveryProfile,
  type PlanningStyle,
  type PublicProfileDoc,
  type RhythmStyle,
  type SocialEnergy,
} from '../types';

export interface FirstDateCardMeta {
  id: string;
  label: string;
  category: string;
}

const CARD_BY_ID = new Map<string, FirstDateCardMeta>(
  FIRST_DATE_CARDS.map((card) => [card.id, card]),
);

const INTEREST_TO_CARD: Array<{ keywords: string[]; cardId: string }> = [
  { keywords: ['coffee', 'cafe', 'tea', 'espresso', 'matcha'], cardId: 'coffee_walk' },
  { keywords: ['street food', 'food', 'foodie', 'ramen', 'tacos', 'cooking', 'chef'], cardId: 'street_food' },
  { keywords: ['sunset', 'hiking', 'nature', 'mountains', 'travel', 'trek'], cardId: 'sunset_view' },
  { keywords: ['film', 'cinema', 'movie', 'indie', 'anime'], cardId: 'indie_film' },
  { keywords: ['art', 'gallery', 'museum', 'design', 'architecture', 'photo'], cardId: 'art_gallery' },
  { keywords: ['run', 'fitness', 'gym', 'yoga', 'workout', 'cycling', 'sport'], cardId: 'park_run' },
  { keywords: ['music', 'jazz', 'concert', 'guitar', 'vinyl', 'indie music'], cardId: 'live_music' },
  { keywords: ['book', 'reading', 'writing', 'poetry', 'bakery'], cardId: 'bookstore' },
  { keywords: ['cook', 'baking', 'dinner', 'wine'], cardId: 'cooking_night' },
  { keywords: ['beach', 'surf', 'coast', 'road trip', 'drive'], cardId: 'beach_drive' },
  { keywords: ['game', 'board', 'chess', 'trivia'], cardId: 'board_games' },
  { keywords: ['nightlife', 'rooftop', 'cocktail', 'city'], cardId: 'rooftop' },
];

export function resolveDateCard(id: string): FirstDateCardMeta {
  return (
    CARD_BY_ID.get(id) || {
      id,
      label: id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      category: 'Vibe',
    }
  );
}

/**
 * Returns a profile's selected First 3 Dates, or derives 3 sensible defaults
 * from their interests/status mood so every profile card feels complete.
 */
export function getProfileDateCards(
  profile: Pick<
    PublicProfileDoc | DiscoveryProfile,
    'firstThreeDates' | 'interests' | 'dailyStatusMood'
  >,
): FirstDateCardMeta[] {
  if (profile.firstThreeDates && profile.firstThreeDates.length > 0) {
    return profile.firstThreeDates.slice(0, 3).map(resolveDateCard);
  }

  const picked: string[] = [];
  const hay = [...(profile.interests || []), profile.dailyStatusMood || '']
    .join(' ')
    .toLowerCase();

  for (const rule of INTEREST_TO_CARD) {
    if (picked.length >= 3) break;
    if (rule.keywords.some((kw) => hay.includes(kw)) && !picked.includes(rule.cardId)) {
      picked.push(rule.cardId);
    }
  }

  const fallbacks = ['coffee_walk', 'street_food', 'sunset_view'];
  for (const fb of fallbacks) {
    if (picked.length >= 3) break;
    if (!picked.includes(fb)) picked.push(fb);
  }

  return picked.map(resolveDateCard);
}

export interface ProfileVibeTraits {
  rhythmStyle: RhythmStyle | '';
  socialEnergy: SocialEnergy | '';
  planningStyle: PlanningStyle | '';
}

export function getProfileTraits(
  profile: Pick<
    PublicProfileDoc | DiscoveryProfile,
    'rhythmStyle' | 'socialEnergy' | 'planningStyle' | 'dailyStatusMood' | 'interests'
  >,
): ProfileVibeTraits {
  const hay = [...(profile.interests || []), profile.dailyStatusMood || '']
    .join(' ')
    .toLowerCase();

  const rhythmStyle: RhythmStyle | '' =
    profile.rhythmStyle ||
    (hay.includes('late') || hay.includes('night') || hay.includes('jazz')
      ? 'Night owl'
      : hay.includes('run') || hay.includes('yoga') || hay.includes('coffee')
        ? 'Morning person'
        : 'Flexible');

  const socialEnergy: SocialEnergy | '' =
    profile.socialEnergy ||
    (hay.includes('book') || hay.includes('film') || hay.includes('gallery')
      ? 'Cozy & quiet'
      : hay.includes('concert') || hay.includes('party') || hay.includes('travel')
        ? 'Social & lively'
        : 'Balanced');

  const planningStyle: PlanningStyle | '' =
    profile.planningStyle ||
    (hay.includes('road trip') || hay.includes('spontaneous') || hay.includes('exploring')
      ? 'Spontaneous'
      : hay.includes('architecture') || hay.includes('fitness') || hay.includes('cooking')
        ? 'Planner'
        : 'Go with flow');

  return { rhythmStyle, socialEnergy, planningStyle };
}

export interface CompatibilityResult {
  score: number;
  sharedCardIds: string[];
  sharedTraits: string[];
  sharedInterests: string[];
  summary: string;
}

export function computeCompatibility(
  me: Pick<
    PublicProfileDoc,
    | 'firstThreeDates'
    | 'rhythmStyle'
    | 'socialEnergy'
    | 'planningStyle'
    | 'interests'
    | 'dailyStatusMood'
  >,
  other: Pick<
    DiscoveryProfile | PublicProfileDoc,
    | 'firstThreeDates'
    | 'rhythmStyle'
    | 'socialEnergy'
    | 'planningStyle'
    | 'interests'
    | 'dailyStatusMood'
  >,
): CompatibilityResult {
  const myCards = getProfileDateCards(me).map((c) => c.id);
  const otherCards = getProfileDateCards(other).map((c) => c.id);
  const sharedCardIds = otherCards.filter((id) => myCards.includes(id));

  const myTraits = getProfileTraits(me);
  const otherTraits = getProfileTraits(other);
  const sharedTraits: string[] = [];
  if (myTraits.rhythmStyle && myTraits.rhythmStyle === otherTraits.rhythmStyle) {
    sharedTraits.push(myTraits.rhythmStyle);
  }
  if (myTraits.socialEnergy && myTraits.socialEnergy === otherTraits.socialEnergy) {
    sharedTraits.push(myTraits.socialEnergy);
  }
  if (myTraits.planningStyle && myTraits.planningStyle === otherTraits.planningStyle) {
    sharedTraits.push(myTraits.planningStyle);
  }

  const myInterests = new Set((me.interests || []).map((i) => i.trim().toLowerCase()));
  const sharedInterests = (other.interests || []).filter((i) =>
    myInterests.has(i.trim().toLowerCase()),
  );

  // Clean weighted score anchored in real overlaps (48..98)
  const raw =
    48 +
    sharedCardIds.length * 10 +
    sharedTraits.length * 5 +
    Math.min(sharedInterests.length, 3) * 4;
  const score = Math.max(48, Math.min(98, raw));

  let summary = 'Complementary vibes — fun to discover together.';
  if (sharedCardIds.length >= 2) {
    summary = `Strong overlap on ${sharedCardIds.length} of your First 3 Dates.`;
  } else if (sharedCardIds.length === 1) {
    summary = `Shared first-date pick: ${resolveDateCard(sharedCardIds[0]).label}.`;
  } else if (sharedTraits.length >= 2) {
    summary = `Matching pace: ${sharedTraits.slice(0, 2).join(' · ')}.`;
  } else if (sharedInterests.length > 0) {
    summary = `Both into ${sharedInterests.slice(0, 2).join(' and ')}.`;
  }

  return { score, sharedCardIds, sharedTraits, sharedInterests, summary };
}
