/// <reference types="node" />
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import {
  ADDON_PRODUCTS,
  FLAGSHIP_PLANS,
  WEEKLY_GOLD_OFFERS,
  computePrice,
  formatInr,
} from '../src/data/catalog.ts';
import type { PrivateAccountDoc, StoreProduct } from '../src/types.ts';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

const ALL_PLUS_PRODUCTS: StoreProduct[] = [
  ...WEEKLY_GOLD_OFFERS,
  ...FLAGSHIP_PLANS,
  ...ADDON_PRODUCTS,
];

const PAYMENT_METHOD_LABELS = [
  'UPI · GPay',
  'UPI · PhonePe',
  'UPI · Paytm',
  'UPI · BHIM',
  'UPI · QR Code',
  'UPI ID',
  'Card ••4242',
  'Netbanking · HDFC Bank',
  'Netbanking · ICICI Bank',
  'Netbanking · State Bank of India',
  'Netbanking · Axis Bank',
  'Netbanking · Kotak Mahindra',
  'Netbanking · Yes Bank',
  'Paytm Wallet',
  'Amazon Pay',
  'PhonePe Wallet',
  'Mobikwik',
  'Razorpay',
];

function validateUpiId(raw: string): boolean {
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/.test(raw.trim());
}

function validateCardInput(cardNumber: string, expiry: string, cvv: string, name: string): boolean {
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 16) return false;
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) return false;
  if (!/^\d{3,4}$/.test(cvv)) return false;
  if (!name.trim()) return false;
  return true;
}

function applyProductEntitlements(account: PrivateAccountDoc, product: StoreProduct) {
  if (
    account.goldTier === 'monthly_999' &&
    product.goldTier &&
    product.goldTier !== 'monthly_999'
  ) {
    throw new Error(
      'Monthly Gold is already active. Downgrading to a weekly plan is not allowed.',
    );
  }
  const eligible = !account.firstPurchaseUsed;
  const price = computePrice(product.basePriceInr, eligible);
  return {
    price,
    next: {
      ...account,
      firstPurchaseUsed: true,
      likesRemaining: account.likesRemaining + (product.likesGrant || 0),
      boostsRemaining: account.boostsRemaining + (product.boostsGrant || 0),
      revealsRemaining: account.revealsRemaining + (product.revealsGrant || 0),
      goldTier: product.goldTier || account.goldTier,
      worldwidePassActive:
        account.worldwidePassActive || Boolean(product.grantsWorldwidePass),
    },
  };
}

describe('Cupid Plus Catalog & Pricing', () => {
  it('contains all 10 expected Plus products with unique valid IDs', () => {
    assert.equal(WEEKLY_GOLD_OFFERS.length, 4);
    assert.equal(FLAGSHIP_PLANS.length, 2);
    assert.equal(ADDON_PRODUCTS.length, 4);
    assert.equal(ALL_PLUS_PRODUCTS.length, 10);

    const ids = new Set<string>();
    for (const p of ALL_PLUS_PRODUCTS) {
      assert.match(p.id, /^[a-zA-Z0-9_-]{1,128}$/, `Invalid product ID: ${p.id}`);
      assert.equal(ids.has(p.id), false, `Duplicate product ID: ${p.id}`);
      ids.add(p.id);
      assert.ok(p.label.length >= 1 && p.label.length <= 100);
      assert.ok(['gold', 'pass', 'addon'].includes(p.category));
      assert.ok(Number.isInteger(p.basePriceInr) && p.basePriceInr > 0 && p.basePriceInr <= 50000);
      assert.ok(p.perks.length > 0);
    }
  });

  it('calculates 50% first-purchase discount accurately and satisfies Firestore math invariant', () => {
    for (const p of ALL_PLUS_PRODUCTS) {
      const discounted = computePrice(p.basePriceInr, true);
      assert.equal(discounted.base, p.basePriceInr);
      assert.equal(discounted.final, Math.round(p.basePriceInr * 0.5));
      assert.equal(discounted.discount, discounted.base - discounted.final);
      assert.ok(Number.isInteger(discounted.final) && discounted.final >= 0);

      const standard = computePrice(p.basePriceInr, false);
      assert.equal(standard.base, p.basePriceInr);
      assert.equal(standard.discount, 0);
      assert.equal(standard.final, p.basePriceInr);
    }

    assert.equal(computePrice(199, true).final, 100);
    assert.equal(computePrice(999, true).final, 500);
    assert.equal(computePrice(99, true).final, 50);
    assert.equal(formatInr(1000), '₹1,000');
    assert.equal(formatInr(500), '₹500');
  });

  it('keeps all payment method labels within Firestore 40-char rule limit', () => {
    for (const label of PAYMENT_METHOD_LABELS) {
      assert.ok(
        label.length >= 1 && label.length <= 40,
        `Label too long (${label.length} chars): ${label}`,
      );
    }
  });
});

describe('Interactive Checkout Validation Rules', () => {
  it('validates UPI IDs properly', () => {
    assert.equal(validateUpiId('ashwin@okaxis'), true);
    assert.equal(validateUpiId('user.name_01@ybl'), true);
    assert.equal(validateUpiId('invalid-upi'), false);
    assert.equal(validateUpiId('a@b'), false);
    assert.equal(validateUpiId('@okicici'), false);
  });

  it('validates card details properly', () => {
    assert.equal(validateCardInput('4111 1111 1111 1111', '08/29', '123', 'Ashwin'), true);
    assert.equal(validateCardInput('378282246310005', '12/30', '1234', 'Ashwin'), true);
    assert.equal(validateCardInput('4111 11', '08/29', '123', 'Ashwin'), false);
    assert.equal(validateCardInput('4111 1111 1111 1111', '13/29', '123', 'Ashwin'), false);
    assert.equal(validateCardInput('4111 1111 1111 1111', '08/29', '12', 'Ashwin'), false);
    assert.equal(validateCardInput('4111 1111 1111 1111', '08/29', '123', '   '), false);
  });

  it('applies entitlements correctly for every Plus product type', () => {
    const baseAccount: PrivateAccountDoc = {
      userId: 'user_test_1',
      email: 'test@example.com',
      preferredLanguage: 'English',
      firstPurchaseUsed: false,
      likesRemaining: 5,
      boostsRemaining: 0,
      revealsRemaining: 0,
      goldTier: 'free',
      goldExpiresAt: '',
      worldwidePassActive: false,
      boostActiveUntil: '',
    };

    const tenLikes = ADDON_PRODUCTS.find((p) => p.id === 'addon_10_likes')!;
    const afterLikes = applyProductEntitlements(baseAccount, tenLikes);
    assert.equal(afterLikes.next.likesRemaining, 15);
    assert.equal(afterLikes.next.firstPurchaseUsed, true);
    assert.equal(afterLikes.price.final, 350);

    const boost = ADDON_PRODUCTS.find((p) => p.id === 'addon_1_boost')!;
    assert.equal(applyProductEntitlements(baseAccount, boost).next.boostsRemaining, 1);

    const reveal = ADDON_PRODUCTS.find((p) => p.id === 'addon_1_reveal')!;
    assert.equal(applyProductEntitlements(baseAccount, reveal).next.revealsRemaining, 1);

    const pass = FLAGSHIP_PLANS.find((p) => p.id === 'worldwide_pass_999')!;
    assert.equal(applyProductEntitlements(baseAccount, pass).next.worldwidePassActive, true);

    const monthly = FLAGSHIP_PLANS.find((p) => p.id === 'gold_monthly_999')!;
    const afterMonthly = applyProductEntitlements(baseAccount, monthly);
    assert.equal(afterMonthly.next.goldTier, 'monthly_999');
    assert.equal(afterMonthly.next.boostsRemaining, 2);
  });

  it('blocks downgrading from active Monthly Gold to any Weekly Gold tier', () => {
    const monthlyAccount: PrivateAccountDoc = {
      userId: 'user_test_monthly',
      email: 'test@example.com',
      preferredLanguage: 'English',
      firstPurchaseUsed: true,
      likesRemaining: 5,
      boostsRemaining: 2,
      revealsRemaining: 0,
      goldTier: 'monthly_999',
      goldExpiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
      worldwidePassActive: false,
      boostActiveUntil: '',
    };

    for (const weekly of WEEKLY_GOLD_OFFERS) {
      assert.throws(
        () => applyProductEntitlements(monthlyAccount, weekly),
        /Downgrading to a weekly plan is not allowed/,
      );
    }

    // Add-ons and Worldwide Pass remain allowed while on Monthly Gold
    const pass = FLAGSHIP_PLANS.find((p) => p.id === 'worldwide_pass_999')!;
    assert.equal(applyProductEntitlements(monthlyAccount, pass).next.worldwidePassActive, true);
    const boost = ADDON_PRODUCTS.find((p) => p.id === 'addon_1_boost')!;
    assert.equal(applyProductEntitlements(monthlyAccount, boost).next.boostsRemaining, 3);
  });
});

describe('Razorpay Backend API Integration Tests', () => {
  it('GET /api/razorpay/config returns safe config without leaking secret', async () => {
    const res = await fetch(`${BASE_URL}/api/razorpay/config`);
    assert.equal(res.status, 200);
    const data = (await res.json()) as Record<string, unknown>;
    assert.equal(typeof data.configured, 'boolean');
    assert.equal(data.currency, 'INR');
    assert.equal('keySecret' in data, false);
    assert.equal('RAZORPAY_KEY_SECRET' in data, false);
  });

  async function postOrder(body: Record<string, unknown>) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await fetch(`${BASE_URL}/api/razorpay/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if ((res.status !== 429 && res.status !== 502) || attempt === 3) return res;
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
    throw new Error('Order request failed after retries.');
  }

  it('POST /api/razorpay/order computes exact INR & paise across weekly, flagship, and add-on tiers', async () => {
    const sampleChecks = [
      { product: WEEKLY_GOLD_OFFERS[0], eligible: true },
      { product: FLAGSHIP_PLANS[0], eligible: false },
      { product: ADDON_PRODUCTS[0], eligible: true },
    ];
    for (const { product, eligible } of sampleChecks) {
      const expectedInr = computePrice(product.basePriceInr, eligible).final;
      const res = await postOrder({
        itemId: product.id,
        firstPurchaseEligible: eligible,
      });
      assert.equal(res.status, 200, `Failed for ${product.id} (eligible=${eligible})`);
      const data = (await res.json()) as {
        mode: string;
        orderId: string;
        amountPaise: number;
        amountInr: number;
        currency: string;
        itemLabel: string;
        receipt: string;
      };
      assert.ok(['sandbox', 'live'].includes(data.mode));
      assert.equal(data.currency, 'INR');
      assert.equal(data.amountInr, expectedInr);
      assert.equal(data.amountPaise, expectedInr * 100);
      assert.equal(data.itemLabel, product.label);
      assert.ok(data.orderId.length > 0 && data.orderId.length <= 80);
      assert.ok(data.receipt.length > 0 && data.receipt.length <= 40);
      await new Promise((r) => setTimeout(r, 600));
    }
  });

  it('POST /api/razorpay/order rejects invalid/prototype product IDs and ignores spoofed amounts', async () => {
    for (const badId of ['unknown_plan', '', '__proto__', 'constructor', 'toString']) {
      const res = await fetch(`${BASE_URL}/api/razorpay/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: badId, firstPurchaseEligible: false }),
      });
      assert.equal(res.status, 400, `Expected 400 for itemId=${badId}`);
    }

    const spoofRes = await postOrder({
      itemId: 'gold_monthly_999',
      firstPurchaseEligible: false,
      amount: 1,
      amountPaise: 100,
      basePriceInr: 1,
      finalPriceInr: 1,
    });
    assert.equal(spoofRes.status, 200);
    const spoofData = (await spoofRes.json()) as { amountInr: number; amountPaise: number };
    assert.equal(spoofData.amountInr, 999);
    assert.equal(spoofData.amountPaise, 99900);
  });

  it('POST /api/razorpay/verify rejects missing fields and enforces configured server secret', async () => {
    const missingRes = await fetch(`${BASE_URL}/api/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ razorpay_order_id: 'order_123' }),
    });
    assert.equal(missingRes.status, 400);

    const cfgRes = await fetch(`${BASE_URL}/api/razorpay/config`);
    const cfg = (await cfgRes.json()) as { configured: boolean };

    const verifyRes = await fetch(`${BASE_URL}/api/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        razorpay_order_id: 'order_test_123',
        razorpay_payment_id: 'pay_test_456',
        razorpay_signature: crypto.randomBytes(32).toString('hex'),
      }),
    });
    if (cfg.configured) {
      assert.equal(verifyRes.status, 400);
    } else {
      assert.equal(verifyRes.status, 503);
    }
  });
});
