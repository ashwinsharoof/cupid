import express from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const PRODUCT_PRICES: Record<
  string,
  { label: string; basePriceInr: number; basePriceUsd: number }
> = {
  gold_weekly_199: { label: 'Cupid Plus · Weekly', basePriceInr: 199, basePriceUsd: 10 },
  gold_monthly_699: { label: 'Cupid Plus · Monthly', basePriceInr: 699, basePriceUsd: 29 },
  gold_yearly_7999: { label: 'Cupid Plus · Yearly', basePriceInr: 7999, basePriceUsd: 290 },
  worldwide_pass_999: { label: 'International Worldwide Pass', basePriceInr: 999, basePriceUsd: 29 },
  addon_1_like: { label: '1 Like', basePriceInr: 99, basePriceUsd: 2 },
  addon_1_boost: { label: '1 Profile Boost', basePriceInr: 199, basePriceUsd: 5 },
  addon_1_reveal: { label: '1 Reveal', basePriceInr: 99, basePriceUsd: 2 },
};

function getRazorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  return {
    keyId,
    keySecret,
    configured: Boolean(keyId && keySecret),
  };
}

function computeOrderAmount(basePrice: number, firstPurchaseEligible: boolean) {
  if (!firstPurchaseEligible) return basePrice;
  return Math.round(basePrice * 0.5);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const ADMIN_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const ADMIN_TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

let claimedAdminCredential: { username: string; salt: string; hashHex: string } | null = null;
const revokedAdminTokens = new Set<string>();

function getEnvAdminCredentials() {
  const username = process.env.ADMIN_USERNAME?.trim() || '';
  const password = process.env.ADMIN_PASSWORD || '';
  return {
    username: username || 'admin',
    password,
    configured: Boolean(password),
  };
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64).toString('hex');
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminToken(username: string): string {
  const payload = {
    sub: username,
    jti: crypto.randomBytes(12).toString('hex'),
    exp: Date.now() + ADMIN_TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyAdminToken(authHeader: string | undefined): { valid: boolean; username?: string; jti?: string } {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false };
  }
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return { valid: false };
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!timingSafeStringEqual(sig, expectedSig)) {
    return { valid: false };
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub?: string;
      jti?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.jti || !parsed.exp || parsed.exp < Date.now()) {
      return { valid: false };
    }
    if (revokedAdminTokens.has(parsed.jti)) {
      return { valid: false };
    }
    return { valid: true, username: parsed.sub, jti: parsed.jti };
  } catch {
    return { valid: false };
  }
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function parseImageDataUrl(dataUrl: unknown): { mimeType: string; base64: string } | null {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mimeType = match[1];
  const base64 = match[2];
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) return null;
  // Max ~4 MB binary image after base64 decoding
  const estimatedBytes = Math.floor((base64.length * 3) / 4);
  if (estimatedBytes < 200 || estimatedBytes > 4 * 1024 * 1024) return null;
  return { mimeType, base64 };
}

async function startServer() {
  const app = express();
  const smallJsonParser = express.json({ limit: '64kb' });
  app.use((req, res, next) => {
    if (req.path === '/api/verify-identity') {
      next();
      return;
    }
    smallJsonParser(req, res, next);
  });

  app.post('/api/translate', async (req, res) => {
    const { text, targetLanguage, sourceLanguage } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim() || text.length > 800) {
      res.status(400).json({ error: 'Please provide valid message text (1-800 characters).' });
      return;
    }
    if (typeof targetLanguage !== 'string' || !targetLanguage.trim()) {
      res.status(400).json({ error: 'Target language is required.' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Translation service is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Translate the following dating chat message from ${sourceLanguage || 'auto-detected language'} to ${targetLanguage}. Return ONLY the natural translated text with no quotes or explanation:\n\n${text}`,
        system_instruction: 'You are a concise, natural translator for a friendly international dating app. Preserve warmth, tone, and emojis. Output only the translated text.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });

      const translatedText = interaction.output_text?.trim();
      if (!translatedText) {
        res.status(502).json({ error: 'Translation returned empty text.' });
        return;
      }

      res.json({ translatedText, targetLanguage });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Translation request failed.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/icebreaker', async (req, res) => {
    const { partnerName, partnerCity, partnerCountry, partnerInterests, targetLanguage } = req.body ?? {};
    if (typeof partnerName !== 'string' || !partnerName.trim()) {
      res.status(400).json({ error: 'Partner name is required.' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Icebreaker service is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const interestsText = Array.isArray(partnerInterests)
        ? partnerInterests.slice(0, 6).join(', ')
        : 'travel and culture';

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Write 3 short, warm, authentic first-message icebreakers in ${targetLanguage || 'English'} for someone matching with ${partnerName} from ${partnerCity || ''}, ${partnerCountry || ''}. Their interests: ${interestsText}. Keep each under 16 words and natural (not cheesy).`,
        system_instruction: 'Return strictly valid JSON array of 3 strings.',
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        store: false,
      });

      const raw = interaction.output_text?.trim() || '[]';
      const parsed = JSON.parse(raw);
      res.json({ suggestions: Array.isArray(parsed) ? parsed.slice(0, 3) : [] });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not generate icebreakers.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/partner-reply', async (req, res) => {
    const { partnerName, partnerCity, partnerCountry, partnerLanguage, partnerBio, userMessage } = req.body ?? {};
    if (typeof partnerName !== 'string' || typeof userMessage !== 'string' || !userMessage.trim()) {
      res.status(400).json({ error: 'Partner name and message are required.' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Reply service unavailable.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `You are ${partnerName} from ${partnerCity}, ${partnerCountry}. Bio: "${partnerBio || 'Friendly traveler'}". Respond warmly and naturally in 1-2 short sentences in ${partnerLanguage || 'English'} to this message: "${userMessage.slice(0, 400)}"`,
        system_instruction: 'Stay strictly in character as a friendly, respectful match on Cupid. Reply in the requested native language only, no labels or quotes.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });

      const replyText = interaction.output_text?.trim();
      if (!replyText) {
        res.status(502).json({ error: 'Empty reply generated.' });
        return;
      }

      res.json({ replyText, language: partnerLanguage || 'English' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not generate reply.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/cultural-context', async (req, res) => {
    const { text, sourceLanguage, partnerCity, partnerCountry, targetLanguage } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim() || text.length > 800) {
      res.status(400).json({ error: 'Please provide valid message text (1-800 characters).' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Cultural context service is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Analyze this dating chat message written in ${sourceLanguage || 'unknown language'} by someone from ${partnerCity || 'another city'}, ${partnerCountry || ''}. Explain its tone, idioms, slang, or cultural nuance for someone reading in ${targetLanguage || 'English'}. Message: "${text.slice(0, 500)}"`,
        system_instruction:
          'You are a warm cultural translator for an international dating app. Return strictly valid JSON with keys: tone (short 2-4 words), nuance (1-2 concise sentences explaining idioms, politeness level, or cultural warmth), literalMeaning (short sentence, empty string if already plain English), replyTip (1 short friendly tip on how to respond naturally). Keep everything grounded and respectful.',
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              tone: { type: 'string' },
              nuance: { type: 'string' },
              literalMeaning: { type: 'string' },
              replyTip: { type: 'string' },
            },
            required: ['tone', 'nuance', 'literalMeaning', 'replyTip'],
          },
        },
        store: false,
      });

      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw) as {
        tone?: string;
        nuance?: string;
        literalMeaning?: string;
        replyTip?: string;
      };
      res.json({
        tone: String(parsed.tone || 'Warm & friendly'),
        nuance: String(parsed.nuance || ''),
        literalMeaning: String(parsed.literalMeaning || ''),
        replyTip: String(parsed.replyTip || ''),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not analyze cultural context.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/minigame-prompt', async (req, res) => {
    const { gameType, partnerCity, partnerCountry, userCity, partnerInterests } = req.body ?? {};
    const validTypes = ['would_you_rather', 'first_date'];
    if (typeof gameType !== 'string' || !validTypes.includes(gameType)) {
      res.status(400).json({ error: 'Invalid game type.' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Game prompt service is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const interestsText = Array.isArray(partnerInterests)
        ? partnerInterests.slice(0, 5).join(', ')
        : 'coffee, travel, music';

      if (gameType === 'would_you_rather') {
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          input: `Create 1 playful, romantic, cross-cultural "Would You Rather" dilemma for two matches from ${userCity || 'India'} and ${partnerCity || 'abroad'}, ${partnerCountry || ''}. Interests: ${interestsText}.`,
          system_instruction: 'Return strictly valid JSON with question (short), optionA (under 12 words), optionB (under 12 words).',
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                optionA: { type: 'string' },
                optionB: { type: 'string' },
              },
              required: ['question', 'optionA', 'optionB'],
            },
          },
          store: false,
        });
        const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
        res.json({
          question: String(parsed.question || 'Would you rather…'),
          optionA: String(parsed.optionA || ''),
          optionB: String(parsed.optionB || ''),
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Suggest 3 cozy, realistic first-date spot ideas in ${partnerCity || 'your city'}, ${partnerCountry || ''} for interests: ${interestsText}.`,
        system_instruction: 'Return strictly valid JSON with spots: array of 3 short strings (each under 10 words).',
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              spots: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['spots'],
          },
        },
        store: false,
      });
      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({
        spots: Array.isArray(parsed.spots) ? parsed.spots.slice(0, 3).map(String) : [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not generate game prompt.';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/razorpay/config', (_req, res) => {
    const { keyId, configured } = getRazorpayCredentials();
    res.json({
      configured,
      keyId: configured ? keyId : null,
      currency: 'INR',
    });
  });

  app.post('/api/razorpay/order', async (req, res) => {
    const { itemId, firstPurchaseEligible, currency: rawCurrency } = req.body ?? {};
    if (typeof itemId !== 'string' || !Object.prototype.hasOwnProperty.call(PRODUCT_PRICES, itemId)) {
      res.status(400).json({ error: 'Invalid product selected.' });
      return;
    }
    const currency: 'INR' | 'USD' = rawCurrency === 'USD' ? 'USD' : 'INR';
    const product = PRODUCT_PRICES[itemId];
    const eligible = firstPurchaseEligible === true;
    const basePrice = currency === 'USD' ? product.basePriceUsd : product.basePriceInr;
    const amountMajor = computeOrderAmount(basePrice, eligible);
    const amountMinor = amountMajor * 100;
    const receipt = `cupid_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

    const creds = getRazorpayCredentials();
    if (!creds.configured) {
      res.json({
        mode: 'sandbox',
        orderId: `order_sbx_${crypto.randomBytes(7).toString('hex')}`,
        amountPaise: amountMinor,
        amountMinor,
        amountMajor,
        amountInr: currency === 'INR' ? amountMajor : undefined,
        currency,
        itemLabel: product.label,
        receipt,
      });
      return;
    }

    try {
      const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${authHeader}`,
        },
        body: JSON.stringify({
          amount: amountMinor,
          currency,
          receipt,
          notes: {
            itemId,
            itemLabel: product.label,
            currency,
            firstPurchaseApplied: eligible ? 'true' : 'false',
          },
        }),
      });

      const orderData = (await rzpRes.json()) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string };
      };

      if (!rzpRes.ok || !orderData.id) {
        if (rzpRes.status === 429) {
          res.status(429).json({
            error: 'Too many payment requests. Please wait a moment and try again.',
          });
          return;
        }
        res.status(502).json({
          error: orderData.error?.description || 'Could not create Razorpay order.',
        });
        return;
      }

      res.json({
        mode: 'live',
        keyId: creds.keyId,
        orderId: orderData.id,
        amountPaise: orderData.amount ?? amountMinor,
        amountMinor: orderData.amount ?? amountMinor,
        amountMajor,
        amountInr: currency === 'INR' ? amountMajor : undefined,
        currency: orderData.currency || currency,
        itemLabel: product.label,
        receipt,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Razorpay order request failed.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/razorpay/verify', (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body ?? {};
    if (
      typeof razorpay_order_id !== 'string' ||
      typeof razorpay_payment_id !== 'string' ||
      typeof razorpay_signature !== 'string' ||
      !razorpay_order_id.trim() ||
      !razorpay_payment_id.trim() ||
      !razorpay_signature.trim()
    ) {
      res.status(400).json({ error: 'Missing payment verification fields.' });
      return;
    }

    const creds = getRazorpayCredentials();
    if (!creds.configured) {
      res.status(503).json({
        error: 'Razorpay live verification is not configured on the server.',
      });
      return;
    }

    const payload = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expected = crypto
      .createHmac('sha256', creds.keySecret)
      .update(payload)
      .digest('hex');

    const expectedBuf = Buffer.from(expected, 'utf8');
    const receivedBuf = Buffer.from(razorpay_signature, 'utf8');

    const valid =
      expectedBuf.length === receivedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, receivedBuf);

    if (!valid) {
      res.status(400).json({ verified: false, error: 'Invalid Razorpay payment signature.' });
      return;
    }

    res.json({
      verified: true,
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
    });
  });

  // ---------------------------------------------------------
  // AI Passport & Selfie Verification Route
  // ---------------------------------------------------------
  app.post('/api/verify-identity', express.json({ limit: '10mb' }), async (req, res) => {
    const { selfieDataUrl, passportDataUrl, profile, passportLast4 } = req.body ?? {};
    const selfie = parseImageDataUrl(selfieDataUrl);
    const passport = parseImageDataUrl(passportDataUrl);

    if (!selfie || !passport) {
      res.status(400).json({
        error: 'Please upload valid JPG, PNG, or WebP images for both your selfie and passport photo page.',
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Identity verification service is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const displayName =
      typeof profile?.displayName === 'string' ? profile.displayName.slice(0, 60) : '';
    const age = Number.isFinite(Number(profile?.age)) ? Number(profile.age) : 0;
    const country =
      typeof profile?.country === 'string' ? profile.country.slice(0, 60) : '';
    const city =
      typeof profile?.city === 'string' ? profile.city.slice(0, 60) : '';
    const providedLast4 =
      typeof passportLast4 === 'string'
        ? passportLast4.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()
        : '';

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: [
          { type: 'text', text: 'IMAGE 1: Live Selfie Photo.' },
          { type: 'image', mime_type: selfie.mimeType, data: selfie.base64 },
          { type: 'text', text: 'IMAGE 2: Passport Photo Page.' },
          { type: 'image', mime_type: passport.mimeType, data: passport.base64 },
          {
            type: 'text',
            text: `Compare Image 1 (live selfie) and Image 2 (passport photo page) against the dating profile details below:
- Profile display name: "${displayName}"
- Profile age: ${age || 'not provided'}
- Profile country: "${country}"
- Profile city: "${city}"
- User-entered passport last 4 characters: "${providedLast4 || 'none'}"

Check carefully:
1. passportValid: Is Image 2 actually a genuine-looking, readable passport photo/bio page (with a face photo and readable identity text/MRZ)? Reject memes, landscapes, blank images, selfies, or unreadable blurs.
2. selfieValid: Is Image 1 a clear, unobstructed front-facing selfie photo of a real human face (not a photo of a screen, cartoon, or document)?
3. faceMatch: Do the face in Image 1 and the face in Image 2 appear to be the same person?
4. detailsMatch: Do the visible details on the passport (name/first name, approximate age or DOB vs profile age within ±1 year, nationality/country if visible, and last 4 characters if provided) reasonably match the profile? If a field is partially obscured/cropped, note it in issues.
5. confidence: Integer 0-100 representing overall verification confidence.
6. status: "verified" only if ALL four checks pass with high confidence (>= 75), "pending" if plausible but unclear/partial details need manual review, or "rejected" if wrong document, blurry, mismatch, or suspicious.
7. extractedName, extractedCountry, extractedAge (short strings; leave empty if unreadable — never return full passport number!).
8. extractedLast4: Last 4 characters of passport number if clearly visible (max 4 alphanumeric chars, empty if not visible).
9. summary: 1-2 clear, friendly sentences explaining the verdict.
10. issues: Array of short plain-language bullet strings (empty if everything passed cleanly).`,
          },
        ],
        system_instruction:
          'You are an automated KYC identity verification analyst for a dating app. Be strict against unrelated images, screenshots, blurry uploads, or face/detail mismatches. Never echo back full passport numbers. Return strictly valid JSON matching the schema.',
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              passportValid: { type: 'boolean' },
              selfieValid: { type: 'boolean' },
              faceMatch: { type: 'boolean' },
              detailsMatch: { type: 'boolean' },
              confidence: { type: 'integer' },
              status: { type: 'string', enum: ['verified', 'pending', 'rejected'] },
              extractedName: { type: 'string' },
              extractedCountry: { type: 'string' },
              extractedAge: { type: 'string' },
              extractedLast4: { type: 'string' },
              summary: { type: 'string' },
              issues: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'passportValid',
              'selfieValid',
              'faceMatch',
              'detailsMatch',
              'confidence',
              'status',
              'extractedName',
              'extractedCountry',
              'extractedAge',
              'extractedLast4',
              'summary',
              'issues',
            ],
          },
        },
        store: false,
      });

      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const passportValid = Boolean(parsed.passportValid);
      const selfieValid = Boolean(parsed.selfieValid);
      const faceMatch = Boolean(parsed.faceMatch);
      const detailsMatch = Boolean(parsed.detailsMatch);
      const confidence = Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 0)));

      let status: 'verified' | 'pending' | 'rejected' = 'pending';
      if (passportValid && selfieValid && faceMatch && detailsMatch && confidence >= 75) {
        status = 'verified';
      } else if (!passportValid || !selfieValid || !faceMatch || parsed.status === 'rejected') {
        status = 'rejected';
      }

      const rawLast4 = String(parsed.extractedLast4 || providedLast4 || '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(-4)
        .toUpperCase();

      res.json({
        status,
        confidence,
        passportValid,
        selfieValid,
        faceMatch,
        detailsMatch,
        extractedName: String(parsed.extractedName || '').slice(0, 80),
        extractedCountry: String(parsed.extractedCountry || '').slice(0, 60),
        extractedAge: String(parsed.extractedAge || '').slice(0, 20),
        extractedLast4: rawLast4,
        summary: String(parsed.summary || '').slice(0, 400),
        issues: Array.isArray(parsed.issues)
          ? parsed.issues.slice(0, 6).map((item) => String(item).slice(0, 140))
          : [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Identity verification failed.';
      res.status(502).json({ error: message });
    }
  });

  // ---------------------------------------------------------
  // Admin Authentication Routes (server-side only)
  // ---------------------------------------------------------
  app.get('/api/admin/status', (req, res) => {
    const envCreds = getEnvAdminCredentials();
    const session = verifyAdminToken(req.headers.authorization);
    res.json({
      configured: envCreds.configured,
      claimed: Boolean(claimedAdminCredential),
      authenticated: session.valid,
      username: session.valid ? session.username : undefined,
    });
  });

  app.post('/api/admin/setup', (req, res) => {
    const envCreds = getEnvAdminCredentials();
    if (envCreds.configured || claimedAdminCredential) {
      res.status(409).json({
        error: 'Admin credentials are already configured. Sign in instead.',
      });
      return;
    }
    const { username, password } = req.body ?? {};
    if (
      typeof username !== 'string' ||
      username.trim().length < 3 ||
      username.trim().length > 40 ||
      typeof password !== 'string' ||
      password.length < 4 ||
      password.length > 128
    ) {
      res.status(400).json({
        error: 'Enter a username (3–40 chars) and password (at least 4 chars).',
      });
      return;
    }
    const cleanUser = username.trim();
    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPasswordScrypt(password, salt);
    claimedAdminCredential = { username: cleanUser, salt, hashHex };
    const token = signAdminToken(cleanUser);
    res.json({ token, username: cleanUser });
  });

  app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }
    const cleanUser = username.trim();
    const envCreds = getEnvAdminCredentials();

    if (envCreds.configured) {
      const userOk = timingSafeStringEqual(cleanUser, envCreds.username);
      const passOk = timingSafeStringEqual(password, envCreds.password);
      if (!userOk || !passOk) {
        res.status(401).json({ error: 'Invalid admin username or password.' });
        return;
      }
      const token = signAdminToken(cleanUser);
      res.json({ token, username: cleanUser });
      return;
    }

    if (!claimedAdminCredential) {
      res.status(409).json({
        error: 'Admin password has not been set up yet. Use the first-time setup form.',
        needsSetup: true,
      });
      return;
    }

    const userOk = timingSafeStringEqual(cleanUser, claimedAdminCredential.username);
    const derived = hashPasswordScrypt(password, claimedAdminCredential.salt);
    const passOk = timingSafeStringEqual(derived, claimedAdminCredential.hashHex);
    if (!userOk || !passOk) {
      res.status(401).json({ error: 'Invalid admin username or password.' });
      return;
    }
    const token = signAdminToken(cleanUser);
    res.json({ token, username: cleanUser });
  });

  app.post('/api/admin/logout', (req, res) => {
    const session = verifyAdminToken(req.headers.authorization);
    if (session.valid && session.jti) {
      revokedAdminTokens.add(session.jti);
    }
    res.json({ ok: true });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const code = result.code
          .replaceAll('wsTransport.connect(handlers)', 'Promise.resolve()')
          .replaceAll('wsTransport.disconnect()', 'Promise.resolve()')
          .replaceAll('wsTransport.send(data)', 'Promise.resolve()');
        res.type('application/javascript').setHeader('Cache-Control', 'no-cache');
        res.send(code);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cupid server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Cupid server:', err);
  process.exit(1);
});
