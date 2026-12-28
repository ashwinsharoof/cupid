import { Check, Crown, Globe2, Sparkles, Zap } from 'lucide-react';
import {
  ADDON_PRODUCTS,
  FLAGSHIP_PLANS,
  WEEKLY_GOLD_OFFERS,
  computePrice,
  formatInr,
} from '../data/catalog';
import type { PrivateAccountDoc, StoreProduct } from '../types';

interface StoreViewProps {
  privateAccount: PrivateAccountDoc;
  selectedWeeklyId: string;
  onSelectWeeklyId: (id: string) => void;
  onBuyProduct: (product: StoreProduct) => void;
}

export function StoreView({
  privateAccount,
  selectedWeeklyId,
  onSelectWeeklyId,
  onBuyProduct,
}: StoreViewProps) {
  const firstPurchaseEligible = !privateAccount.firstPurchaseUsed;
  const hasMonthlyGold = privateAccount.goldTier === 'monthly_999';
  const activeWeekly =
    WEEKLY_GOLD_OFFERS.find((p) => p.id === selectedWeeklyId) || WEEKLY_GOLD_OFFERS[0];
  const weeklyPricing = computePrice(activeWeekly.basePriceInr, firstPurchaseEligible);

  return (
    <div className="space-y-8 pb-6">
      {/* Header & First-Purchase Welcome Offer */}
      <div className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f5f2fa]">
            Cupid Plus &amp; add-ons
          </h2>
          <p className="text-sm text-[#a199b5]">
            Flexible Indian Rupee plans, standalone Worldwide Pass, or one-time boosts and reveals.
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
                Applied automatically at checkout across Cupid Gold, the Worldwide Pass, and all add-ons.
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
            <p className="text-xs text-[#a199b5]">Worldwide Pass</p>
            <p className="font-display text-xl font-bold text-white">
              {privateAccount.worldwidePassActive ? 'Active' : 'Locked'}
            </p>
          </div>
        </div>
      </div>

      {/* Cupid Gold Weekly Promotional Tiers */}
      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-amber-300 text-sm font-semibold">
            <Crown className="w-4 h-4" />
            <span>Cupid Gold · Weekly &amp; promotional tiers</span>
          </div>
          <p className="text-xs text-[#a199b5]">
            Select an eligible weekly offer tier priced at ₹199, ₹299, ₹499, or ₹599.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {WEEKLY_GOLD_OFFERS.map((tier) => {
            const active = tier.id === activeWeekly.id;
            const pricing = computePrice(tier.basePriceInr, firstPurchaseEligible);
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => onSelectWeeklyId(tier.id)}
                className={`rounded-2xl p-4 text-left transition-all border ${
                  active
                    ? 'bg-rose-500/14 border-rose-400/60 shadow-lg shadow-rose-950/30'
                    : 'glass-subtle hover:bg-white/8 border-white/10'
                }`}
              >
                <p className="text-[11px] font-medium text-rose-300 truncate">
                  {tier.offerTag}
                </p>
                <div className="flex items-baseline gap-1.5 mt-1.5 tabular-nums">
                  <span className="font-display text-2xl font-bold text-white">
                    {formatInr(pricing.final)}
                  </span>
                  <span className="text-xs text-[#a199b5]">/wk</span>
                </div>
                {firstPurchaseEligible && (
                  <p className="text-xs text-[#766d8c] line-through tabular-nums">
                    {formatInr(pricing.base)}/wk
                  </p>
                )}
                <p className="text-[11px] text-[#a199b5] mt-2 leading-snug">
                  {tier.eligibilityNote}
                </p>
              </button>
            );
          })}
        </div>

        <div className="glass-panel rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h3 className="font-display text-lg font-bold text-white">
              {activeWeekly.label}
            </h3>
            <p className="text-xs text-[#a199b5]">
              {hasMonthlyGold
                ? 'Included with your active Monthly Gold plan — weekly downgrades are disabled.'
                : activeWeekly.perks.join(' · ')}
            </p>
          </div>
          <button
            type="button"
            disabled={hasMonthlyGold}
            onClick={() => onBuyProduct(activeWeekly)}
            className={`min-h-[46px] px-5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 tabular-nums transition-all ${
              hasMonthlyGold
                ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 cursor-default'
                : 'rose-violet-gradient text-white hover:opacity-95'
            }`}
          >
            {hasMonthlyGold
              ? 'Included in Monthly Gold'
              : `Get weekly for ${formatInr(weeklyPricing.final)}`}
          </button>
        </div>
      </section>

      {/* Flagship Monthly & Worldwide Pass */}
      <section className="grid md:grid-cols-2 gap-4">
        {FLAGSHIP_PLANS.map((plan) => {
          const pricing = computePrice(plan.basePriceInr, firstPurchaseEligible);
          const isActivePass =
            plan.grantsWorldwidePass && privateAccount.worldwidePassActive;
          const isActiveMonthly =
            plan.goldTier === 'monthly_999' &&
            privateAccount.goldTier === 'monthly_999';

          return (
            <div
              key={plan.id}
              className="glass-panel rounded-3xl p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-violet-300 flex items-center gap-1.5">
                      {plan.grantsWorldwidePass ? (
                        <Globe2 className="w-3.5 h-3.5" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{plan.offerTag}</span>
                    </p>
                    <h3 className="font-display text-xl font-bold text-white">
                      {plan.label}
                    </h3>
                    <p className="text-xs text-[#a199b5]">{plan.subtitle}</p>
                  </div>
                </div>

                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="font-display text-3xl font-bold text-white">
                    {formatInr(pricing.final)}
                  </span>
                  <span className="text-xs text-[#a199b5]">{plan.cadence}</span>
                  {firstPurchaseEligible && (
                    <span className="text-sm text-[#766d8c] line-through">
                      {formatInr(pricing.base)}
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
                disabled={isActivePass || isActiveMonthly}
                onClick={() => onBuyProduct(plan)}
                className={`min-h-[48px] w-full rounded-2xl text-sm font-semibold transition-all tabular-nums ${
                  isActivePass || isActiveMonthly
                    ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 cursor-default'
                    : 'rose-violet-gradient text-white hover:opacity-95'
                }`}
              >
                {isActivePass || isActiveMonthly
                  ? 'Currently active'
                  : `Unlock for ${formatInr(pricing.final)}`}
              </button>
            </div>
          );
        })}
      </section>

      {/* One-Time Add-Ons */}
      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-rose-300 text-sm font-semibold">
            <Zap className="w-4 h-4" />
            <span>One-time add-ons</span>
          </div>
          <p className="text-xs text-[#a199b5]">
            No subscription required. Purchase individual likes, boosts, or reveals whenever needed.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ADDON_PRODUCTS.map((addon) => {
            const pricing = computePrice(addon.basePriceInr, firstPurchaseEligible);
            return (
              <div
                key={addon.id}
                className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-base text-white">
                      {addon.label}
                    </h3>
                    {addon.offerTag && (
                      <span className="text-[11px] font-medium text-emerald-300">
                        {addon.offerTag}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#a199b5] leading-relaxed">
                    {addon.subtitle}
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="font-display text-2xl font-bold text-white">
                      {formatInr(pricing.final)}
                    </span>
                    {firstPurchaseEligible && (
                      <span className="text-xs text-[#766d8c] line-through">
                        {formatInr(pricing.base)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onBuyProduct(addon)}
                    className="w-full min-h-[42px] rounded-xl bg-white/10 hover:bg-white/16 border border-white/12 text-xs font-semibold text-white transition-colors tabular-nums"
                  >
                    Buy for {formatInr(pricing.final)}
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
