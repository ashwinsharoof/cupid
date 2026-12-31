import {
  BookOpen,
  Calendar,
  Car,
  Clapperboard,
  Coffee,
  Dices,
  Footprints,
  Music,
  Palette,
  Send,
  Sparkles,
  Sun,
  Utensils,
  Wine,
} from 'lucide-react';
import {
  computeCompatibility,
  getProfileDateCards,
  getProfileTraits,
} from '../lib/compatibility';
import type { DiscoveryProfile, PublicProfileDoc } from '../types';

interface FirstThreeDatesCardProps {
  profile: PublicProfileDoc | DiscoveryProfile;
  currentUserProfile?: PublicProfileDoc | null;
  title?: string;
  compact?: boolean;
  onSuggestDate?: (label: string) => void;
  onEdit?: () => void;
}

function getCardIcon(id: string) {
  switch (id) {
    case 'coffee_walk':
      return Coffee;
    case 'street_food':
      return Utensils;
    case 'sunset_view':
      return Sun;
    case 'indie_film':
      return Clapperboard;
    case 'art_gallery':
      return Palette;
    case 'park_run':
      return Footprints;
    case 'live_music':
      return Music;
    case 'bookstore':
      return BookOpen;
    case 'cooking_night':
      return Utensils;
    case 'beach_drive':
      return Car;
    case 'board_games':
      return Dices;
    case 'rooftop':
      return Wine;
    default:
      return Calendar;
  }
}

export function FirstThreeDatesCard({
  profile,
  currentUserProfile,
  title = 'First 3 Dates',
  compact = false,
  onSuggestDate,
  onEdit,
}: FirstThreeDatesCardProps) {
  const cards = getProfileDateCards(profile);
  const traits = getProfileTraits(profile);
  const isSelf =
    currentUserProfile &&
    'userId' in profile &&
    profile.userId === currentUserProfile.userId;

  const compatibility =
    currentUserProfile && !isSelf
      ? computeCompatibility(currentUserProfile, profile)
      : null;

  return (
    <div className={`space-y-3 ${compact ? '' : 'bg-white/5 border border-white/10 rounded-2xl p-4'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" />
            <h4 className="text-xs font-semibold uppercase tracking-wide text-[#e5dff0]">
              {title}
            </h4>
            {compatibility && (
              <span className="text-[11px] font-bold text-emerald-300 tabular-nums">
                · {compatibility.score}% vibe match
              </span>
            )}
          </div>
          {compatibility && (
            <p className="text-[11px] text-[#b5a7c8] mt-0.5">{compatibility.summary}</p>
          )}
        </div>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="text-xs font-medium text-rose-300 hover:text-rose-200 shrink-0"
          >
            Edit
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {cards.map((card, index) => {
          const Icon = getCardIcon(card.id);
          const isShared = compatibility?.sharedCardIds.includes(card.id) || false;
          return (
            <div
              key={card.id}
              className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors ${
                isShared
                  ? 'bg-emerald-500/12 border-emerald-400/40'
                  : 'bg-[#140a21]/80 border-white/10'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="w-7 h-7 rounded-lg bg-white/8 flex items-center justify-center text-rose-200">
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[10px] font-medium text-[#9e91b5] tabular-nums">
                    #{index + 1} · {card.category}
                  </span>
                </div>
                <p className="text-xs font-semibold text-white leading-snug">{card.label}</p>
              </div>
              {onSuggestDate ? (
                <button
                  type="button"
                  onClick={() => onSuggestDate(card.label)}
                  className="w-full min-h-[30px] rounded-lg bg-white/8 hover:bg-rose-500/25 text-[11px] font-medium text-rose-100 inline-flex items-center justify-center gap-1 transition-colors"
                >
                  <Send className="w-3 h-3" />
                  <span>Suggest</span>
                </button>
              ) : isShared ? (
                <span className="text-[10px] font-semibold text-emerald-300">
                  Both picked this
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Rhythm / Energy / Planning Strip */}
      <div className="grid grid-cols-3 gap-2 pt-1 text-center">
        {[
          { label: 'Pace', value: traits.rhythmStyle || 'Flexible' },
          { label: 'Energy', value: traits.socialEnergy || 'Balanced' },
          { label: 'Planning', value: traits.planningStyle || 'Go with flow' },
        ].map((item) => {
          const matched = compatibility?.sharedTraits.includes(item.value) || false;
          return (
            <div
              key={item.label}
              className={`rounded-lg px-2 py-1.5 border ${
                matched
                  ? 'bg-emerald-500/10 border-emerald-400/30'
                  : 'bg-white/4 border-white/8'
              }`}
            >
              <p className="text-[10px] text-[#9e91b5]">{item.label}</p>
              <p className="text-[11px] font-medium text-white truncate">{item.value}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
