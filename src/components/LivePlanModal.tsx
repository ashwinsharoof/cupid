import { useState } from 'react';
import { MapPin, Trash2, X } from 'lucide-react';
import { LIVE_PLAN_CATEGORIES, LIMITS, type LivePlanCategory, type LivePlanDoc } from '../types';

interface LivePlanModalProps {
  existingPlan: LivePlanDoc | null;
  defaultCity: string;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: {
    title: string;
    spot: string;
    category: LivePlanCategory;
    hoursValid: number;
    startsInLabel: string;
  }) => void;
  onClear: () => void;
}

const TIME_WINDOWS = [
  { label: 'Right now (2h)', hours: 2, startsInLabel: 'Right now' },
  { label: 'In 1 hour (3h)', hours: 3, startsInLabel: 'In 1 hour' },
  { label: 'This evening (5h)', hours: 5, startsInLabel: 'This evening' },
  { label: 'Tonight (8h)', hours: 8, startsInLabel: 'Tonight' },
];

export function LivePlanModal({
  existingPlan,
  defaultCity,
  saving,
  onClose,
  onSave,
  onClear,
}: LivePlanModalProps) {
  const [title, setTitle] = useState(existingPlan?.title || '');
  const [spot, setSpot] = useState(existingPlan?.spot || '');
  const [category, setCategory] = useState<LivePlanCategory>(
    existingPlan?.category || 'Coffee',
  );
  const [windowIdx, setWindowIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim().slice(0, LIMITS.planTitleMax);
    const cleanedSpot = spot.trim().slice(0, LIMITS.planSpotMax);
    if (!cleanedTitle) {
      setError('Add a short plan title (e.g., Filter coffee & walk).');
      return;
    }
    if (!cleanedSpot) {
      setError('Add a neighborhood or spot.');
      return;
    }
    setError(null);
    const chosen = TIME_WINDOWS[windowIdx] || TIME_WINDOWS[0];
    onSave({
      title: cleanedTitle,
      spot: cleanedSpot,
      category,
      hoursValid: chosen.hours,
      startsInLabel: chosen.startsInLabel,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md glass-panel rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Pin a live plan</h2>
            <p className="text-xs text-[#a199b5]">
              Share what you are doing in {defaultCity} for the next few hours
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close live plan composer"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#b5a7c8] hover:bg-white/10 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-2">
            <span className="text-xs font-medium text-[#b5a7c8] block">Vibe</span>
            <div className="grid grid-cols-4 gap-1.5">
              {LIVE_PLAN_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[38px] px-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                      active
                        ? 'rose-violet-gradient border-transparent text-white'
                        : 'bg-white/5 border-white/10 text-[#b5a7c8] hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#b5a7c8]">What&apos;s the plan?</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={LIMITS.planTitleMax}
              placeholder="e.g. Cold brew and bookstore stroll"
              className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-fuchsia-400/70"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#b5a7c8] inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-fuchsia-300" />
              <span>Neighborhood or spot</span>
            </span>
            <input
              type="text"
              value={spot}
              onChange={(e) => setSpot(e.target.value)}
              maxLength={LIMITS.planSpotMax}
              placeholder={`e.g. Indiranagar 12th Main, ${defaultCity}`}
              className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-fuchsia-400/70"
            />
          </label>

          <div className="space-y-2">
            <span className="text-xs font-medium text-[#b5a7c8] block">Timing</span>
            <div className="grid grid-cols-2 gap-2">
              {TIME_WINDOWS.map((win, idx) => {
                const active = windowIdx === idx;
                return (
                  <button
                    key={win.label}
                    type="button"
                    onClick={() => setWindowIdx(idx)}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-fuchsia-500/20 border-fuchsia-400/50 text-white'
                        : 'bg-white/5 border-white/10 text-[#b5a7c8] hover:text-white'
                    }`}
                  >
                    {win.label}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2.5 pt-2">
            {existingPlan?.isActive && (
              <button
                type="button"
                disabled={saving}
                onClick={onClear}
                aria-label="Remove live plan"
                className="min-h-[46px] px-4 rounded-2xl bg-white/6 hover:bg-rose-500/20 text-rose-300 border border-white/10 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="rose-violet-gradient flex-1 min-h-[46px] rounded-2xl text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
            >
              {saving ? 'Pinning…' : existingPlan?.isActive ? 'Update plan' : 'Pin to Radar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
