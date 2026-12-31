import { useState } from 'react';
import { Check, Loader2, Sparkles, X } from 'lucide-react';
import {
  FIRST_DATE_CARDS,
  PLANNING_STYLE_OPTIONS,
  RHYTHM_STYLE_OPTIONS,
  SOCIAL_ENERGY_OPTIONS,
  type PlanningStyle,
  type PublicProfileDoc,
  type RhythmStyle,
  type SocialEnergy,
} from '../types';

export interface FirstThreeDatesPayload {
  firstThreeDates: string[];
  rhythmStyle: RhythmStyle | '';
  socialEnergy: SocialEnergy | '';
  planningStyle: PlanningStyle | '';
}

interface FirstThreeDatesModalProps {
  profile: PublicProfileDoc;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: FirstThreeDatesPayload) => Promise<void>;
}

export function FirstThreeDatesModal({
  profile,
  saving,
  onClose,
  onSave,
}: FirstThreeDatesModalProps) {
  const [selected, setSelected] = useState<string[]>(
    profile.firstThreeDates && profile.firstThreeDates.length > 0
      ? profile.firstThreeDates.slice(0, 3)
      : ['coffee_walk', 'street_food', 'sunset_view'],
  );
  const [rhythmStyle, setRhythmStyle] = useState<RhythmStyle | ''>(
    profile.rhythmStyle || 'Flexible',
  );
  const [socialEnergy, setSocialEnergy] = useState<SocialEnergy | ''>(
    profile.socialEnergy || 'Balanced',
  );
  const [planningStyle, setPlanningStyle] = useState<PlanningStyle | ''>(
    profile.planningStyle || 'Go with flow',
  );
  const [error, setError] = useState<string | null>(null);

  const toggleCard = (id: string) => {
    setError(null);
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 3) {
        setError('Pick up to 3 date cards — tap one to swap it out.');
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selected.length !== 3) {
      setError('Choose exactly 3 ideal first-date cards.');
      return;
    }
    setError(null);
    await onSave({
      firstThreeDates: selected.slice(0, 3),
      rhythmStyle,
      socialEnergy,
      planningStyle,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => !saving && onClose()}
    >
      <div
        className="glass-panel rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-white/10 flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-fuchsia-300 text-xs font-semibold">
              <Sparkles className="w-4 h-4" />
              <span>Compatibility cards</span>
            </div>
            <h2 className="font-display text-xl font-bold text-white">
              Your First 3 Dates
            </h2>
            <p className="text-xs text-[#a199b5]">
              Pick 3 ideal first dates and your pace so matches know instantly what to suggest.
            </p>
          </div>
          {!saving && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close First 3 Dates modal"
              className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-[#a199b5] hover:bg-white/10 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">Pick 3 date cards</span>
              <span className="text-fuchsia-300 font-semibold tabular-nums">
                {selected.length} / 3 selected
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {FIRST_DATE_CARDS.map((card) => {
                const active = selected.includes(card.id);
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => toggleCard(card.id)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-colors flex items-start justify-between gap-2 ${
                      active
                        ? 'bg-fuchsia-500/20 border-fuchsia-400/60 text-white'
                        : 'bg-white/4 border-white/10 text-[#c7badb] hover:bg-white/8'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold leading-snug">{card.label}</p>
                      <p className="text-[10px] text-[#9e91b5] mt-0.5">{card.category}</p>
                    </div>
                    {active && <Check className="w-4 h-4 text-fuchsia-300 shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-white">Daily pace</p>
              <div className="grid grid-cols-3 gap-2">
                {RHYTHM_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setRhythmStyle(opt)}
                    className={`min-h-[38px] rounded-xl border text-xs font-medium transition-colors ${
                      rhythmStyle === opt
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                        : 'bg-white/4 border-white/10 text-[#c7badb] hover:bg-white/8'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-white">Social energy</p>
              <div className="grid grid-cols-3 gap-2">
                {SOCIAL_ENERGY_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSocialEnergy(opt)}
                    className={`min-h-[38px] rounded-xl border text-xs font-medium transition-colors ${
                      socialEnergy === opt
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                        : 'bg-white/4 border-white/10 text-[#c7badb] hover:bg-white/8'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-white">Planning style</p>
              <div className="grid grid-cols-3 gap-2">
                {PLANNING_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setPlanningStyle(opt)}
                    className={`min-h-[38px] rounded-xl border text-xs font-medium transition-colors ${
                      planningStyle === opt
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                        : 'bg-white/4 border-white/10 text-[#c7badb] hover:bg-white/8'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-300 bg-rose-500/12 border border-rose-500/30 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl bg-white/6 hover:bg-white/12 text-xs font-medium text-[#c7badb]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rose-violet-gradient flex-1 min-h-[46px] rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving…</span>
                </>
              ) : (
                <span>Save compatibility cards</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
