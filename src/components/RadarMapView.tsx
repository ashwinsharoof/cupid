import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Clock,
  Flag,
  Heart,
  Lock,
  MapPin,
  Plane,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import { formatDistance, formatMoney, computePrice } from '../data/catalog';
import { formatTripDates, getLocalTimeStatus } from '../lib/timezones';
import {
  CONTINENTS,
  type Continent,
  type CurrencyCode,
  type DiscoveryProfile,
  type LivePlanDoc,
  type PrivateAccountDoc,
  type PublicProfileDoc,
} from '../types';
import { AvatarPortrait } from './AvatarPortrait';
import { VoiceIntroButton } from './VoiceIntroButton';

type RadarRange = '10km' | '50km' | 'global' | Continent;

interface RadarMapViewProps {
  profiles: DiscoveryProfile[];
  currentUserPublic: PublicProfileDoc;
  privateAccount: PrivateAccountDoc;
  currency: CurrencyCode;
  livePlans: LivePlanDoc[];
  myLivePlan: LivePlanDoc | null;
  onLike: (profile: DiscoveryProfile) => void;
  onOpenStore: (focusProductId?: string) => void;
  onActivateBoost: () => void;
  onOpenLivePlanModal: () => void;
  onReportUser: (target: { userId: string; displayName: string }) => void;
}

export function RadarMapView({
  profiles,
  currentUserPublic,
  privateAccount,
  currency,
  livePlans,
  myLivePlan,
  onLike,
  onOpenStore,
  onActivateBoost,
  onOpenLivePlanModal,
  onReportUser,
}: RadarMapViewProps) {
  const [range, setRange] = useState<RadarRange>('global');
  const [selectedId, setSelectedId] = useState<string>(profiles[0]?.id || '');

  const isGlobalUnlocked =
    privateAccount.worldwidePassActive || privateAccount.goldTier !== 'free';

  const isContinentRange = (CONTINENTS as readonly string[]).includes(range);
  const isLockedRange =
    (range === 'global' || isContinentRange) && !isGlobalUnlocked;

  const visiblePins = useMemo(() => {
    if (range === '10km') return profiles.filter((p) => p.distanceKm <= 10);
    if (range === '50km') return profiles.filter((p) => p.distanceKm <= 100);
    if (range === 'global') {
      return isGlobalUnlocked ? profiles : profiles.filter((p) => p.distanceKm <= 100);
    }
    return isGlobalUnlocked ? profiles.filter((p) => p.continent === range) : [];
  }, [profiles, range, isGlobalUnlocked]);

  const selectedProfile =
    visiblePins.find((p) => p.id === selectedId) || visiblePins[0] || null;

  const activePlansMap = useMemo(() => {
    const map: Record<string, LivePlanDoc> = {};
    for (const plan of livePlans) {
      if (plan.isActive) map[plan.userId] = plan;
    }
    return map;
  }, [livePlans]);

  const selectedPlan = selectedProfile ? activePlansMap[selectedProfile.id] : undefined;
  const selectedTime = selectedProfile
    ? getLocalTimeStatus(
        selectedProfile.city,
        selectedProfile.country,
        selectedProfile.timeZone,
        currentUserPublic.city,
        currentUserPublic.country,
        currentUserPublic.timeZone,
      )
    : null;

  const boostActive = useMemo(() => {
    if (!privateAccount.boostActiveUntil) return false;
    return new Date(privateAccount.boostActiveUntil).getTime() > Date.now();
  }, [privateAccount.boostActiveUntil]);

  const passPrice = computePrice(currency === 'USD' ? 10 : 199, !privateAccount.firstPurchaseUsed);

  const rangeOptions: Array<{ id: RadarRange; label: string; locked?: boolean }> = [
    { id: '10km', label: '10 km' },
    { id: '50km', label: 'Nearby' },
    { id: 'global', label: 'Global', locked: !isGlobalUnlocked },
    ...CONTINENTS.map((continent) => ({
      id: continent as RadarRange,
      label: continent,
      locked: !isGlobalUnlocked,
    })),
  ];

  const activeLivePlans = livePlans.filter((p) => p.isActive);

  return (
    <div className="space-y-5">
      {/* Header & Range / Continent Controls */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#f5f2fa]">
              Find friends nearby
            </h2>
            <p className="text-xs text-[#a199b5] tabular-nums">
              {isLockedRange && isContinentRange
                ? `Unlock ${range} to see pins · ${currentUserPublic.city}, ${currentUserPublic.country}`
                : `${visiblePins.length} ${visiblePins.length === 1 ? 'pin' : 'pins'} visible${isContinentRange ? ` in ${range}` : ''} · ${activeLivePlans.length} live plans · ${currentUserPublic.city}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLivePlanModal}
            className="min-h-[42px] px-4 rounded-xl bg-fuchsia-500/18 hover:bg-fuchsia-500/28 border border-fuchsia-400/35 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <CalendarPlus className="w-4 h-4 text-fuchsia-300" />
            <span>{myLivePlan?.isActive ? 'Edit my live plan' : 'Pin a live plan'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {rangeOptions.map((item) => {
            const active = range === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRange(item.id)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 border ${
                  active
                    ? 'rose-violet-gradient text-white border-transparent shadow-md shadow-fuchsia-950/40'
                    : 'bg-white/5 text-[#b5a7c8] border-white/10 hover:text-white hover:bg-white/10'
                }`}
              >
                {item.locked && <Lock className="w-3 h-3 opacity-80" />}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Happening Right Now Strip */}
        {activeLivePlans.length > 0 && (
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {activeLivePlans.map((plan) => {
              const isMine = plan.userId === currentUserPublic.userId;
              const isSelected = selectedProfile?.id === plan.userId;
              return (
                <button
                  key={plan.userId}
                  type="button"
                  onClick={() => {
                    if (isMine) {
                      onOpenLivePlanModal();
                    } else {
                      setSelectedId(plan.userId);
                    }
                  }}
                  className={`shrink-0 text-left rounded-2xl p-3 border transition-colors min-w-[215px] max-w-[250px] flex items-center gap-2.5 ${
                    isSelected
                      ? 'bg-fuchsia-500/18 border-fuchsia-400/50'
                      : 'bg-white/5 border-white/10 hover:bg-white/8'
                  }`}
                >
                  <AvatarPortrait
                    src={plan.photoUrl}
                    alt={plan.displayName}
                    initials={plan.displayName.slice(0, 2).toUpperCase()}
                    fallbackGradient="linear-gradient(135deg, #f43f7a, #7e22ce)"
                    className="w-10 h-10 rounded-full shrink-0 border border-white/15"
                    showMonogramSize="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {plan.title}
                    </p>
                    <p className="text-[11px] text-[#b5a7c8] truncate">
                      {isMine ? 'Your plan' : plan.displayName} · {plan.spot}
                    </p>
                    <p className="text-[10px] text-fuchsia-300 truncate">
                      {plan.category} · {plan.startsInLabel}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Radar Stage + Selected Pin Card */}
      <div className="grid xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 glass-panel rounded-[30px] p-4 sm:p-6 relative overflow-hidden min-h-[420px] sm:min-h-[520px] flex items-center justify-center">
          {/* Subtle coordinate grid backdrop */}
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />

          {/* Radar Circle Canvas */}
          <div className="relative w-full max-w-[460px] aspect-square flex items-center justify-center">
            {/* Concentric Rings */}
            {[100, 76, 52, 28].map((pct, i) => (
              <div
                key={pct}
                className="absolute rounded-full border pointer-events-none"
                style={{
                  width: `${pct}%`,
                  height: `${pct}%`,
                  borderColor:
                    i === 0
                      ? 'rgba(244,63,122,0.16)'
                      : 'rgba(255,255,255,0.08)',
                  background:
                    i === 3
                      ? 'radial-gradient(circle, rgba(244,63,122,0.18), transparent 72%)'
                      : undefined,
                }}
              />
            ))}

            {/* Ring distance markers */}
            <span className="absolute top-[13%] left-1/2 -translate-x-1/2 text-[10px] text-[#766d8c] tabular-nums pointer-events-none whitespace-nowrap">
              {range === '10km'
                ? '10 km'
                : range === '50km'
                  ? '100 km'
                  : range === 'global'
                    ? 'Global'
                    : range}
            </span>
            <span className="absolute top-[25%] left-1/2 -translate-x-1/2 text-[10px] text-[#766d8c] tabular-nums pointer-events-none">
              {range === '10km' ? '5 km' : range === '50km' ? '25 km' : 'Regional'}
            </span>

            {/* Sweeping radar beam */}
            <div
              className="absolute inset-0 rounded-full animate-radar-sweep pointer-events-none"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(244,63,122,0.22) 0deg, rgba(168,85,247,0.08) 42deg, transparent 88deg)',
              }}
            />

            {/* Center User Pin */}
            <div className="relative z-20 flex flex-col items-center">
              <div
                className={`w-16 h-16 rounded-full p-0.5 shadow-2xl ${
                  boostActive
                    ? 'bg-gradient-to-tr from-amber-400 via-rose-500 to-violet-500'
                    : 'rose-violet-gradient'
                }`}
              >
                <AvatarPortrait
                  src={currentUserPublic.photoUrl}
                  alt="Your location pin"
                  initials={currentUserPublic.displayName.slice(0, 2).toUpperCase()}
                  fallbackGradient="linear-gradient(135deg, #f43f7a, #7e22ce)"
                  className="w-full h-full rounded-full border-2 border-[#0e0b16]"
                  showMonogramSize="sm"
                />
              </div>
              <span className="mt-1.5 text-[11px] font-medium text-white bg-[#0e0b16]/85 px-2.5 py-0.5 rounded-md border border-white/10 whitespace-nowrap">
                {boostActive ? 'Boost active' : 'You'}
              </span>
            </div>

            {/* Floating Profile Pins */}
            {visiblePins.map((profile) => {
              const rad = (profile.radarAngle * Math.PI) / 180;
              const radiusPct = range === '10km' ? Math.min(profile.radarRadius * 1.4, 42) : Math.min(profile.radarRadius * 48, 44);
              const leftPct = 50 + radiusPct * Math.cos(rad);
              const topPct = 50 + radiusPct * Math.sin(rad);
              const isSelected = selectedProfile?.id === profile.id;
              const hasLivePlan = Boolean(activePlansMap[profile.id]);

              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => setSelectedId(profile.id)}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  aria-label={`Select ${profile.displayName} in ${profile.city}${hasLivePlan ? ' (live plan active)' : ''}`}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 z-30 group transition-transform duration-200 focus:outline-none ${
                    isSelected ? 'scale-115 z-40' : 'hover:scale-110'
                  }`}
                >
                  <div className="relative">
                    <div
                      className={`rounded-full p-0.5 shadow-xl transition-all ${
                        isSelected
                          ? 'w-14 h-14 rose-violet-gradient ring-4 ring-rose-500/25'
                          : hasLivePlan
                            ? 'w-12 h-12 bg-gradient-to-tr from-fuchsia-400 to-amber-300'
                            : 'w-11 h-11 bg-white/30 group-hover:bg-rose-400/70'
                      }`}
                    >
                      <AvatarPortrait
                        src={profile.photoUrl}
                        alt={profile.displayName}
                        initials={profile.initials}
                        fallbackGradient={profile.fallbackGradient}
                        className="w-full h-full rounded-full border-2 border-[#0e0b16]"
                        showMonogramSize="sm"
                      />
                    </div>
                    {hasLivePlan && (
                      <span
                        title="Live plan active"
                        className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-400 border-2 border-[#0e0b16] flex items-center justify-center text-[9px] font-bold text-[#0e0b16]"
                      >
                        !
                      </span>
                    )}
                  </div>
                  <span
                    className={`block mt-1 mx-auto text-[10px] font-medium px-2 py-0.5 rounded-md whitespace-nowrap transition-opacity ${
                      isSelected
                        ? 'bg-[#09070e]/95 text-white border border-rose-400/40 opacity-100'
                        : 'bg-[#09070e]/80 text-white/85 opacity-90'
                    }`}
                  >
                    {profile.displayName}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Boost Corner CTA */}
          <button
            type="button"
            onClick={() =>
              privateAccount.boostsRemaining > 0
                ? onActivateBoost()
                : onOpenStore('addon_1_boost')
            }
            className="absolute bottom-4 left-4 min-h-[42px] px-3.5 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/35 text-xs font-medium text-violet-100 inline-flex items-center gap-1.5 backdrop-blur-md transition-colors"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>
              {boostActive
                ? 'Pin boosted'
                : privateAccount.boostsRemaining > 0
                  ? `Boost pin (${privateAccount.boostsRemaining})`
                  : 'Boost my pin'}
            </span>
          </button>

          {isLockedRange && (
            <button
              type="button"
              onClick={() => onOpenStore()}
              className="absolute bottom-4 right-4 min-h-[42px] px-3.5 rounded-xl rose-violet-gradient text-xs font-medium text-white inline-flex items-center gap-1.5 shadow-lg tabular-nums"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                Unlock {range === 'global' ? 'global pins' : range} · from {formatMoney(passPrice.final, currency)}/wk
              </span>
            </button>
          )}
        </div>

        {/* Selected Pin Inspector */}
        <div className="xl:col-span-4 flex flex-col">
          {selectedProfile ? (
            <div className="glass-panel rounded-[28px] overflow-hidden flex flex-col h-full">
              <div className="relative aspect-[4/3] xl:aspect-[3/4] max-h-[300px] xl:max-h-none">
                <AvatarPortrait
                  src={selectedProfile.photoUrl}
                  alt={selectedProfile.displayName}
                  initials={selectedProfile.initials}
                  fallbackGradient={selectedProfile.fallbackGradient}
                  className="w-full h-full"
                  showMonogramSize="lg"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#09070e] via-[#09070e]/45 to-transparent p-5">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-display text-2xl font-bold text-white">
                      {selectedProfile.displayName}, {selectedProfile.age}
                    </h3>
                    {selectedProfile.verified && (
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    )}
                  </div>
                  <p className="text-xs text-white/80 tabular-nums flex items-center gap-1.5 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span>
                      {selectedProfile.city}, {selectedProfile.country} ·{' '}
                      {formatDistance(selectedProfile.distanceKm)}
                    </span>
                  </p>
                  {selectedTime && (
                    <p className="text-[11px] text-white/75 tabular-nums flex items-center gap-1.5 mt-1">
                      <Clock className="w-3 h-3 text-violet-300 shrink-0" />
                      <span>
                        {selectedTime.localTime} ({selectedTime.offsetDiffLabel}) ·{' '}
                        {selectedTime.availabilityLabel} · {selectedTime.overlapWindow}
                      </span>
                    </p>
                  )}
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  {selectedPlan && (
                    <div className="bg-fuchsia-500/12 border border-fuchsia-400/30 rounded-2xl p-3 space-y-0.5">
                      <p className="text-[11px] font-semibold text-fuchsia-200">
                        Live plan · {selectedPlan.category} · {selectedPlan.startsInLabel}
                      </p>
                      <p className="text-xs font-medium text-white">
                        {selectedPlan.title}
                      </p>
                      <p className="text-[11px] text-[#c7bad9]">{selectedPlan.spot}</p>
                    </div>
                  )}

                  {selectedProfile.travelCity && (
                    <div className="flex items-center gap-1.5 text-xs text-amber-200/95">
                      <Plane className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>
                        Visiting {selectedProfile.travelCity}
                        {selectedProfile.travelCountry ? `, ${selectedProfile.travelCountry}` : ''}
                        {selectedProfile.travelStartDate
                          ? ` · ${formatTripDates(selectedProfile.travelStartDate, selectedProfile.travelEndDate)}`
                          : ''}
                      </span>
                    </div>
                  )}

                  {(selectedProfile.voiceIntroData ||
                    selectedProfile.voiceIntroScript ||
                    selectedProfile.namePronunciation) && (
                    <VoiceIntroButton
                      displayName={selectedProfile.displayName}
                      city={selectedProfile.city}
                      pronunciation={selectedProfile.namePronunciation}
                      audioData={selectedProfile.voiceIntroData}
                      script={selectedProfile.voiceIntroScript}
                      durationSec={selectedProfile.voiceIntroDuration}
                    />
                  )}

                  {selectedProfile.dailyStatus && (
                    <div className="bg-white/5 border border-white/10 rounded-2xl p-3 text-xs text-rose-100 leading-relaxed">
                      <span className="font-semibold text-rose-300">
                        {selectedProfile.dailyStatusMood}
                      </span>
                      {' · '}
                      {selectedProfile.dailyStatus}
                    </div>
                  )}
                  <p className="text-sm text-[#d8d1e6] leading-relaxed">
                    {selectedProfile.bio}
                  </p>
                  <p className="text-xs text-[#a199b5] tabular-nums">
                    {[
                      selectedProfile.occupation,
                      selectedProfile.education,
                      selectedProfile.heightCm ? `${selectedProfile.heightCm} cm` : '',
                      selectedProfile.religion,
                      selectedProfile.fastResponder ? 'Fast responder' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <p className="text-xs text-[#a199b5]">
                    {[
                      selectedProfile.intention,
                      selectedProfile.spokenLanguages?.length
                        ? `Speaks ${selectedProfile.spokenLanguages.join(', ')}`
                        : `Speaks ${selectedProfile.language}`,
                    ].join(' · ')}
                  </p>
                  {selectedProfile.promptAnswer && (
                    <div className="bg-white/5 border border-white/10 rounded-2xl p-3 space-y-1">
                      <p className="text-[11px] font-medium text-rose-300">
                        {selectedProfile.promptQuestion}
                      </p>
                      <p className="text-xs text-[#e6e0f0] leading-relaxed">
                        {selectedProfile.promptAnswer}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const idx = visiblePins.findIndex((p) => p.id === selectedProfile.id);
                      const next = visiblePins[(idx + 1) % visiblePins.length];
                      if (next) setSelectedId(next.id);
                    }}
                    className="min-h-[46px] px-4 rounded-2xl bg-white/8 hover:bg-white/14 text-sm font-medium text-[#e6e0f0] inline-flex items-center justify-center gap-1.5"
                  >
                    <X className="w-4 h-4" />
                    <span>Next pin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onLike(selectedProfile)}
                    className="rose-violet-gradient flex-1 min-h-[46px] rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
                  >
                    <Heart className="w-4 h-4 fill-white" />
                    <span>Like {selectedProfile.displayName}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onReportUser({
                      userId: selectedProfile.id,
                      displayName: selectedProfile.displayName,
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-xs text-[#9286a8] hover:text-rose-300 transition-colors pt-1"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Report {selectedProfile.displayName}</span>
                </button>
              </div>
            </div>
          ) : isLockedRange && isContinentRange ? (
            <div className="glass-panel rounded-[28px] p-6 text-center space-y-3 flex flex-col items-center justify-center h-full">
              <div className="w-12 h-12 rounded-2xl rose-violet-gradient flex items-center justify-center text-white">
                <Lock className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-white">
                Explore {range}
              </h3>
              <p className="text-xs text-[#a199b5] leading-relaxed">
                Get Cupid Plus to unlock all 6 continents and view pins across {range}.
              </p>
              <button
                type="button"
                onClick={() => onOpenStore()}
                className="rose-violet-gradient min-h-[42px] px-4 rounded-xl text-xs font-semibold text-white tabular-nums"
              >
                View Plus plans · from {formatMoney(passPrice.final, currency)}/wk
              </button>
            </div>
          ) : (
            <div className="glass-panel rounded-[28px] p-6 text-center text-sm text-[#a199b5]">
              Select a pin on the radar to preview their profile.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
