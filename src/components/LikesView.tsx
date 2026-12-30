import { Eye, Heart, Lock, ShieldCheck } from 'lucide-react';
import { computePrice, formatDistance, formatMoney } from '../data/catalog';
import type { CurrencyCode, DiscoveryProfile, PrivateAccountDoc } from '../types';
import { AvatarPortrait } from './AvatarPortrait';

interface LikesViewProps {
  profiles: DiscoveryProfile[];
  revealedIds: string[];
  privateAccount: PrivateAccountDoc;
  currency: CurrencyCode;
  onReveal: (profile: DiscoveryProfile) => void;
  onLike: (profile: DiscoveryProfile) => void;
  onOpenStore: (focusProductId?: string) => void;
}

export function LikesView({
  profiles,
  revealedIds,
  privateAccount,
  currency,
  onReveal,
  onLike,
  onOpenStore,
}: LikesViewProps) {
  const admirers = profiles.filter((p) => p.likedYou);
  const allUnlocked = privateAccount.goldTier !== 'free';
  const revealPrice = computePrice(currency === 'USD' ? 2 : 99, !privateAccount.firstPurchaseUsed);
  const goldWeeklyPrice = computePrice(currency === 'USD' ? 10 : 199, !privateAccount.firstPurchaseUsed);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold text-[#f5f2fa]">
            Likes &amp; reveals
          </h2>
          <p className="text-sm text-[#a199b5] tabular-nums">
            {admirers.length} people already liked you · {allUnlocked ? 'All unlocked with Plus' : `${privateAccount.revealsRemaining} reveal credits available`}
          </p>
        </div>

        {!allUnlocked && (
          <button
            type="button"
            onClick={() => onOpenStore('gold_weekly_199')}
            className="rose-violet-gradient min-h-[44px] px-4 rounded-xl text-xs font-semibold text-white whitespace-nowrap shrink-0 tabular-nums"
          >
            Unlock all from {formatMoney(goldWeeklyPrice.final, currency)}/wk
          </button>
        )}
      </div>

      {admirers.length === 0 ? (
        <div className="glass-panel rounded-3xl p-8 text-center space-y-2">
          <p className="font-display font-semibold text-white">No likes yet</p>
          <p className="text-sm text-[#a199b5]">
            Post a daily status or activate a Profile Boost to appear at the top of nearby radars.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {admirers.map((profile) => {
            const isRevealed = allUnlocked || revealedIds.includes(profile.id);
            return (
              <div
                key={profile.id}
                className="glass-panel rounded-3xl overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[4/5]">
                  <AvatarPortrait
                    src={profile.photoUrl}
                    alt={isRevealed ? profile.displayName : 'Hidden admirer'}
                    initials={profile.initials}
                    fallbackGradient={profile.fallbackGradient}
                    className="w-full h-full"
                    blurred={!isRevealed}
                    showMonogramSize="lg"
                  />

                  <div className="absolute inset-0 bg-gradient-to-t from-[#09070e]/95 via-[#09070e]/25 to-transparent flex flex-col justify-end p-4 space-y-1">
                    {isRevealed ? (
                      <>
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-display text-lg font-bold text-white truncate">
                            {profile.displayName}, {profile.age}
                          </h3>
                          {profile.verified && (
                            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-white/75 tabular-nums truncate">
                          {profile.city}, {profile.country} · {formatDistance(profile.distanceKm)}
                        </p>
                      </>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-white font-display font-semibold text-base">
                          <Lock className="w-4 h-4 text-rose-300" />
                          <span>Someone in {profile.city}</span>
                        </div>
                        <p className="text-xs text-white/70 tabular-nums">
                          {profile.continent} · {formatDistance(profile.distanceKm)} away
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-3.5">
                  {isRevealed ? (
                    <button
                      type="button"
                      onClick={() => onLike(profile)}
                      className="rose-violet-gradient w-full min-h-[44px] rounded-xl text-sm font-medium text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
                    >
                      <Heart className="w-4 h-4 fill-white" />
                      <span>Match with {profile.displayName}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        privateAccount.revealsRemaining > 0
                          ? onReveal(profile)
                          : onOpenStore('addon_1_reveal')
                      }
                      className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/16 border border-white/12 text-sm font-medium text-white inline-flex items-center justify-center gap-2 transition-colors tabular-nums"
                    >
                      <Eye className="w-4 h-4 text-rose-300" />
                      <span>
                        {privateAccount.revealsRemaining > 0
                          ? 'Reveal (1 credit)'
                          : `Reveal · ${formatMoney(revealPrice.final, currency)}`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
