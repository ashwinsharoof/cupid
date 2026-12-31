import { useState } from 'react';
import {
  Briefcase,
  CalendarPlus,
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Edit3,
  Globe2,
  GraduationCap,
  HeartHandshake,
  LogOut,
  Plane,
  Plus,
  Receipt,
  Ruler,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCog,
} from 'lucide-react';
import { formatMoney } from '../data/catalog';
import { formatTripDates } from '../lib/timezones';
import {
  LANGUAGES,
  LIMITS,
  type LivePlanDoc,
  type PrivateAccountDoc,
  type PublicProfileDoc,
  type PurchaseDoc,
  type SafetyCheckInDoc,
  type VerificationRequestDoc,
  type VouchDoc,
} from '../types';
import { AvatarPortrait } from './AvatarPortrait';
import { FirstThreeDatesCard } from './FirstThreeDatesCard';
import { NotificationSettingsCard } from './NotificationSettingsCard';
import { VoiceIntroButton } from './VoiceIntroButton';

interface ProfileViewProps {
  publicProfile: PublicProfileDoc;
  privateAccount: PrivateAccountDoc;
  purchases: PurchaseDoc[];
  verificationRequest: VerificationRequestDoc | null;
  myLivePlan: LivePlanDoc | null;
  safetyCheckIn: SafetyCheckInDoc | null;
  myVouches: VouchDoc[];
  onOpenEditProfile: () => void;
  onOpenFirstThreeDates: () => void;
  onOpenVerification: () => void;
  onOpenStatusComposer: () => void;
  onOpenLivePlanModal: () => void;
  onOpenSafetyCheckIn: () => void;
  onDeleteVouch: (vouchId: string) => Promise<void>;
  onUpdateLanguage: (language: string) => void;
  onUpdateBio: (bio: string) => void;
  onOpenStore: () => void;
  onNotifyToast: (message: string) => void;
  onSignOut: () => void;
}

export function ProfileView({
  publicProfile,
  privateAccount,
  purchases,
  verificationRequest,
  myLivePlan,
  safetyCheckIn,
  myVouches,
  onOpenEditProfile,
  onOpenFirstThreeDates,
  onOpenVerification,
  onOpenStatusComposer,
  onOpenLivePlanModal,
  onOpenSafetyCheckIn,
  onDeleteVouch,
  onUpdateLanguage,
  onUpdateBio,
  onOpenStore,
  onNotifyToast,
  onSignOut,
}: ProfileViewProps) {
  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState(publicProfile.bio);

  const handleCopyVouchLink = async () => {
    const url = `${window.location.origin}/vouch?uid=${encodeURIComponent(publicProfile.userId)}&name=${encodeURIComponent(publicProfile.displayName)}`;
    try {
      await navigator.clipboard.writeText(url);
      onNotifyToast('Friend vouch link copied — send it to a trusted friend');
    } catch {
      onNotifyToast('Share this page: /vouch?uid=' + publicProfile.userId);
    }
  };

  const handleSaveBio = () => {
    onUpdateBio(bioDraft.trim().slice(0, LIMITS.bioMax));
    setEditingBio(false);
  };

  const tierLabel =
    privateAccount.goldTier === 'free'
      ? 'Free member'
      : privateAccount.goldTier === 'yearly_7999'
        ? 'Cupid Plus · Yearly'
        : privateAccount.goldTier === 'monthly_699' ||
            privateAccount.goldTier === 'monthly_999'
          ? 'Cupid Plus · Monthly'
          : 'Cupid Plus · Weekly';

  const isVerified =
    publicProfile.verified || verificationRequest?.status === 'verified';
  const isPendingReview =
    !isVerified && verificationRequest?.status === 'pending';

  const detailFields = [
    { label: 'Gender', value: publicProfile.gender },
    { label: 'Occupation', value: publicProfile.occupation },
    { label: 'Education', value: publicProfile.education },
    {
      label: 'Height',
      value:
        publicProfile.heightCm && publicProfile.heightCm > 0
          ? `${publicProfile.heightCm} cm`
          : '',
    },
    { label: 'Religion', value: publicProfile.religion },
    { label: 'Smoking', value: publicProfile.smoking },
    { label: 'Drinking', value: publicProfile.drinking },
    { label: 'Pets', value: publicProfile.pets },
    { label: 'Family plans', value: publicProfile.kids },
    { label: 'Zodiac', value: publicProfile.zodiac },
  ];

  const filledChecks = [
    Boolean(publicProfile.bio),
    Boolean(publicProfile.dailyStatus),
    Boolean(publicProfile.occupation),
    Boolean(publicProfile.education),
    Boolean(publicProfile.religion),
    Boolean(publicProfile.heightCm && publicProfile.heightCm > 0),
    Boolean(publicProfile.smoking),
    Boolean(publicProfile.drinking),
    Boolean(publicProfile.pets),
    Boolean(publicProfile.promptAnswer),
    Boolean(isVerified || isPendingReview),
  ];
  const completeness = Math.round(
    (filledChecks.filter(Boolean).length / filledChecks.length) * 100,
  );

  const spokenList =
    publicProfile.spokenLanguages && publicProfile.spokenLanguages.length > 0
      ? publicProfile.spokenLanguages
      : [publicProfile.language];

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header Card */}
      <div className="glass-panel rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onOpenStatusComposer}
              aria-label={
                publicProfile.dailyStatus
                  ? 'Edit your daily status'
                  : 'Add a daily status'
              }
              title="Tap to set or edit daily status"
              className="relative shrink-0 group focus:outline-none"
            >
              <span
                className={`block w-[76px] h-[76px] rounded-full p-[3px] transition-transform group-hover:scale-105 ${
                  publicProfile.dailyStatus
                    ? 'rose-violet-gradient shadow-lg shadow-fuchsia-950/60'
                    : 'border-2 border-dashed border-fuchsia-400/60'
                }`}
              >
                <AvatarPortrait
                  src={publicProfile.photoUrl}
                  alt={publicProfile.displayName}
                  initials={publicProfile.displayName.slice(0, 2).toUpperCase()}
                  fallbackGradient="linear-gradient(135deg, #f52095, #8b2cf5)"
                  className="w-full h-full rounded-full border-2 border-[#12071d]"
                />
              </span>
              <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full rose-violet-gradient border-2 border-[#12071d] flex items-center justify-center text-white shadow-md">
                {publicProfile.dailyStatus ? (
                  <Edit3 className="w-3 h-3" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
              </span>
            </button>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-2xl font-bold text-white truncate">
                  {publicProfile.displayName}, {publicProfile.age}
                </h2>
                {isVerified && (
                  <ShieldCheck
                    className="w-5 h-5 text-emerald-400 shrink-0"
                    aria-label="Verified profile"
                  />
                )}
              </div>
              <p className="text-sm text-[#a199b5] truncate">
                {publicProfile.city}, {publicProfile.country} · {publicProfile.intention}
              </p>
              <button
                type="button"
                onClick={onOpenStatusComposer}
                className="text-xs text-fuchsia-300 hover:text-fuchsia-200 truncate block text-left"
              >
                {publicProfile.dailyStatus
                  ? `${publicProfile.dailyStatusMood} · ${publicProfile.dailyStatus}`
                  : 'Tap your photo to add a daily status'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenEditProfile}
              className="rose-violet-gradient min-h-[42px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:opacity-95 transition-opacity"
            >
              <UserCog className="w-4 h-4" />
              <span>Edit profile</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[42px] px-3.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-medium text-[#e6e0f0] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>

        {/* Profile Completeness */}
        <div className="space-y-1.5 pt-3 border-t border-white/10">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#a199b5]">Profile completeness</span>
            <span className="font-semibold text-white tabular-nums">{completeness}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
            <div
              className="h-full rose-violet-gradient rounded-full transition-all duration-300"
              style={{ width: `${completeness}%` }}
            />
          </div>
        </div>
      </div>

      {/* Photos Gallery Card */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Your photos
            </h3>
            <p className="text-xs text-[#a199b5]">
              Add up to 6 photos and choose your main profile picture.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenEditProfile}
            className="text-xs font-medium text-fuchsia-300 hover:text-fuchsia-200 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Manage</span>
          </button>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
          {(publicProfile.photos && publicProfile.photos.length > 0
            ? publicProfile.photos
            : publicProfile.photoUrl
              ? [publicProfile.photoUrl]
              : []
          ).map((src, idx) => (
            <button
              key={`${idx}-${src.slice(-12)}`}
              type="button"
              onClick={onOpenEditProfile}
              className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-white/15 hover:border-fuchsia-400/50 transition-colors"
            >
              <AvatarPortrait
                src={src}
                alt={`Your photo ${idx + 1}`}
                initials={publicProfile.displayName.slice(0, 2).toUpperCase()}
                fallbackGradient="linear-gradient(135deg, #f52095, #8b2cf5)"
                className="w-full h-full"
                showMonogramSize="sm"
              />
              {idx === 0 && (
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-fuchsia-500/85 text-[9px] font-semibold text-white">
                  Main
                </span>
              )}
            </button>
          ))}

          {((publicProfile.photos?.length || (publicProfile.photoUrl ? 1 : 0)) < 6) && (
            <button
              type="button"
              onClick={onOpenEditProfile}
              className="aspect-[3/4] rounded-2xl border border-dashed border-fuchsia-400/40 bg-white/4 hover:bg-fuchsia-500/10 flex flex-col items-center justify-center gap-1 text-fuchsia-200 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span className="text-[10px] font-medium">Add</span>
            </button>
          )}
        </div>
      </div>

      {/* Identity Verification Card */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
              isVerified
                ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                : isPendingReview
                  ? 'bg-amber-500/15 border-amber-400/30 text-amber-300'
                  : 'bg-rose-500/15 border-rose-400/30 text-rose-300'
            }`}
          >
            {isVerified ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : isPendingReview ? (
              <Clock className="w-5 h-5" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
          </div>
          <div className="space-y-1 min-w-0">
            <h3 className="font-display text-base font-bold text-white">
              {isVerified
                ? 'Verified profile'
                : isPendingReview
                  ? 'Verification under review'
                  : 'Get verified with selfie & passport'}
            </h3>
            <p className="text-xs text-[#a199b5] leading-relaxed">
              {isVerified
                ? 'Your identity check is complete and your shield badge is visible on Discovery and Radar.'
                : isPendingReview
                  ? `Submitted ${verificationRequest?.selfieFileName} and ${verificationRequest?.passportFileName}${verificationRequest?.passportLast4 ? ` (ending ${verificationRequest.passportLast4})` : ''}. Pending review.`
                  : 'Upload a live selfie and your passport photo page to request the Verified shield badge.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenVerification}
          className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
            isVerified
              ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/20'
              : 'bg-white/10 hover:bg-white/16 border border-white/12 text-white'
          }`}
        >
          {isPendingReview ? 'Update documents' : isVerified ? 'View details' : 'Start verification'}
        </button>
      </div>

      {/* Membership & Daily Status */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="glass-panel rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-amber-300 text-sm font-semibold">
              <Crown className="w-4 h-4" />
              <span>Membership</span>
            </div>
            <button
              type="button"
              onClick={onOpenStore}
              className="text-xs font-medium text-rose-300 hover:text-rose-200"
            >
              Manage
            </button>
          </div>
          <div className="space-y-1">
            <p className="font-display text-lg font-bold text-white">{tierLabel}</p>
            <p className="text-xs text-[#a199b5] flex items-center gap-1.5">
              <Globe2 className="w-3.5 h-3.5 text-violet-300" />
              <span>
                Worldwide Pass: {privateAccount.worldwidePassActive ? 'Active' : 'Not active'}
              </span>
            </p>
            <p className="text-xs text-[#766d8c] tabular-nums">
              {privateAccount.firstPurchaseUsed
                ? 'First-purchase discount redeemed'
                : '50% off first purchase available'}
            </p>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-white">Daily status</span>
            <button
              type="button"
              onClick={onOpenStatusComposer}
              className="text-xs font-medium text-rose-300 hover:text-rose-200 inline-flex items-center gap-1"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          </div>
          <p className="text-sm text-[#d8d1e6] leading-relaxed">
            {publicProfile.dailyStatus ? (
              <>
                <span className="text-rose-300 font-medium">
                  {publicProfile.dailyStatusMood}
                </span>
                {' · '}
                {publicProfile.dailyStatus}
              </>
            ) : (
              <span className="text-[#766d8c]">
                No status set today. Add one to appear in the Discovery strip.
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Voice Intro, Live Plan, Travel & Safety Shortcuts */}
      {(publicProfile.voiceIntroData || publicProfile.namePronunciation) && (
        <div className="glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-white">
              Your voice intro
            </h3>
            <button
              type="button"
              onClick={onOpenEditProfile}
              className="text-xs font-medium text-rose-300 hover:text-rose-200"
            >
              Update
            </button>
          </div>
          <VoiceIntroButton
            displayName={publicProfile.displayName}
            city={publicProfile.city}
            pronunciation={publicProfile.namePronunciation}
            audioData={publicProfile.voiceIntroData}
            durationSec={publicProfile.voiceIntroDuration}
          />
        </div>
      )}

      <div className="grid sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={onOpenLivePlanModal}
          className="glass-panel rounded-3xl p-5 text-left space-y-2 hover:border-fuchsia-400/40 transition-colors"
        >
          <div className="flex items-center gap-2 text-fuchsia-300 text-xs font-semibold">
            <CalendarPlus className="w-4 h-4" />
            <span>Live plan</span>
          </div>
          <p className="text-sm font-semibold text-white truncate">
            {myLivePlan?.isActive ? myLivePlan.title : 'Pin a meetup now'}
          </p>
          <p className="text-[11px] text-[#a199b5] truncate">
            {myLivePlan?.isActive
              ? `${myLivePlan.spot} · ${myLivePlan.startsInLabel}`
              : 'Show up on the Radar live strip.'}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenEditProfile}
          className="glass-panel rounded-3xl p-5 text-left space-y-2 hover:border-amber-400/40 transition-colors"
        >
          <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
            <Plane className="w-4 h-4" />
            <span>Upcoming trip</span>
          </div>
          <p className="text-sm font-semibold text-white truncate">
            {publicProfile.travelCity
              ? `${publicProfile.travelCity}${publicProfile.travelCountry ? `, ${publicProfile.travelCountry}` : ''}`
              : 'Add travel mode'}
          </p>
          <p className="text-[11px] text-[#a199b5] truncate">
            {publicProfile.travelStartDate
              ? formatTripDates(publicProfile.travelStartDate, publicProfile.travelEndDate)
              : 'Match with locals before you land.'}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenSafetyCheckIn}
          className="glass-panel rounded-3xl p-5 text-left space-y-2 hover:border-emerald-400/40 transition-colors"
        >
          <div
            className={`flex items-center gap-2 text-xs font-semibold ${
              safetyCheckIn?.status === 'active' ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {safetyCheckIn?.status === 'active' ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <ShieldAlert className="w-4 h-4" />
            )}
            <span>Safety check-in</span>
          </div>
          <p className="text-sm font-semibold text-white truncate">
            {safetyCheckIn?.status === 'active'
              ? `Timer active · ${safetyCheckIn.matchName || 'Date'}`
              : 'Set a date check-in'}
          </p>
          <p className="text-[11px] text-[#a199b5] truncate">
            {safetyCheckIn?.status === 'active'
              ? safetyCheckIn.location || 'Private timer running'
              : 'Private countdown & trusted contact note.'}
          </p>
        </button>
      </div>

      {/* App Install & Push Notifications (iOS & Android) */}
      <NotificationSettingsCard onNotifyToast={onNotifyToast} />

      {/* Personal Details & Lifestyle (Bumpy-style) */}
      <div className="glass-panel rounded-3xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="font-display text-base font-bold text-white">
              Personal details &amp; lifestyle
            </h3>
            <p className="text-xs text-[#a199b5]">
              Shown on your expanded card so matches see cultural and lifestyle fit right away.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenEditProfile}
            className="text-xs font-medium text-rose-300 hover:text-rose-200 whitespace-nowrap"
          >
            Edit details
          </button>
        </div>

        {/* Highlights row */}
        {(publicProfile.occupation || publicProfile.education || (publicProfile.heightCm ?? 0) > 0) && (
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#e6e0f0] pb-4 border-b border-white/10">
            {publicProfile.occupation && (
              <span className="inline-flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-rose-300" />
                {publicProfile.occupation}
              </span>
            )}
            {publicProfile.education && (
              <span className="inline-flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-violet-300" />
                {publicProfile.education}
              </span>
            )}
            {publicProfile.heightCm && publicProfile.heightCm > 0 ? (
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Ruler className="w-4 h-4 text-amber-300" />
                {publicProfile.heightCm} cm
              </span>
            ) : null}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4">
          {detailFields.map((field) => (
            <div key={field.label} className="space-y-0.5">
              <p className="text-[11px] text-[#766d8c]">{field.label}</p>
              <p className={`text-sm ${field.value ? 'text-[#f5f2fa] font-medium' : 'text-[#5b5370]'}`}>
                {field.value || 'Add in edit'}
              </p>
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <p className="text-[11px] text-[#766d8c]">Languages spoken</p>
            <p className="text-sm text-[#f5f2fa] font-medium">
              {spokenList.join(' · ')}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-[11px] text-[#766d8c]">Mother tongue</p>
            <p
              className={`text-sm ${
                publicProfile.motherTongue
                  ? 'text-[#f5f2fa] font-medium'
                  : 'text-[#5b5370]'
              }`}
            >
              {publicProfile.motherTongue || 'Add in edit'}
            </p>
          </div>
        </div>

        {publicProfile.promptAnswer && (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-rose-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{publicProfile.promptQuestion || 'My prompt'}</span>
            </div>
            <p className="text-sm text-[#f5f2fa] leading-relaxed">
              {publicProfile.promptAnswer}
            </p>
          </div>
        )}
      </div>

      {/* First 3 Dates Compatibility Card */}
      <FirstThreeDatesCard
        profile={publicProfile}
        title="Your First 3 Dates"
        onEdit={onOpenFirstThreeDates}
      />

      {/* Friend Vouches Card */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-emerald-300">
              <HeartHandshake className="w-4 h-4" />
              <h3 className="font-display text-base font-bold text-white">
                Friend vouches ({myVouches.length})
              </h3>
            </div>
            <p className="text-xs text-[#a199b5]">
              Share your private link so real friends can leave a short vouch quote on your profile.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyVouchLink()}
            className="min-h-[40px] px-4 rounded-xl bg-emerald-500/16 hover:bg-emerald-500/24 border border-emerald-400/35 text-xs font-semibold text-emerald-100 inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy vouch link</span>
          </button>
        </div>

        {myVouches.length === 0 ? (
          <div className="rounded-2xl bg-white/4 border border-dashed border-white/15 p-4 text-xs text-[#a199b5]">
            No vouches yet. Profiles with even one vouch from a best friend or sibling earn far higher trust.
          </div>
        ) : (
          <div className="space-y-2.5">
            {myVouches.map((vouch) => (
              <div
                key={vouch.id}
                className="rounded-2xl bg-emerald-500/8 border border-emerald-400/25 p-4 flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <p className="text-sm text-white leading-relaxed">&ldquo;{vouch.quote}&rdquo;</p>
                  <p className="text-xs text-emerald-300 font-medium">
                    — {vouch.authorName} · {vouch.relationship}
                  </p>
                </div>
                {vouch.id && (
                  <button
                    type="button"
                    onClick={() => void onDeleteVouch(vouch.id!)}
                    aria-label={`Delete vouch from ${vouch.authorName}`}
                    className="min-h-[34px] min-w-[34px] rounded-lg text-[#9e91b5] hover:bg-rose-500/20 hover:text-rose-200 flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bio, Interests & Translation Language */}
      <div className="glass-panel rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div>
            <h3 className="font-display font-semibold text-sm text-white">
              Chat translation language
            </h3>
            <p className="text-xs text-[#a199b5]">
              Incoming messages translate into this language on demand.
            </p>
          </div>
          <select
            value={privateAccount.preferredLanguage}
            onChange={(e) => onUpdateLanguage(e.target.value)}
            className="min-h-[42px] rounded-xl bg-[#161022] border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-rose-400/70"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2.5 pb-4 border-b border-white/10">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm text-white">About you</h3>
            {!editingBio ? (
              <button
                type="button"
                onClick={() => {
                  setBioDraft(publicProfile.bio);
                  setEditingBio(true);
                }}
                className="text-xs font-medium text-rose-300 hover:text-rose-200"
              >
                Edit bio
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSaveBio}
                className="text-xs font-medium text-emerald-300 inline-flex items-center gap-1"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save</span>
              </button>
            )}
          </div>
          {editingBio ? (
            <textarea
              value={bioDraft}
              onChange={(e) => setBioDraft(e.target.value)}
              maxLength={LIMITS.bioMax}
              rows={3}
              className="w-full rounded-2xl bg-white/5 border border-white/12 px-4 py-3 text-sm text-white focus:outline-none focus:border-rose-400/70 resize-none"
            />
          ) : (
            <p className="text-sm text-[#d8d1e6] leading-relaxed">
              {publicProfile.bio || 'Tell matches a little about yourself.'}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm text-white">Interests</h3>
            <button
              type="button"
              onClick={onOpenEditProfile}
              className="text-xs font-medium text-rose-300 hover:text-rose-200"
            >
              Manage
            </button>
          </div>
          <p className="text-xs text-[#a199b5]">
            {publicProfile.interests?.length
              ? publicProfile.interests.join(' · ')
              : 'No interests added yet.'}
          </p>
        </div>
      </div>

      {/* Purchase History */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Receipt className="w-4 h-4 text-rose-300" />
          <span>Purchase receipts</span>
        </div>

        {purchases.length === 0 ? (
          <p className="text-xs text-[#766d8c]">
            No purchases yet. Your 50% new-user discount is still ready to use.
          </p>
        ) : (
          <div className="divide-y divide-white/8">
            {purchases.map((item, idx) => (
              <div
                key={item.id || idx}
                className="py-3 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium text-white truncate">{item.itemLabel}</p>
                  <p className="text-xs text-[#a199b5] truncate">
                    {item.paymentMethod ? `${item.paymentMethod} · ` : ''}
                    {item.firstPurchaseApplied ? '50% welcome discount' : 'Standard rate'}
                  </p>
                  {item.paymentRef && (
                    <p className="text-[10px] text-[#7e7294] font-mono truncate">
                      {item.paymentRef}
                    </p>
                  )}
                </div>
                <span className="font-display font-bold text-white tabular-nums shrink-0">
                  {formatMoney(item.finalAmount ?? item.finalPriceInr, item.currency || 'INR')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
