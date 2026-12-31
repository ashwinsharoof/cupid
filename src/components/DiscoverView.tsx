import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Baby,
  Briefcase,
  ChevronDown,
  Cigarette,
  Clock,
  Flag,
  Globe2,
  GraduationCap,
  Heart,
  HeartHandshake,
  Languages,
  Lock,
  MapPin,
  PawPrint,
  Plane,
  Radar,
  RotateCcw,
  Ruler,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Wine,
  X,
} from 'lucide-react';
import { computePrice, formatDistance, formatMoney } from '../data/catalog';
import { formatTripDates, getLocalTimeStatus } from '../lib/timezones';
import {
  CONTINENTS,
  INTERESTED_IN_OPTIONS,
  type Continent,
  type CurrencyCode,
  type DiscoveryProfile,
  type InterestedIn,
  type PrivateAccountDoc,
  type PublicProfileDoc,
  type VouchDoc,
  matchesInterestedIn as matchesGenderPreference,
} from '../types';
import { AvatarPortrait } from './AvatarPortrait';
import { FirstThreeDatesCard } from './FirstThreeDatesCard';
import { VoiceIntroButton } from './VoiceIntroButton';

export interface DiscoverFilters {
  interestedIn: InterestedIn;
  nearbyOnly: boolean;
  awakeNowOnly: boolean;
  travelersOnly: boolean;
  continent: Continent | 'Any';
  country: string;
  language: string;
}

const DEFAULT_FILTERS: DiscoverFilters = {
  interestedIn: 'Everyone',
  nearbyOnly: false,
  awakeNowOnly: false,
  travelersOnly: false,
  continent: 'Any',
  country: 'Any',
  language: 'Any',
};

function matchesInterestedIn(
  profile: DiscoveryProfile,
  interestedIn: InterestedIn,
): boolean {
  return matchesGenderPreference(profile.gender, interestedIn);
}

function matchesLanguage(profile: DiscoveryProfile, targetLang: string): boolean {
  if (targetLang === 'Any') return true;
  const lowered = targetLang.toLowerCase();
  if (profile.language.toLowerCase() === lowered) return true;
  return Boolean(
    profile.spokenLanguages?.some((lang) => lang.toLowerCase() === lowered),
  );
}

interface DiscoverViewProps {
  profiles: DiscoveryProfile[];
  swipedIds: Record<string, 'like' | 'pass' | 'superlike'>;
  privateAccount: PrivateAccountDoc;
  currentUserProfile?: PublicProfileDoc | null;
  vouchesByUid?: Record<string, VouchDoc[]>;
  currency: CurrencyCode;
  defaultInterestedIn?: InterestedIn;
  onLike: (profile: DiscoveryProfile) => void;
  onSuperLike: (profile: DiscoveryProfile) => void;
  onPass: (profile: DiscoveryProfile) => void;
  onResetPasses: () => void;
  onOpenStore: (focusProductId?: string) => void;
  onOpenRadar: () => void;
  onReportUser: (target: { userId: string; displayName: string }) => void;
}

export function DiscoverView({
  profiles,
  swipedIds,
  privateAccount,
  currentUserProfile,
  vouchesByUid = {},
  currency,
  defaultInterestedIn = 'Everyone',
  onLike,
  onSuperLike,
  onPass,
  onResetPasses,
  onOpenStore,
  onOpenRadar,
  onReportUser,
}: DiscoverViewProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedProfile, setSelectedProfile] = useState<DiscoveryProfile | null>(null);
  const [filters, setFilters] = useState<DiscoverFilters>({
    ...DEFAULT_FILTERS,
    interestedIn: defaultInterestedIn,
  });
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<DiscoverFilters>({
    ...DEFAULT_FILTERS,
    interestedIn: defaultInterestedIn,
  });
  const feedRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setFilters((prev) =>
      prev.interestedIn === defaultInterestedIn
        ? prev
        : { ...prev, interestedIn: defaultInterestedIn },
    );
    setDraftFilters((prev) =>
      prev.interestedIn === defaultInterestedIn
        ? prev
        : { ...prev, interestedIn: defaultInterestedIn },
    );
    setSelectedProfile(null);
    setActiveIndex(0);
    if (feedRef.current) {
      feedRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [defaultInterestedIn]);

  const isGlobalUnlocked =
    privateAccount.worldwidePassActive || privateAccount.goldTier !== 'free';
  const passPrice = computePrice(currency === 'USD' ? 10 : 199, !privateAccount.firstPurchaseUsed);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.interestedIn !== 'Everyone') count++;
    if (filters.nearbyOnly) count++;
    if (filters.awakeNowOnly) count++;
    if (filters.travelersOnly) count++;
    if (filters.continent !== 'Any') count++;
    if (filters.country !== 'Any') count++;
    if (filters.language !== 'Any') count++;
    return count;
  }, [filters]);

  // Unique available countries (filtered by draft preference & continent when open)
  const availableCountries = useMemo(() => {
    const set = new Set<string>();
    for (const p of profiles) {
      if (!matchesInterestedIn(p, draftFilters.interestedIn)) continue;
      if (draftFilters.continent !== 'Any' && p.continent !== draftFilters.continent) {
        continue;
      }
      if (p.country) set.add(p.country);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [profiles, draftFilters.interestedIn, draftFilters.continent]);

  // Unique available languages from matching profiles
  const availableLanguages = useMemo(() => {
    const set = new Set<string>();
    for (const p of profiles) {
      if (!matchesInterestedIn(p, draftFilters.interestedIn)) continue;
      if (p.language) set.add(p.language);
      p.spokenLanguages?.forEach((l) => {
        if (l) set.add(l);
      });
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [profiles, draftFilters.interestedIn]);

  const applyPredicate = useCallback(
    (p: DiscoveryProfile, f: DiscoverFilters) => {
      if (swipedIds[p.id]) return false;
      if (!matchesInterestedIn(p, f.interestedIn)) return false;
      if (f.nearbyOnly && p.distanceKm > 100) return false;
      if (f.awakeNowOnly && !getLocalTimeStatus(p.city, p.country, p.timeZone).isAwakeNow) return false;
      if (f.travelersOnly && !p.travelCity) return false;
      if (f.continent !== 'Any' && p.continent !== f.continent) return false;
      if (f.country !== 'Any' && p.country !== f.country) return false;
      if (!matchesLanguage(p, f.language)) return false;

      // Default discovery respects Worldwide Pass / Gold unless a user selects a specific global filter
      if (
        !isGlobalUnlocked &&
        !f.nearbyOnly &&
        f.continent === 'Any' &&
        f.country === 'Any' &&
        p.distanceKm > 100
      ) {
        return false;
      }

      return true;
    },
    [swipedIds, isGlobalUnlocked],
  );

  const isLockedSelection =
    !isGlobalUnlocked &&
    (filters.continent !== 'Any' ||
      (filters.country !== 'Any' &&
        profiles.some((p) => p.country === filters.country && p.distanceKm > 100)));

  const filteredDeck = useMemo(() => {
    if (isLockedSelection) return [];
    return profiles.filter((p) => applyPredicate(p, filters));
  }, [profiles, filters, applyPredicate, isLockedSelection]);

  const draftMatchCount = useMemo(() => {
    return profiles.filter((p) => {
      if (swipedIds[p.id]) return false;
      if (!matchesInterestedIn(p, draftFilters.interestedIn)) return false;
      if (draftFilters.nearbyOnly && p.distanceKm > 100) return false;
      if (draftFilters.awakeNowOnly && !getLocalTimeStatus(p.city, p.country, p.timeZone).isAwakeNow) {
        return false;
      }
      if (draftFilters.travelersOnly && !p.travelCity) return false;
      if (draftFilters.continent !== 'Any' && p.continent !== draftFilters.continent) {
        return false;
      }
      if (draftFilters.country !== 'Any' && p.country !== draftFilters.country) {
        return false;
      }
      if (!matchesLanguage(p, draftFilters.language)) return false;
      return true;
    }).length;
  }, [profiles, swipedIds, draftFilters]);

  useEffect(() => {
    setActiveIndex((prev) => {
      if (filteredDeck.length === 0) return 0;
      return Math.min(prev, filteredDeck.length - 1);
    });
  }, [filteredDeck.length]);

  const openFilterSheet = () => {
    setDraftFilters(filters);
    setFilterOpen(true);
  };

  const handleApplyFilters = () => {
    setFilters(draftFilters);
    setFilterOpen(false);
    setSelectedProfile(null);
    setActiveIndex(0);
    if (feedRef.current) {
      feedRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleClearFilters = () => {
    const reset: DiscoverFilters = {
      ...DEFAULT_FILTERS,
      interestedIn: defaultInterestedIn,
    };
    setFilters(reset);
    setDraftFilters(reset);
    setFilterOpen(false);
    setSelectedProfile(null);
    setActiveIndex(0);
    if (feedRef.current) {
      feedRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const scrollToIndex = useCallback(
    (index: number) => {
      const container = feedRef.current;
      if (!container) return;
      const clamped = Math.max(0, Math.min(index, filteredDeck.length - 1));
      const slideHeight = container.clientHeight;
      container.scrollTo({ top: clamped * slideHeight, behavior: 'smooth' });
      setActiveIndex(clamped);
    },
    [filteredDeck.length],
  );

  const handleFeedScroll = () => {
    const container = feedRef.current;
    if (!container || container.clientHeight === 0) return;
    const nextIdx = Math.round(container.scrollTop / container.clientHeight);
    if (nextIdx !== activeIndex && nextIdx >= 0 && nextIdx < filteredDeck.length) {
      setActiveIndex(nextIdx);
    }
  };

  useEffect(() => {
    if (filteredDeck.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (filterOpen) {
        if (e.key === 'Escape') setFilterOpen(false);
        return;
      }
      if (selectedProfile) {
        if (e.key === 'Escape') setSelectedProfile(null);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filteredDeck.length, selectedProfile, filterOpen, activeIndex, scrollToIndex]);

  const handleAction = (
    profile: DiscoveryProfile,
    type: 'like' | 'superlike' | 'pass',
  ) => {
    setSelectedProfile((curr) => (curr?.id === profile.id ? null : curr));
    if (type === 'pass') {
      onPass(profile);
    } else if (type === 'superlike') {
      onSuperLike(profile);
    } else {
      onLike(profile);
    }
  };

  const detailFacts = selectedProfile
    ? [
        { icon: Briefcase, label: 'Occupation', value: selectedProfile.occupation },
        { icon: GraduationCap, label: 'Education', value: selectedProfile.education },
        {
          icon: Ruler,
          label: 'Height',
          value: selectedProfile.heightCm ? `${selectedProfile.heightCm} cm` : undefined,
        },
        { icon: Sparkles, label: 'Religion', value: selectedProfile.religion },
        { icon: Sparkles, label: 'Zodiac', value: selectedProfile.zodiac },
        { icon: Heart, label: 'Gender', value: selectedProfile.gender },
      ].filter((f) => Boolean(f.value))
    : [];

  const lifestyleFacts = selectedProfile
    ? [
        { icon: Cigarette, label: 'Smoking', value: selectedProfile.smoking },
        { icon: Wine, label: 'Drinking', value: selectedProfile.drinking },
        { icon: PawPrint, label: 'Pets', value: selectedProfile.pets },
        { icon: Baby, label: 'Kids', value: selectedProfile.kids },
      ].filter((f) => Boolean(f.value))
    : [];

  const draftIsGlobalLocked =
    !isGlobalUnlocked &&
    (draftFilters.continent !== 'Any' ||
      (draftFilters.country !== 'Any' &&
        profiles.some((p) => p.country === draftFilters.country && p.distanceKm > 100)));

  return (
    <div className="w-full lg:max-w-[460px] mx-auto">
      {isLockedSelection ? (
        <div className="min-h-[calc(100svh-64px)] lg:min-h-[560px] flex items-center justify-center px-5">
          <div className="glass-panel rounded-3xl p-8 text-center space-y-5 w-full max-w-md">
            <div className="w-14 h-14 rounded-2xl rose-violet-gradient flex items-center justify-center mx-auto text-white shadow-lg shadow-fuchsia-950/50">
              <Globe2 className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h3 className="font-display text-2xl font-bold text-[#f5f2fa]">
                Unlock{' '}
                {filters.country !== 'Any'
                  ? filters.country
                  : filters.continent !== 'Any'
                    ? filters.continent
                    : 'Global Discovery'}
              </h3>
              <p className="text-sm text-[#a199b5] leading-relaxed">
                Get Cupid Plus for unlimited likes, chat, Blind Speed Chat, and worldwide discovery across all 6 continents.
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => onOpenStore()}
                className="rose-violet-gradient min-h-[48px] px-6 rounded-2xl text-sm font-semibold text-white hover:opacity-95 transition-opacity tabular-nums"
              >
                Unlock Cupid Plus · from {formatMoney(passPrice.final, currency)}/wk
                {!privateAccount.firstPurchaseUsed && (
                  <span className="ml-2 text-xs opacity-85 line-through">
                    {formatMoney(passPrice.base, currency)}
                  </span>
                )}
              </button>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={openFilterSheet}
                  className="min-h-[42px] px-4 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-medium text-white"
                >
                  Edit filters
                </button>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="min-h-[42px] px-4 rounded-xl bg-white/5 hover:bg-white/12 text-xs font-medium text-[#b5a7c8]"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : filteredDeck.length > 0 ? (
        <div
          ref={feedRef}
          onScroll={handleFeedScroll}
          className="h-[calc(100svh-64px)] lg:h-[calc(100vh-32px)] lg:max-h-[820px] w-full overflow-y-scroll snap-y snap-mandatory no-scrollbar lg:rounded-[30px] lg:border lg:border-fuchsia-300/18 lg:shadow-2xl lg:shadow-black/75 bg-[#0b0411]"
        >
          {filteredDeck.map((profile, idx) => (
            <article
              key={profile.id}
              className="relative w-full h-full snap-start snap-always overflow-hidden bg-[#0b0411] select-none"
            >
              {/* 100% Full-Bleed Portrait Photo */}
              <button
                type="button"
                onClick={() => setSelectedProfile(profile)}
                aria-label={`Open ${profile.displayName}'s profile`}
                className="absolute inset-0 w-full h-full text-left focus:outline-none"
              >
                <AvatarPortrait
                  src={profile.photoUrl}
                  alt={`${profile.displayName}, ${profile.age} from ${profile.city}, ${profile.country}`}
                  initials={profile.initials}
                  fallbackGradient={profile.fallbackGradient}
                  className="w-full h-full"
                  showMonogramSize="lg"
                />
              </button>

              {/* Measured Bottom Scrim */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#0b0411]/95 via-[#0d0514]/52 to-transparent pointer-events-none"
              />

              {/* Bottom-Left Reels Profile Handle */}
              <div className="absolute left-4 right-[84px] bottom-5 z-20 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedProfile(profile)}
                  className="flex items-center gap-3 text-left group focus:outline-none min-w-0"
                >
                  <div className="w-12 h-12 rounded-full p-[2px] rose-violet-gradient shrink-0 shadow-lg shadow-fuchsia-950/60 group-hover:scale-105 transition-transform">
                    <AvatarPortrait
                      src={profile.photoUrl}
                      alt={profile.displayName}
                      initials={profile.initials}
                      fallbackGradient={profile.fallbackGradient}
                      className="w-full h-full rounded-full border-2 border-[#0e0616]"
                      showMonogramSize="sm"
                    />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-display text-xl font-bold text-white truncate tracking-tight">
                        {profile.displayName}, {profile.age}
                      </h3>
                      {profile.verified && (
                        <ShieldCheck
                          className="w-4 h-4 text-emerald-400 shrink-0"
                          aria-label="Verified profile"
                        />
                      )}
                    </div>
                    <p className="text-xs text-white/85 flex items-center gap-1 truncate tabular-nums">
                      <MapPin className="w-3 h-3 text-fuchsia-300 shrink-0" />
                      <span className="truncate">
                        {profile.city}, {profile.country} ·{' '}
                        {formatDistance(profile.distanceKm)}
                      </span>
                    </p>
                  </div>
                </button>

                {/* Unboxed Time-Zone, Fast Responder & Travel metadata */}
                <p className="text-[11px] text-white/80 truncate tabular-nums pl-0.5">
                  {(() => {
                    const tz = getLocalTimeStatus(profile.city, profile.country, profile.timeZone);
                    return [
                      `${tz.localTime} (${tz.availabilityLabel})`,
                      profile.travelCity ? `Visiting ${profile.travelCity}` : '',
                      profile.fastResponder ? 'Fast responder' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ');
                  })()}
                </p>

                <div className="flex items-center gap-2 pl-0.5">
                  <VoiceIntroButton
                    displayName={profile.displayName}
                    city={profile.city}
                    pronunciation={profile.namePronunciation}
                    audioData={profile.voiceIntroData}
                    script={profile.voiceIntroScript}
                    compact
                  />
                  {idx < filteredDeck.length - 1 && (
                    <button
                      type="button"
                      onClick={() => scrollToIndex(idx + 1)}
                      className="inline-flex items-center gap-1 text-[11px] text-white/70 hover:text-white transition-colors"
                    >
                      <ChevronDown className="w-3.5 h-3.5 text-fuchsia-300" />
                      <span>Next</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Right-Side Vertical Reels Action Stack: Like, Super Like, Pass, Filter */}
              <div className="absolute right-3 bottom-5 z-20 flex flex-col items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => handleAction(profile, 'like')}
                  aria-label={`Like ${profile.displayName}`}
                  className="flex flex-col items-center gap-1 group focus:outline-none"
                >
                  <span className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-full rose-violet-gradient flex items-center justify-center text-white shadow-lg shadow-fuchsia-950/60 group-hover:scale-105 group-active:scale-95 transition-transform">
                    <Heart className="w-6 h-6 fill-white" />
                  </span>
                  <span className="text-[10px] font-medium text-white/90">Like</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleAction(profile, 'superlike')}
                  aria-label={`Super Like ${profile.displayName}`}
                  className="flex flex-col items-center gap-1 group focus:outline-none"
                >
                  <span className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-full bg-gradient-to-br from-violet-500 to-amber-400 flex items-center justify-center text-white shadow-lg shadow-violet-950/60 group-hover:scale-105 group-active:scale-95 transition-transform">
                    <Star className="w-5 h-5 fill-white" />
                  </span>
                  <span className="text-[10px] font-medium text-white/90">Super</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleAction(profile, 'pass')}
                  aria-label={`Reject ${profile.displayName}`}
                  className="flex flex-col items-center gap-1 group focus:outline-none"
                >
                  <span className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/20 flex items-center justify-center text-white group-hover:scale-105 group-active:scale-95 transition-all">
                    <X className="w-5 h-5" />
                  </span>
                  <span className="text-[10px] font-medium text-white/85">Pass</span>
                </button>

                <button
                  type="button"
                  onClick={openFilterSheet}
                  aria-label="Filter profiles"
                  className="flex flex-col items-center gap-1 group focus:outline-none"
                >
                  <span
                    className={`relative w-11 h-11 min-w-[44px] min-h-[44px] rounded-full backdrop-blur-md border flex items-center justify-center group-active:scale-95 transition-all ${
                      activeFilterCount > 0
                        ? 'bg-fuchsia-500/35 border-fuchsia-300/70 text-white'
                        : 'bg-black/45 hover:bg-black/65 border-white/25 text-white'
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    {activeFilterCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full rose-violet-gradient text-[9px] font-bold text-white flex items-center justify-center tabular-nums border border-[#0b0411]">
                        {activeFilterCount}
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] font-medium text-white/80">Filter</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="min-h-[calc(100svh-64px)] lg:min-h-[560px] flex items-center justify-center px-5">
          <div className="glass-panel rounded-3xl p-8 text-center space-y-4 w-full max-w-md">
            <h3 className="font-display text-xl font-bold text-[#f5f2fa]">
              {activeFilterCount > 0
                ? 'No profiles match your filters'
                : 'You have seen everyone nearby'}
            </h3>
            <p className="text-sm text-[#a199b5]">
              {activeFilterCount > 0
                ? 'Try clearing or widening your country, continent, nearby, or language filters.'
                : 'Revisit profiles you passed on earlier or adjust your filters.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="rose-violet-gradient min-h-[44px] px-4 rounded-xl text-sm font-medium text-white hover:opacity-95 transition-opacity"
                >
                  Clear filters
                </button>
              )}
              <button
                type="button"
                onClick={openFilterSheet}
                className="min-h-[44px] px-4 rounded-xl bg-white/8 hover:bg-white/15 text-sm font-medium text-white inline-flex items-center gap-2 transition-colors"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Filter</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveIndex(0);
                  onResetPasses();
                }}
                className="min-h-[44px] px-4 rounded-xl bg-white/8 hover:bg-white/15 text-sm font-medium text-white inline-flex items-center gap-2 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Revisit</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discover Filter Sheet */}
      {filterOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setFilterOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#12071d] border border-fuchsia-300/18 rounded-t-[28px] sm:rounded-[28px] overflow-hidden shadow-2xl animate-sheet-up flex flex-col max-h-[90svh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Filter profiles
                </h2>
                <p className="text-xs text-[#a199b5]">
                  Choose who to date, location, continent, country, or language
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                aria-label="Close filters"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#b5a7c8] hover:bg-white/10 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto no-scrollbar">
              {/* Prefer to date */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-[#b5a7c8] block">
                  Prefer to date
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {INTERESTED_IN_OPTIONS.map((option) => {
                    const active = draftFilters.interestedIn === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() =>
                          setDraftFilters((prev) => ({
                            ...prev,
                            interestedIn: option,
                          }))
                        }
                        className={`min-h-[42px] px-3 rounded-xl text-xs font-medium border transition-colors ${
                          active
                            ? 'rose-violet-gradient border-transparent text-white'
                            : 'bg-white/5 border-white/10 text-[#b5a7c8] hover:text-white'
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Distance / Nearby */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-[#b5a7c8] block">
                  Distance
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftFilters((prev) => ({ ...prev, nearbyOnly: false }))
                    }
                    className={`min-h-[42px] px-3 rounded-xl text-xs font-medium border transition-colors ${
                      !draftFilters.nearbyOnly
                        ? 'rose-violet-gradient border-transparent text-white'
                        : 'bg-white/5 border-white/10 text-[#b5a7c8] hover:text-white'
                    }`}
                  >
                    All distances
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterOpen(false);
                      onOpenRadar();
                    }}
                    className="min-h-[42px] px-3 rounded-xl text-xs font-medium border transition-colors inline-flex items-center justify-center gap-1.5 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border-fuchsia-400/35 text-fuchsia-100 hover:text-white"
                  >
                    <Radar className="w-3.5 h-3.5 text-fuchsia-300" />
                    <span>Radar</span>
                  </button>
                </div>
              </div>

              {/* Availability & Travel toggles */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-[#b5a7c8] block">
                  Live sync &amp; travel
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftFilters((prev) => ({
                        ...prev,
                        awakeNowOnly: !prev.awakeNowOnly,
                      }))
                    }
                    className={`min-h-[42px] px-3 rounded-xl text-xs font-medium border transition-colors inline-flex items-center justify-center gap-1.5 ${
                      draftFilters.awakeNowOnly
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-white'
                        : 'bg-white/5 border-white/10 text-[#b5a7c8] hover:text-white'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Awake now</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftFilters((prev) => ({
                        ...prev,
                        travelersOnly: !prev.travelersOnly,
                      }))
                    }
                    className={`min-h-[42px] px-3 rounded-xl text-xs font-medium border transition-colors inline-flex items-center justify-center gap-1.5 ${
                      draftFilters.travelersOnly
                        ? 'bg-violet-500/25 border-violet-400/50 text-white'
                        : 'bg-white/5 border-white/10 text-[#b5a7c8] hover:text-white'
                    }`}
                  >
                    <Plane className="w-3.5 h-3.5" />
                    <span>Visiting soon</span>
                  </button>
                </div>
              </div>

              {/* Continent */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-[#b5a7c8] block">
                  Continent
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftFilters((prev) => ({
                        ...prev,
                        continent: 'Any',
                        country: 'Any',
                      }))
                    }
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border transition-colors ${
                      draftFilters.continent === 'Any'
                        ? 'rose-violet-gradient border-transparent text-white'
                        : 'bg-white/5 border-white/10 text-[#b5a7c8] hover:text-white'
                    }`}
                  >
                    Any
                  </button>
                  {CONTINENTS.map((cont) => {
                    const active = draftFilters.continent === cont;
                    return (
                      <button
                        key={cont}
                        type="button"
                        onClick={() =>
                          setDraftFilters((prev) => ({
                            ...prev,
                            nearbyOnly: false,
                            continent: cont,
                            country: 'Any',
                          }))
                        }
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border transition-colors inline-flex items-center gap-1 ${
                          active
                            ? 'rose-violet-gradient border-transparent text-white'
                            : 'bg-white/5 border-white/10 text-[#b5a7c8] hover:text-white'
                        }`}
                      >
                        {!isGlobalUnlocked && <Lock className="w-3 h-3 opacity-75" />}
                        <span>{cont}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Country */}
              <label className="block space-y-2">
                <span className="text-xs font-medium text-[#b5a7c8] inline-flex items-center gap-1.5">
                  <span>Country</span>
                  {!isGlobalUnlocked && <Lock className="w-3 h-3 opacity-75" />}
                </span>
                <select
                  value={draftFilters.country}
                  onChange={(e) => {
                    const nextCountry = e.target.value;
                    setDraftFilters((prev) => ({
                      ...prev,
                      country: nextCountry,
                      nearbyOnly: nextCountry === 'Any' ? prev.nearbyOnly : false,
                    }));
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-[#1b0c28] border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-fuchsia-400/70"
                >
                  <option value="Any">Any country</option>
                  {availableCountries.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
              </label>

              {/* Language spoken */}
              <label className="block space-y-2">
                <span className="text-xs font-medium text-[#b5a7c8] inline-flex items-center gap-1.5">
                  <Languages className="w-3.5 h-3.5 text-violet-300" />
                  <span>Language spoken</span>
                </span>
                <select
                  value={draftFilters.language}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      language: e.target.value,
                    }))
                  }
                  className="w-full min-h-[44px] rounded-xl bg-[#1b0c28] border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-fuchsia-400/70"
                >
                  <option value="Any">Any language</option>
                  {availableLanguages.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </label>

              {draftIsGlobalLocked && (
                <p className="text-[11px] text-fuchsia-200/90 bg-fuchsia-500/12 border border-fuchsia-400/25 rounded-xl px-3.5 py-2.5">
                  Global continent &amp; country filters are included with Cupid Plus.
                </p>
              )}
            </div>

            <div className="px-5 py-4 border-t border-white/10 bg-[#0d0514] flex items-center gap-3">
              <button
                type="button"
                onClick={handleClearFilters}
                className="min-h-[46px] px-4 rounded-2xl bg-white/6 hover:bg-white/12 text-xs font-medium text-[#b5a7c8] hover:text-white transition-colors"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={handleApplyFilters}
                className="rose-violet-gradient flex-1 min-h-[46px] rounded-2xl text-sm font-semibold text-white hover:opacity-95 transition-opacity tabular-nums"
              >
                {draftIsGlobalLocked
                  ? 'Apply filter'
                  : `Show ${draftMatchCount} ${draftMatchCount === 1 ? 'profile' : 'profiles'}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Inside-Profile Modal */}
      {selectedProfile && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedProfile(null)}
        >
          <div
            className="w-full max-w-[480px] h-[94svh] sm:h-[88vh] bg-[#10061a] sm:rounded-[30px] rounded-t-[30px] border border-fuchsia-300/18 overflow-hidden flex flex-col shadow-2xl animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-1 overflow-y-auto no-scrollbar">
              {/* Hero Photo Header */}
              <div className="relative h-[400px] w-full">
                <AvatarPortrait
                  src={selectedProfile.photoUrl}
                  alt={selectedProfile.displayName}
                  initials={selectedProfile.initials}
                  fallbackGradient={selectedProfile.fallbackGradient}
                  className="w-full h-full"
                  showMonogramSize="lg"
                />

                <button
                  type="button"
                  onClick={() => setSelectedProfile(null)}
                  aria-label="Back to Reels feed"
                  className="absolute top-4 left-4 min-h-[42px] px-3.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/20 text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>

                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#10061a] via-[#10061a]/65 to-transparent p-5 pt-24 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span>Active</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-3xl font-bold text-white truncate">
                      {selectedProfile.displayName}, {selectedProfile.age}
                    </h2>
                    {selectedProfile.verified && (
                      <ShieldCheck
                        className="w-5 h-5 text-emerald-400 shrink-0"
                        aria-label="Verified profile"
                      />
                    )}
                  </div>
                  <p className="text-sm text-white/85 flex items-center gap-1.5 tabular-nums">
                    <MapPin className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" />
                    <span>
                      {selectedProfile.city}, {selectedProfile.country} ·{' '}
                      {formatDistance(selectedProfile.distanceKm)}
                    </span>
                  </p>
                </div>
              </div>

              {/* All Profile Details */}
              <div className="px-5 py-5 space-y-5">
                <VoiceIntroButton
                  displayName={selectedProfile.displayName}
                  city={selectedProfile.city}
                  pronunciation={selectedProfile.namePronunciation}
                  audioData={selectedProfile.voiceIntroData}
                  script={selectedProfile.voiceIntroScript}
                  durationSec={selectedProfile.voiceIntroDuration}
                />

                {/* Time-Zone Overlap & Travel Itinerary */}
                <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-2 text-xs">
                  {(() => {
                    const tz = getLocalTimeStatus(
                      selectedProfile.city,
                      selectedProfile.country,
                      selectedProfile.timeZone,
                    );
                    return (
                      <div className="flex items-center justify-between gap-2 text-[#e6e0f0]">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-fuchsia-300" />
                          <span className="tabular-nums">
                            {tz.localTime} in {selectedProfile.city} ({tz.offsetDiffLabel})
                          </span>
                        </span>
                        <span className="text-[#a199b5]">{tz.overlapWindow}</span>
                      </div>
                    );
                  })()}
                  {selectedProfile.travelCity && (
                    <p className="text-violet-200 flex items-center gap-1.5">
                      <Plane className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                      <span>
                        Visiting {selectedProfile.travelCity}
                        {selectedProfile.travelCountry ? `, ${selectedProfile.travelCountry}` : ''}
                        {selectedProfile.travelStartDate
                          ? ` · ${formatTripDates(selectedProfile.travelStartDate, selectedProfile.travelEndDate)}`
                          : ''}
                      </span>
                    </p>
                  )}
                  {selectedProfile.fastResponder && (
                    <p className="text-emerald-300">Fast responder · replies quickly</p>
                  )}
                </div>

                {selectedProfile.dailyStatus && (
                  <div className="bg-fuchsia-500/12 border border-fuchsia-400/28 rounded-2xl p-4 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-fuchsia-300">
                      Status · {selectedProfile.dailyStatusMood}
                    </p>
                    <p className="text-sm text-white leading-relaxed">
                      {selectedProfile.dailyStatus}
                    </p>
                  </div>
                )}

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#b5a7c8]">
                    About {selectedProfile.displayName}
                  </p>
                  <p className="text-sm text-white/90 leading-relaxed">
                    {selectedProfile.bio}
                  </p>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <span className="text-xs text-[#b5a7c8]">Looking for</span>
                  <span className="text-xs font-semibold text-white">
                    {selectedProfile.intention}
                  </span>
                </div>

                {selectedProfile.promptAnswer && (
                  <div className="bg-gradient-to-br from-fuchsia-500/14 to-violet-500/14 border border-white/12 rounded-2xl p-4 space-y-1.5">
                    <p className="text-xs font-medium text-fuchsia-300">
                      {selectedProfile.promptQuestion}
                    </p>
                    <p className="text-sm text-white leading-relaxed">
                      {selectedProfile.promptAnswer}
                    </p>
                  </div>
                )}

                <FirstThreeDatesCard
                  profile={selectedProfile}
                  currentUserProfile={currentUserProfile}
                />

                {vouchesByUid[selectedProfile.id]?.length > 0 && (
                  <div className="bg-emerald-500/8 border border-emerald-400/25 rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
                      <HeartHandshake className="w-4 h-4" />
                      <span>Friend vouches ({vouchesByUid[selectedProfile.id].length})</span>
                    </div>
                    <div className="space-y-2">
                      {vouchesByUid[selectedProfile.id].slice(0, 3).map((v, i) => (
                        <div
                          key={v.id || i}
                          className="rounded-xl bg-[#0e0717]/80 border border-white/8 p-3 space-y-1"
                        >
                          <p className="text-xs text-white/95 leading-relaxed">
                            &ldquo;{v.quote}&rdquo;
                          </p>
                          <p className="text-[10px] text-emerald-300/90 font-medium">
                            — {v.authorName} · {v.relationship}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {detailFacts.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#b5a7c8]">
                      Basics
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      {detailFacts.map(({ icon: Icon, label, value }) => (
                        <div
                          key={label}
                          className="bg-white/5 border border-white/8 rounded-xl p-3 space-y-0.5"
                        >
                          <p className="text-[10px] text-[#b5a7c8] inline-flex items-center gap-1">
                            <Icon className="w-3 h-3 text-fuchsia-300" />
                            <span>{label}</span>
                          </p>
                          <p className="text-xs font-medium text-white truncate tabular-nums">
                            {value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {lifestyleFacts.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#b5a7c8]">
                      Lifestyle
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      {lifestyleFacts.map(({ icon: Icon, label, value }) => (
                        <div
                          key={label}
                          className="bg-white/5 border border-white/8 rounded-xl p-3 space-y-0.5"
                        >
                          <p className="text-[10px] text-[#b5a7c8] inline-flex items-center gap-1">
                            <Icon className="w-3 h-3 text-violet-300" />
                            <span>{label}</span>
                          </p>
                          <p className="text-xs font-medium text-white truncate">
                            {value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#b5a7c8] inline-flex items-center gap-1.5">
                    <Languages className="w-3.5 h-3.5 text-violet-300" />
                    <span>Languages</span>
                  </p>
                  <p className="text-sm text-white/90">
                    {selectedProfile.spokenLanguages?.length
                      ? selectedProfile.spokenLanguages.join(' · ')
                      : selectedProfile.language}
                  </p>
                  {selectedProfile.motherTongue && (
                    <p className="text-xs text-[#c7badb]">
                      Mother tongue:{' '}
                      <span className="text-white font-medium">
                        {selectedProfile.motherTongue}
                      </span>
                    </p>
                  )}
                </div>

                {selectedProfile.interests?.length > 0 && (
                  <div className="space-y-2 pb-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#b5a7c8]">
                      Interests
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {selectedProfile.interests.map((interest) => (
                        <span
                          key={interest}
                          className="px-3 py-1.5 rounded-xl bg-white/7 border border-white/10 text-xs text-white/90"
                        >
                          {interest}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <div className="pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() =>
                      onReportUser({
                        userId: selectedProfile.id,
                        displayName: selectedProfile.displayName,
                      })
                    }
                    className="inline-flex items-center gap-1.5 text-xs text-[#a199b5] hover:text-rose-300 transition-colors"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Report {selectedProfile.displayName}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Sticky Bottom Action Bar Inside Profile */}
            <div className="px-5 py-3.5 border-t border-white/10 bg-[#0d0514]/95 backdrop-blur-xl flex items-center justify-center gap-5 shrink-0">
              <button
                type="button"
                onClick={() => handleAction(selectedProfile, 'pass')}
                aria-label={`Reject ${selectedProfile.displayName}`}
                className="w-14 h-14 min-w-[56px] min-h-[56px] rounded-full bg-white/8 hover:bg-white/16 border border-white/15 flex items-center justify-center text-white active:scale-95 transition-all"
              >
                <X className="w-6 h-6" />
              </button>

              <button
                type="button"
                onClick={() => handleAction(selectedProfile, 'superlike')}
                aria-label={`Super Like ${selectedProfile.displayName}`}
                className="w-14 h-14 min-w-[56px] min-h-[56px] rounded-full bg-gradient-to-br from-violet-500 to-amber-400 flex items-center justify-center text-white shadow-lg shadow-violet-950/60 hover:opacity-95 active:scale-95 transition-all"
              >
                <Star className="w-6 h-6 fill-white" />
              </button>

              <button
                type="button"
                onClick={() => handleAction(selectedProfile, 'like')}
                aria-label={`Like ${selectedProfile.displayName}`}
                className="w-16 h-16 min-w-[62px] min-h-[62px] rounded-full rose-violet-gradient flex items-center justify-center text-white shadow-xl shadow-fuchsia-950/60 hover:opacity-95 active:scale-95 transition-all"
              >
                <Heart className="w-7 h-7 fill-white" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
