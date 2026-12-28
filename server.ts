import express from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const PRODUCT_PRICES_INR: Record<string, { label: string; basePriceInr: number }> = {
  gold_weekly_199: { label: 'Cupid Gold · Weekly Flash', basePriceInr: 199 },
  gold_weekly_299: { label: 'Cupid Gold · Weekly Saver', basePriceInr: 299 },
  gold_weekly_499: { label: 'Cupid Gold · Weekly Plus', basePriceInr: 499 },
  gold_weekly_599: { label: 'Cupid Gold · Weekly Standard', basePriceInr: 599 },
  gold_monthly_999: { label: 'Cupid Gold · 1 Month', basePriceInr: 999 },
  worldwide_pass_999: { label: 'International Worldwide Pass', basePriceInr: 999 },
  addon_1_like: { label: '1 Like', basePriceInr: 99 },
  addon_10_likes: { label: '10 Likes Pack', basePriceInr: 699 },
  addon_1_boost: { label: '1 Profile Boost', basePriceInr: 199 },
  addon_1_reveal: { label: '1 Reveal', basePriceInr: 99 },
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

function computeOrderAmountInr(basePriceInr: number, firstPurchaseEligible: boolean) {
  if (!firstPurchaseEligible) return basePriceInr;
  return Math.round(basePriceInr * 0.5);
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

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

  app.get('/api/razorpay/config', (_req, res) => {
    const { keyId, configured } = getRazorpayCredentials();
    res.json({
      configured,
      keyId: configured ? keyId : null,
      currency: 'INR',
    });
  });

  app.post('/api/razorpay/order', async (req, res) => {
    const { itemId, firstPurchaseEligible } = req.body ?? {};
    if (typeof itemId !== 'string' || !Object.prototype.hasOwnProperty.call(PRODUCT_PRICES_INR, itemId)) {
      res.status(400).json({ error: 'Invalid product selected.' });
      return;
    }
    const product = PRODUCT_PRICES_INR[itemId];
    const eligible = firstPurchaseEligible === true;
    const amountInr = computeOrderAmountInr(product.basePriceInr, eligible);
    const amountPaise = amountInr * 100;
    const receipt = `cupid_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

    const creds = getRazorpayCredentials();
    if (!creds.configured) {
      res.json({
        mode: 'sandbox',
        orderId: `order_sbx_${crypto.randomBytes(7).toString('hex')}`,
        amountPaise,
        amountInr,
        currency: 'INR',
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
          amount: amountPaise,
          currency: 'INR',
          receipt,
          notes: {
            itemId,
            itemLabel: product.label,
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
        amountPaise: orderData.amount ?? amountPaise,
        amountInr,
        currency: orderData.currency || 'INR',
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

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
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
