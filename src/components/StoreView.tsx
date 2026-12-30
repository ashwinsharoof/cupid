import { Check, Crown, Sparkles, Zap } from 'lucide-react';
import {
  ADDON_PRODUCTS,
  FLAGSHIP_PLANS,
  WEEKLY_GOLD_OFFERS,
  computePrice,
  formatMoney,
  getProductBasePrice,
} from '../data/catalog';
import type { CurrencyCode, GoldTier, PrivateAccountDoc, StoreProduct } from '../types';

interface StoreViewProps {
  privateAccount: PrivateAccountDoc;
  currency: CurrencyCode;
  onBuyProduct: (product: StoreProduct) => void;
}

function getTierRank(tier: GoldTier): number {
  if (tier === 'yearly_7999') return 3;
  if (tier === 'monthly_699' || tier === 'monthly_999') return 2;
  if (tier !== 'free') return 1;
  return 0;
}

export function StoreView({ privateAccount, currency, onBuyProduct }: StoreViewProps) {
  const firstPurchaseEligible = !privateAccount.firstPurchaseUsed;
  const plusPlans = [...WEEKLY_GOLD_OFFERS, ...FLAGSHIP_PLANS];
  const currentRank = getTierRank(privateAccount.goldTier);

  return (
    <div className="space-y-8 pb-6">
      {/* Header & First-Purchase Welcome Offer */}
      <div className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f5f2fa]">
            Cupid Plus &amp; add-ons
          </h2>
          <p className="text-sm text-[#a199b5]">
            Choose a Weekly, Monthly, or Yearly full-access plan — or grab a single like, boost, or reveal.{' '}
            <span className="text-[#d8d1e6]">
              {currency === 'USD'
                ? 'International pricing in USD ($).'
                : 'India pricing in INR (₹).'}
            </span>
          </p>
        </div>

        {firstPurchaseEligible && (
          <div className="rose-violet-gradient rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl shadow-rose-950/35">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-white/90 tracking-wide">
                New user welcome offer
              </p>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                50% off your first purchase
              </h3>
              <p className="text-sm text-white/85">
                Applied automatically at checkout on Weekly, Monthly, Yearly Plus plans, and all add-ons.
              </p>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <p className="font-display text-3xl font-extrabold text-white tabular-nums">
                50% OFF
              </p>
              <p className="text-xs text-white/80">Single-use welcome rate</p>
            </div>
          </div>
        )}

        {/* Current Balances Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="glass-subtle rounded-2xl p-4 space-y-0.5">
            <p className="text-xs text-[#a199b5]">Likes balance</p>
            <p className="font-display text-xl font-bold text-white tabular-nums">
              {privateAccount.goldTier !== 'free' ? 'Unlimited' : privateAccount.likesRemaining}
            </p>
          </div>
          <div className="glass-subtle rounded-2xl p-4 space-y-0.5">
            <p className="text-xs text-[#a199b5]">Reveals</p>
            <p className="font-display text-xl font-bold text-white tabular-nums">
              {privateAccount.goldTier !== 'free' ? 'All' : privateAccount.revealsRemaining}
            </p>
          </div>
          <div className="glass-subtle rounded-2xl p-4 space-y-0.5">
            <p className="text-xs text-[#a199b5]">Profile boosts</p>
            <p className="font-display text-xl font-bold text-white tabular-nums">
              {privateAccount.boostsRemaining}
            </p>
          </div>
          <div className="glass-subtle rounded-2xl p-4 space-y-0.5">
            <p className="text-xs text-[#a199b5]">Speed &amp; Global</p>
            <p className="font-display text-xl font-bold text-white">
              {privateAccount.goldTier !== 'free' || privateAccount.worldwidePassActive
                ? 'Active'
                : 'Limited'}
            </p>
          </div>
        </div>
      </div>

      {/* Cupid Plus Full-Access Plans */}
      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-amber-300 text-sm font-semibold">
            <Crown className="w-4 h-4" />
            <span>Cupid Plus · Full-access membership</span>
          </div>
          <p className="text-xs text-[#a199b5]">
            Every Plus plan includes unlimited likes, unlimited chat &amp; live translation, Blind Speed Chat (5–20 km), reveals, and worldwide access.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {plusPlans.map((plan) => {
            const pricing = computePrice(getProductBasePrice(plan, currency), firstPurchaseEligible);
            const planRank = plan.goldTier ? getTierRank(plan.goldTier) : 0;
            const isCurrentPlan =
              plan.goldTier !== undefined &&
              (privateAccount.goldTier === plan.goldTier ||
                (plan.goldTier === 'monthly_699' &&
                  privateAccount.goldTier === 'monthly_999'));
            const isLowerThanCurrent = currentRank > planRank;
            const isPopular = plan.id === 'gold_monthly_699';
            const isBestValue = plan.id === 'gold_yearly_7999';

            return (
              <div
                key={plan.id}
                className={`rounded-3xl p-6 flex flex-col justify-between gap-5 transition-all border ${
                  isPopular
                    ? 'bg-gradient-to-b from-rose-500/14 via-fuchsia-500/8 to-transparent border-rose-400/50 shadow-xl shadow-rose-950/30'
                    : isBestValue
                      ? 'glass-panel border-violet-400/35'
                      : 'glass-panel border-white/10'
                }`}
              >
                <div className="space-y-4">
                  <div className="space-y-1">
                    <p
                      className={`text-xs font-medium flex items-center gap-1.5 ${
                        isPopular
                          ? 'text-rose-300'
                          : isBestValue
                            ? 'text-amber-300'
                            : 'text-violet-300'
                      }`}
                    >
                      {isPopular || isBestValue ? (
                        <Sparkles className="w-3.5 h-3.5" />
                      ) : (
                        <Crown className="w-3.5 h-3.5" />
                      )}
                      <span>{plan.offerTag}</span>
                    </p>
                    <h3 className="font-display text-xl font-bold text-white">
                      {plan.label}
                    </h3>
                    <p className="text-xs text-[#a199b5]">{plan.subtitle}</p>
                  </div>

                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="font-display text-3xl font-bold text-white">
                      {formatMoney(pricing.final, currency)}
                    </span>
                    <span className="text-xs text-[#a199b5]">{plan.cadence}</span>
                    {firstPurchaseEligible && (
                      <span className="text-sm text-[#766d8c] line-through">
                        {formatMoney(pricing.base, currency)}
                      </span>
                    )}
                  </div>

                  <ul className="space-y-2 border-t border-white/10 pt-4">
                    {plan.perks.map((perk) => (
                      <li key={perk} className="flex items-start gap-2 text-sm text-[#d8d1e6]">
                        <Check className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrentPlan || isLowerThanCurrent}
                  onClick={() => onBuyProduct(plan)}
                  className={`min-h-[48px] w-full rounded-2xl text-sm font-semibold transition-all tabular-nums ${
                    isCurrentPlan || isLowerThanCurrent
                      ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 cursor-default'
                      : isPopular
                        ? 'rose-violet-gradient text-white hover:opacity-95'
                        : 'bg-white/12 hover:bg-white/18 border border-white/15 text-white'
                  }`}
                >
                  {isCurrentPlan
                    ? 'Currently active'
                    : isLowerThanCurrent
                      ? 'Included in current plan'
                      : `Get Plus · ${formatMoney(pricing.final, currency)}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* One-Time Add-Ons */}
      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-rose-300 text-sm font-semibold">
            <Zap className="w-4 h-4" />
            <span>One-time add-ons</span>
          </div>
          <p className="text-xs text-[#a199b5]">
            No subscription required. Pick up 1 Like, 1 Profile Boost, or 1 Reveal whenever you need it.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          {ADDON_PRODUCTS.map((addon) => {
            const pricing = computePrice(getProductBasePrice(addon, currency), firstPurchaseEligible);
            return (
              <div
                key={addon.id}
                className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <h3 className="font-display font-bold text-base text-white">
                    {addon.label}
                  </h3>
                  <p className="text-xs text-[#a199b5] leading-relaxed">
                    {addon.subtitle}
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="font-display text-2xl font-bold text-white">
                      {formatMoney(pricing.final, currency)}
                    </span>
                    {firstPurchaseEligible && (
                      <span className="text-xs text-[#766d8c] line-through">
                        {formatMoney(pricing.base, currency)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onBuyProduct(addon)}
                    className="w-full min-h-[42px] rounded-xl bg-white/10 hover:bg-white/16 border border-white/12 text-xs font-semibold text-white transition-colors tabular-nums"
                  >
                    Buy for {formatMoney(pricing.final, currency)}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
