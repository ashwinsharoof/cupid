import { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { computePrice, formatMoney, getProductBasePrice } from '../data/catalog';
import type { CurrencyCode, StoreProduct } from '../types';

export interface PaymentConfirmation {
  paymentMethod: string;
  paymentProvider: 'razorpay' | 'razorpay_sandbox';
  paymentRef: string;
  orderRef: string;
}

interface CheckoutModalProps {
  product: StoreProduct;
  currency: CurrencyCode;
  firstPurchaseEligible: boolean;
  userEmail: string;
  userName: string;
  processing: boolean;
  onClose: () => void;
  onConfirm: (product: StoreProduct, meta: PaymentConfirmation) => Promise<void>;
}

type PaymentTab = 'upi' | 'card' | 'netbanking' | 'wallet';

type RazorpayConfig = {
  configured: boolean;
  keyId: string | null;
};

type RazorpayHandlerResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayInstance = {
  open: () => void;
  on: (event: string, handler: (resp: { error?: { description?: string } }) => void) => void;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const UPI_APPS = [
  { id: 'GPay', label: 'Google Pay', short: 'G' },
  { id: 'PhonePe', label: 'PhonePe', short: 'Pe' },
  { id: 'Paytm', label: 'Paytm', short: 'P' },
  { id: 'BHIM', label: 'BHIM UPI', short: 'B' },
];

const BANKS = ['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Mahindra', 'Yes Bank'];

const WALLETS_INR = ['Paytm Wallet', 'Amazon Pay', 'PhonePe Wallet', 'Mobikwik'];
const WALLETS_USD = ['Apple Pay', 'Google Pay', 'PayPal', 'Link'];

function formatCardNumber(raw: string): string {
  return raw
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(.{4})/g, '$1 ')
    .trim();
}

function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function loadRazorpayScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function generateSandboxPaymentId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let suffix = '';
  const bytes = new Uint8Array(12);
  window.crypto.getRandomValues(bytes);
  for (let i = 0; i < bytes.length; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `pay_sbx_${suffix}`;
}

export function CheckoutModal({
  product,
  currency,
  firstPurchaseEligible,
  userEmail,
  userName,
  processing,
  onClose,
  onConfirm,
}: CheckoutModalProps) {
  const pricing = computePrice(getProductBasePrice(product, currency), firstPurchaseEligible);
  const walletOptions = currency === 'USD' ? WALLETS_USD : WALLETS_INR;

  const [step, setStep] = useState<'select' | 'processing' | 'success'>('select');
  const [tab, setTab] = useState<PaymentTab>(currency === 'USD' ? 'card' : 'upi');
  const [upiMode, setUpiMode] = useState<'app' | 'id' | 'qr'>('app');
  const [selectedUpiApp, setSelectedUpiApp] = useState(UPI_APPS[0].id);
  const [upiId, setUpiId] = useState('');

  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardName, setCardName] = useState(userName);

  const [selectedBank, setSelectedBank] = useState(BANKS[0]);
  const [selectedWallet, setSelectedWallet] = useState(walletOptions[0]);

  const [error, setError] = useState<string | null>(null);
  const [processingLabel, setProcessingLabel] = useState('Connecting to Razorpay…');
  const [razorpayConfig, setRazorpayConfig] = useState<RazorpayConfig>({
    configured: false,
    keyId: null,
  });
  const [receipt, setReceipt] = useState<PaymentConfirmation | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/razorpay/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RazorpayConfig | null) => {
        if (active && data && typeof data.configured === 'boolean') {
          setRazorpayConfig(data);
        }
      })
      .catch(() => {
        // Keep sandbox checkout active when config endpoint is unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const getMethodLabel = (): string => {
    if (tab === 'upi') {
      if (upiMode === 'app') return `UPI · ${selectedUpiApp}`;
      if (upiMode === 'qr') return 'UPI · QR Code';
      return 'UPI ID';
    }
    if (tab === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      const last4 = digits.slice(-4);
      return last4.length === 4 ? `Card ••${last4}` : 'Card';
    }
    if (tab === 'netbanking') return `Netbanking · ${selectedBank}`;
    return selectedWallet;
  };

  const validateSelectedMethod = (): string | null => {
    if (tab === 'upi' && upiMode === 'id') {
      const trimmed = upiId.trim();
      if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/.test(trimmed)) {
        return 'Enter a valid UPI ID (for example: name@okaxis or name@ybl).';
      }
    }
    if (tab === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 13 || digits.length > 16) {
        return 'Enter a valid card number (13–16 digits).';
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry)) {
        return 'Enter a valid expiry date in MM/YY format.';
      }
      if (!/^\d{3,4}$/.test(cardCvv)) {
        return 'Enter a 3- or 4-digit CVV.';
      }
      if (!cardName.trim()) {
        return 'Enter the name on the card.';
      }
    }
    return null;
  };

  const handlePayWithLiveRazorpay = async () => {
    setError(null);
    setProcessingLabel('Creating secure Razorpay order…');
    setStep('processing');
    try {
      const scriptReady = await loadRazorpayScript();
      if (!scriptReady || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout. Check your internet connection.');
      }

      const orderRes = await fetch('/api/razorpay/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: product.id,
          firstPurchaseEligible,
          currency,
        }),
      });
      const orderData = (await orderRes.json()) as {
        mode?: string;
        keyId?: string;
        orderId?: string;
        amountPaise?: number;
        amountMinor?: number;
        currency?: string;
        error?: string;
      };
      if (!orderRes.ok || !orderData.orderId || !orderData.keyId) {
        throw new Error(orderData.error || 'Could not initialize Razorpay order.');
      }

      await new Promise<void>((resolve, reject) => {
        const RazorpayCtor = window.Razorpay;
        if (!RazorpayCtor) {
          reject(new Error('Razorpay checkout unavailable.'));
          return;
        }
        const rzp = new RazorpayCtor({
          key: orderData.keyId,
          amount: orderData.amountMinor ?? orderData.amountPaise,
          currency: orderData.currency || currency,
          name: 'Cupid',
          description: product.label,
          order_id: orderData.orderId,
          prefill: {
            name: userName,
            email: userEmail,
          },
          theme: {
            color: '#e11d74',
          },
          modal: {
            ondismiss: () => {
              reject(new Error('Payment cancelled.'));
            },
          },
          handler: async (resp: RazorpayHandlerResponse) => {
            try {
              setProcessingLabel('Verifying Razorpay signature…');
              const verifyRes = await fetch('/api/razorpay/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(resp),
              });
              const verifyData = (await verifyRes.json()) as {
                verified?: boolean;
                error?: string;
              };
              if (!verifyRes.ok || !verifyData.verified) {
                reject(new Error(verifyData.error || 'Payment verification failed.'));
                return;
              }
              const meta: PaymentConfirmation = {
                paymentMethod: 'Razorpay',
                paymentProvider: 'razorpay',
                paymentRef: resp.razorpay_payment_id,
                orderRef: resp.razorpay_order_id,
              };
              await onConfirm(product, meta);
              setReceipt(meta);
              setStep('success');
              resolve();
            } catch (err) {
              reject(err instanceof Error ? err : new Error('Payment verification failed.'));
            }
          },
        });
        rzp.on('payment.failed', (failure) => {
          reject(new Error(failure.error?.description || 'Razorpay payment failed.'));
        });
        rzp.open();
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment could not be completed.');
      setStep('select');
    }
  };

  const handlePayInteractive = async () => {
    const validationError = validateSelectedMethod();
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    const methodLabel = getMethodLabel();
    setProcessingLabel(`Authorizing via Razorpay · ${methodLabel}…`);
    setStep('processing');

    try {
      const orderRes = await fetch('/api/razorpay/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: product.id,
          firstPurchaseEligible,
          currency,
        }),
      });
      const orderData = (await orderRes.json()) as {
        orderId?: string;
        error?: string;
      };
      if (!orderRes.ok || !orderData.orderId) {
        throw new Error(orderData.error || 'Could not create Razorpay order.');
      }

      // Brief authorization step for realistic interactive feedback
      await new Promise((resolve) => window.setTimeout(resolve, 1100));

      const meta: PaymentConfirmation = {
        paymentMethod: methodLabel,
        paymentProvider: 'razorpay_sandbox',
        paymentRef: generateSandboxPaymentId(),
        orderRef: orderData.orderId,
      };
      await onConfirm(product, meta);
      setReceipt(meta);
      setStep('success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment could not be completed.');
      setStep('select');
    }
  };

  const methodTabs: Array<{ id: PaymentTab; label: string; icon: typeof Smartphone }> =
    currency === 'USD'
      ? [
          { id: 'card', label: 'Card', icon: CreditCard },
          { id: 'wallet', label: 'Wallet', icon: Wallet },
        ]
      : [
          { id: 'upi', label: 'UPI', icon: Smartphone },
          { id: 'card', label: 'Card', icon: CreditCard },
          { id: 'netbanking', label: 'Netbanking', icon: Building2 },
          { id: 'wallet', label: 'Wallet', icon: Wallet },
        ];

  const isBusy = processing || step === 'processing';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => !isBusy && onClose()}
    >
      <div
        className="w-full max-w-md bg-[#11071b] border border-fuchsia-300/18 rounded-t-[28px] sm:rounded-[28px] max-h-[92svh] flex flex-col overflow-hidden shadow-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Branded Razorpay Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#240d39] via-[#1b0b2d] to-[#131937] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl rose-violet-gradient flex items-center justify-center text-white font-display font-extrabold text-base shrink-0 shadow-lg shadow-fuchsia-950/50">
              C
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-sm font-bold text-white truncate">
                  Cupid Checkout
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/25 shrink-0">
                  Razorpay
                </span>
              </div>
              <p className="text-[11px] text-[#b5a7c8] truncate tabular-nums">
                {product.label} · {formatMoney(pricing.final, currency)}
              </p>
            </div>
          </div>
          {step !== 'processing' && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close checkout"
              className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[#b5a7c8] hover:bg-white/10 hover:text-white shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        {step === 'processing' ? (
          <div className="p-10 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center mx-auto">
              <Loader2 className="w-7 h-7 text-sky-300 animate-spin" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-white">
                Processing payment
              </h3>
              <p className="text-xs text-[#b5a7c8]">{processingLabel}</p>
            </div>
            <p className="text-[11px] text-[#7e7294]">
              Please keep this window open while we confirm your transaction.
            </p>
          </div>
        ) : step === 'success' && receipt ? (
          <div className="p-6 space-y-5">
            <div className="text-center space-y-2.5 pt-2">
              <div className="w-14 h-14 rounded-full bg-emerald-500/18 border border-emerald-400/40 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              </div>
              <h3 className="font-display text-xl font-bold text-white">
                Payment successful
              </h3>
              <p className="text-xs text-[#b5a7c8]">
                {product.label} is now active on your Cupid account.
              </p>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#a199b5]">Amount paid</span>
                <span className="font-display text-base font-bold text-white tabular-nums">
                  {formatMoney(pricing.final, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/8">
                <span className="text-[#a199b5]">Method</span>
                <span className="text-white font-medium truncate">{receipt.paymentMethod}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#a199b5]">Payment ID</span>
                <span className="text-emerald-300 font-mono text-[11px] truncate">
                  {receipt.paymentRef}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#a199b5]">Order ID</span>
                <span className="text-[#d8d1e6] font-mono text-[11px] truncate">
                  {receipt.orderRef}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rose-violet-gradient w-full min-h-[48px] rounded-2xl text-sm font-semibold text-white hover:opacity-95 transition-opacity"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="overflow-y-auto no-scrollbar p-5 space-y-5">
            {/* Compact Order Summary */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#a199b5]">
                <span>{product.label}</span>
                <span className={`tabular-nums ${firstPurchaseEligible ? 'line-through' : 'text-white'}`}>
                  {formatMoney(pricing.base, currency)}
                  {product.cadence ? ` ${product.cadence}` : ''}
                </span>
              </div>
              {firstPurchaseEligible && (
                <div className="flex items-center justify-between text-emerald-300">
                  <span>50% welcome discount</span>
                  <span className="tabular-nums font-medium">−{formatMoney(pricing.discount, currency)}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <span className="font-medium text-white">Total payable</span>
                <span className="font-display text-lg font-bold text-white tabular-nums">
                  {formatMoney(pricing.final, currency)}
                </span>
              </div>
              {product.perks.length > 0 && (
                <div className="pt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#b5a7c8]">
                  {product.perks.slice(0, 2).map((perk) => (
                    <span key={perk} className="inline-flex items-center gap-1">
                      <Check className="w-3 h-3 text-fuchsia-400 shrink-0" />
                      <span>{perk}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {razorpayConfig.configured ? (
              <div className="space-y-3">
                <p className="text-xs text-[#b5a7c8] bg-sky-500/10 border border-sky-400/25 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0" />
                  <span>
                    Live Razorpay Checkout is ready — supports UPI, Cards, Netbanking &amp; Wallets.
                  </span>
                </p>
                <button
                  type="button"
                  onClick={handlePayWithLiveRazorpay}
                  disabled={isBusy}
                  className="rose-violet-gradient w-full min-h-[50px] rounded-2xl text-sm font-semibold text-white hover:opacity-95 transition-opacity disabled:opacity-60 inline-flex items-center justify-center gap-2 tabular-nums"
                >
                  <Lock className="w-4 h-4" />
                  <span>Pay {formatMoney(pricing.final, currency)} with Razorpay</span>
                </button>
              </div>
            ) : (
              <>
                {/* Payment Method Tabs */}
                <div className="space-y-3">
                  <div className={`grid gap-1.5 bg-white/4 p-1 rounded-2xl border border-white/8 ${currency === 'USD' ? 'grid-cols-2' : 'grid-cols-4'}`}>
                    {methodTabs.map(({ id, label, icon: Icon }) => {
                      const active = tab === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setTab(id);
                            setError(null);
                          }}
                          className={`min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-all ${
                            active
                              ? 'rose-violet-gradient text-white shadow-md shadow-fuchsia-950/40'
                              : 'text-[#a199b5] hover:text-white hover:bg-white/6'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* UPI Panel */}
                  {tab === 'upi' && (
                    <div className="space-y-3">
                      <div className="flex gap-1.5">
                        {[
                          { id: 'app' as const, label: 'UPI Apps' },
                          { id: 'id' as const, label: 'Enter UPI ID' },
                          { id: 'qr' as const, label: 'Show QR' },
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setUpiMode(m.id);
                              setError(null);
                            }}
                            className={`flex-1 min-h-[34px] rounded-xl text-[11px] font-medium border transition-colors ${
                              upiMode === m.id
                                ? 'bg-fuchsia-500/20 border-fuchsia-400/50 text-white'
                                : 'bg-white/4 border-white/10 text-[#a199b5] hover:text-white'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>

                      {upiMode === 'app' && (
                        <div className="grid grid-cols-2 gap-2">
                          {UPI_APPS.map((app) => {
                            const active = selectedUpiApp === app.id;
                            return (
                              <button
                                key={app.id}
                                type="button"
                                onClick={() => setSelectedUpiApp(app.id)}
                                className={`min-h-[48px] px-3 rounded-xl border flex items-center gap-2.5 text-left transition-all ${
                                  active
                                    ? 'bg-fuchsia-500/18 border-fuchsia-400/60 text-white'
                                    : 'bg-white/4 border-white/10 text-[#b5a7c8] hover:text-white'
                                }`}
                              >
                                <span className="w-7 h-7 rounded-lg bg-white/12 flex items-center justify-center text-xs font-bold text-white shrink-0">
                                  {app.short}
                                </span>
                                <span className="text-xs font-medium truncate">{app.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {upiMode === 'id' && (
                        <label className="block space-y-1.5">
                          <span className="text-xs text-[#b5a7c8]">UPI ID / VPA</span>
                          <input
                            type="text"
                            value={upiId}
                            onChange={(e) => {
                              setUpiId(e.target.value);
                              setError(null);
                            }}
                            placeholder="yourname@okaxis"
                            className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-fuchsia-400/70"
                          />
                        </label>
                      )}

                      {upiMode === 'qr' && (
                        <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center gap-4">
                          <div className="w-20 h-20 rounded-xl bg-white p-2 flex items-center justify-center shrink-0">
                            <QrCode className="w-full h-full text-[#140a21]" />
                          </div>
                          <div className="space-y-1 min-w-0">
                            <p className="text-xs font-semibold text-white">
                              Preview UPI QR · {formatMoney(pricing.final, currency)}
                            </p>
                            <p className="text-[11px] text-[#a199b5] leading-relaxed">
                              In test mode, tap the button below after scanning to confirm this order.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Card Panel */}
                  {tab === 'card' && (
                    <div className="space-y-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#b5a7c8]">Card number</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={cardNumber}
                          onChange={(e) => {
                            setCardNumber(formatCardNumber(e.target.value));
                            setError(null);
                          }}
                          placeholder="4111 1111 1111 1111"
                          className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white tabular-nums tracking-wide focus:outline-none focus:border-fuchsia-400/70"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="block space-y-1">
                          <span className="text-[11px] text-[#b5a7c8]">Expiry (MM/YY)</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={cardExpiry}
                            onChange={(e) => {
                              setCardExpiry(formatExpiry(e.target.value));
                              setError(null);
                            }}
                            placeholder="08/29"
                            className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white tabular-nums focus:outline-none focus:border-fuchsia-400/70"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] text-[#b5a7c8]">CVV</span>
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={4}
                            value={cardCvv}
                            onChange={(e) => {
                              setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4));
                              setError(null);
                            }}
                            placeholder="•••"
                            className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white tabular-nums focus:outline-none focus:border-fuchsia-400/70"
                          />
                        </label>
                      </div>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#b5a7c8]">Name on card</span>
                        <input
                          type="text"
                          value={cardName}
                          onChange={(e) => setCardName(e.target.value)}
                          placeholder="Full name"
                          className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-fuchsia-400/70"
                        />
                      </label>
                      <p className="text-[10px] text-[#8d81a4]">
                        Test mode only — card numbers are never stored or sent to our server.
                      </p>
                    </div>
                  )}

                  {/* Netbanking Panel */}
                  {tab === 'netbanking' && (
                    <div className="grid grid-cols-2 gap-2">
                      {BANKS.map((bank) => {
                        const active = selectedBank === bank;
                        return (
                          <button
                            key={bank}
                            type="button"
                            onClick={() => setSelectedBank(bank)}
                            className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium text-left truncate transition-all ${
                              active
                                ? 'bg-fuchsia-500/18 border-fuchsia-400/60 text-white'
                                : 'bg-white/4 border-white/10 text-[#b5a7c8] hover:text-white'
                            }`}
                          >
                            {bank}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Wallet Panel */}
                  {tab === 'wallet' && (
                    <div className="grid grid-cols-2 gap-2">
                      {walletOptions.map((wallet) => {
                        const active = selectedWallet === wallet;
                        return (
                          <button
                            key={wallet}
                            type="button"
                            onClick={() => setSelectedWallet(wallet)}
                            className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium text-left truncate transition-all ${
                              active
                                ? 'bg-fuchsia-500/18 border-fuchsia-400/60 text-white'
                                : 'bg-white/4 border-white/10 text-[#b5a7c8] hover:text-white'
                            }`}
                          >
                            {wallet}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {error && (
                  <p className="text-xs text-rose-300 bg-rose-500/12 border border-rose-500/30 rounded-xl px-3.5 py-2.5">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  onClick={handlePayInteractive}
                  disabled={isBusy}
                  className="rose-violet-gradient w-full min-h-[50px] rounded-2xl text-sm font-semibold text-white hover:opacity-95 transition-opacity disabled:opacity-60 inline-flex items-center justify-center gap-2 tabular-nums shadow-lg shadow-fuchsia-950/50"
                >
                  <Lock className="w-4 h-4" />
                  <span>Pay {formatMoney(pricing.final, currency)} · {getMethodLabel()}</span>
                </button>

                <p className="text-[11px] text-[#9286a8] flex items-start gap-2 bg-white/4 rounded-xl px-3 py-2 border border-white/8">
                  <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                  <span>
                    Razorpay test checkout mode. No real money is charged; add{' '}
                    <span className="text-[#d8d1e6]">RAZORPAY_KEY_ID</span> &amp;{' '}
                    <span className="text-[#d8d1e6]">RAZORPAY_KEY_SECRET</span> in Secrets to switch to live payments.
                  </span>
                </p>
              </>
            )}

            {razorpayConfig.configured && error && (
              <p className="text-xs text-rose-300 bg-rose-500/12 border border-rose-500/30 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
