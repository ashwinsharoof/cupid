import type { GameCardPayload } from '../types';

export const GAME_MESSAGE_PREFIX = '[CUPID_GAME]';

export function encodeGameMessage(payload: GameCardPayload): string {
  const json = JSON.stringify(payload);
  return `${GAME_MESSAGE_PREFIX}${json}`.slice(0, 795);
}

export function parseGameMessage(text: string): GameCardPayload | null {
  if (!text.startsWith(GAME_MESSAGE_PREFIX)) return null;
  try {
    const raw = JSON.parse(text.slice(GAME_MESSAGE_PREFIX.length)) as GameCardPayload;
    if (!raw || typeof raw.type !== 'string' || typeof raw.title !== 'string') {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

export function summarizeGamePayload(payload: GameCardPayload): string {
  if (payload.type === 'two_truths') return 'Sent a game: Two Truths & a Lie';
  if (payload.type === 'would_you_rather') return `Game: ${payload.question || 'Would You Rather'}`;
  return `First-date plan in ${payload.city || 'your city'}`;
}

export const CURATED_WOULD_YOU_RATHER: Array<{
  question: string;
  optionA: string;
  optionB: string;
}> = [
  {
    question: 'Pick our first spontaneous weekend escape:',
    optionA: 'Midnight ramen walk in Tokyo',
    optionB: 'Sunset scooter ride along coastal Goa',
  },
  {
    question: 'How should we spend a rainy Sunday?',
    optionA: 'Vinyl listening bar & slow espresso',
    optionB: 'Cooking each other’s childhood comfort dish',
  },
  {
    question: 'First impression superpower:',
    optionA: 'Hear a 10-second voice note before matching',
    optionB: 'See their exact Sunday morning playlist',
  },
  {
    question: 'Pick our travel rhythm:',
    optionA: 'Get lost with zero itinerary',
    optionB: 'Curate the 5 best cafés and museums',
  },
];

export const DATE_VIBES = [
  'Specialty coffee & walk',
  'Rooftop sunset dinner',
  'Indie gallery & bookstore',
  'Street food crawl',
  'Live jazz listening bar',
  'Sunrise hike & brunch',
];

export const DATE_TIMES = [
  'This evening · 6 PM',
  'Saturday morning · 10 AM',
  'Sunday golden hour · 5 PM',
  'Next weekend',
];
