import type { ChatMessageDoc } from '../types';

export type ScamRiskLevel = 'none' | 'caution' | 'high';

export type ScamCategory =
  | 'financial'
  | 'otp_credentials'
  | 'off_app_pressure'
  | 'urgency_manipulation';

export interface ScamAlert {
  level: ScamRiskLevel;
  categories: ScamCategory[];
  title: string;
  summary: string;
  tips: string[];
  flaggedMessageIds: string[];
}

interface PatternRule {
  category: ScamCategory;
  weight: number;
  regex: RegExp;
  label: string;
}

const RULES: PatternRule[] = [
  // Financial / crypto / payment requests
  {
    category: 'financial',
    weight: 3,
    regex: /\b(send|transfer|lend|wire|pay)\b.{0,30}\b(money|cash|funds|rs|rupees|inr|usd|dollars|amount|upi|gpay|phonepe|paytm|bank)\b/i,
    label: 'Money transfer request',
  },
  {
    category: 'financial',
    weight: 3,
    regex: /\b(usdt|btc|bitcoin|ethereum|crypto\s*(wallet|platform|invest|profit|trading)|forex\s*signals?|binance|trust\s*wallet)\b/i,
    label: 'Crypto or trading mention',
  },
  {
    category: 'financial',
    weight: 3,
    regex: /\b(gift\s*cards?|steam\s*card|apple\s*card|itunes\s*card|google\s*play\s*card)\b/i,
    label: 'Gift card request',
  },
  {
    category: 'financial',
    weight: 2,
    regex: /\b(western\s*union|moneygram|iban|swift\s*code|upi\s*id|qr\s*code\s*to\s*pay|account\s*number)\b/i,
    label: 'Payment details shared',
  },
  {
    category: 'financial',
    weight: 2,
    regex: /\b(guaranteed\s*(profit|returns?)|double\s*your\s*money|invest\s*with\s*me|passive\s*income\s*trick)\b/i,
    label: 'Investment pitch',
  },

  // OTP / credentials / phishing
  {
    category: 'otp_credentials',
    weight: 4,
    regex: /\b(otp|one[\s-]*time\s*password|verification\s*code|cvv|pin\s*number|bank\s*login|netbanking\s*password|share\s*the\s*code)\b/i,
    label: 'Verification code or credential request',
  },

  // Urgent off-app pressure / secrecy
  {
    category: 'off_app_pressure',
    weight: 2,
    regex: /\b(telegram|signal\s*app|hangouts|google\s*chat|wechat|whatsapp)\b.{0,35}\b(right\s*now|immediately|delete|quick|instead|move|urgent|only\s*talk)\b/i,
    label: 'Urgent push off Cupid',
  },
  {
    category: 'off_app_pressure',
    weight: 1,
    regex: /\b(move\s*to\s*(whatsapp|telegram)|text\s*me\s*on\s*(telegram|whatsapp)|my\s*telegram\s*(is|id|@)|add\s*me\s*on\s*telegram)\b/i,
    label: 'Early off-app move',
  },
  {
    category: 'off_app_pressure',
    weight: 2,
    regex: /\b(don'?t\s*tell\s*anyone|keep\s*this\s*secret|delete\s*(this\s*)?(chat|conversation|app)|hide\s*this\s*from)\b/i,
    label: 'Secrecy pressure',
  },

  // Romance-scam urgency stories
  {
    category: 'urgency_manipulation',
    weight: 3,
    regex: /\b(stuck\s*at\s*(the\s*)?(airport|customs)|customs\s*(fee|clearance)|stranded\s*(in|at)|hospital\s*(bill|emergency)\s*.{0,20}(send|need|help|pay)|emergency\s*(loan|cash|funds))\b/i,
    label: 'Urgent emergency money story',
  },
  {
    category: 'urgency_manipulation',
    weight: 2,
    regex: /\b(bank\s*account\s*(frozen|locked|blocked)|need\s*\d+\s*(dollars|usd|rs|rupees|k)\s*(today|urgently|now))\b/i,
    label: 'Urgent financial plea',
  },
];

export function scoreMessageRisk(text: string): { score: number; categories: ScamCategory[] } {
  if (!text || text.trim().length < 6) return { score: 0, categories: [] };
  let score = 0;
  const cats = new Set<ScamCategory>();
  for (const rule of RULES) {
    if (rule.regex.test(text)) {
      score += rule.weight;
      cats.add(rule.category);
    }
  }
  return { score, categories: Array.from(cats) };
}

export function analyzeConversationScamRisk(messages: ChatMessageDoc[]): ScamAlert {
  let totalScore = 0;
  const categorySet = new Set<ScamCategory>();
  const flaggedMessageIds: string[] = [];

  for (const msg of messages) {
    // Only inspect incoming messages from the other person, never the user's own messages.
    if (msg.senderRole !== 'partner') continue;
    const text = [msg.originalText || '', msg.translatedText || ''].join(' ');
    const { score, categories } = scoreMessageRisk(text);
    if (score > 0) {
      totalScore += score;
      categories.forEach((c) => categorySet.add(c));
      if (msg.id) flaggedMessageIds.push(msg.id);
    }
  }

  const categories = Array.from(categorySet);
  if (totalScore === 0) {
    return {
      level: 'none',
      categories: [],
      title: '',
      summary: '',
      tips: [],
      flaggedMessageIds: [],
    };
  }

  const level: ScamRiskLevel =
    totalScore >= 3 || categorySet.has('otp_credentials') || categorySet.has('financial')
      ? 'high'
      : 'caution';

  const tips: string[] = [];
  if (categorySet.has('financial') || categorySet.has('urgency_manipulation')) {
    tips.push('Never send money, UPI transfers, gift cards, or crypto to someone you have not met in person.');
  }
  if (categorySet.has('otp_credentials')) {
    tips.push('Never share OTPs, verification codes, PINs, or account logins with anyone.');
  }
  if (categorySet.has('off_app_pressure')) {
    tips.push('Keep chatting inside Cupid until you feel comfortable—off-app chats are harder to moderate.');
  }
  if (tips.length === 0) {
    tips.push('Take your time and meet in a public place if you decide to connect offline.');
  }

  const title =
    level === 'high'
      ? 'Scam Guard alert — pause before replying'
      : 'Scam Guard tip — stay safe chatting';

  const summary =
    level === 'high'
      ? 'A recent message matches patterns commonly linked to money requests, codes, or romance scams. Only you can see this alert.'
      : 'We noticed a push to move off Cupid or keep messages private. Take your time before sharing personal details.';

  return {
    level,
    categories,
    title,
    summary,
    tips,
    flaggedMessageIds,
  };
}
