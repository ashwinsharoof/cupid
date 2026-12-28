import { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { LIMITS, STATUS_MOODS } from '../types';

interface StatusComposerModalProps {
  initialText: string;
  initialMood: string;
  saving: boolean;
  onClose: () => void;
  onSave: (statusText: string, mood: string) => void;
  onClear: () => void;
}

export function StatusComposerModal({
  initialText,
  initialMood,
  saving,
  onClose,
  onSave,
  onClear,
}: StatusComposerModalProps) {
  const [text, setText] = useState(initialText);
  const [mood, setMood] = useState(initialMood || STATUS_MOODS[0]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSave(text.trim().slice(0, LIMITS.statusMax), mood);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="glass-panel rounded-t-3xl sm:rounded-3xl w-full max-w-md p-6 space-y-5 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-[#f5f2fa]">
              Daily status
            </h2>
            <p className="text-xs text-[#a199b5]">
              Shown above Discovery and on your radar pin for 24 hours.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close status editor"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a199b5] hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <span className="text-xs font-medium text-[#a199b5]">Pick a mood</span>
            <div className="grid grid-cols-4 gap-2">
              {STATUS_MOODS.map((item) => {
                const active = mood === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setMood(item)}
                    className={`min-h-[38px] px-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap truncate border ${
                      active
                        ? 'bg-rose-500/20 border-rose-400/50 text-white'
                        : 'bg-white/5 border-white/10 text-[#a199b5] hover:text-white'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#a199b5]">
              <span>What are you up to today?</span>
              <span className="tabular-nums">
                {text.length}/{LIMITS.statusMax}
              </span>
            </div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={LIMITS.statusMax}
              rows={3}
              placeholder="e.g. Exploring a new bookstore café this evening"
              className="w-full rounded-2xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-[#f5f2fa] focus:outline-none focus:border-rose-400/70 resize-none"
            />
          </label>

          <div className="flex items-center gap-3">
            {initialText && (
              <button
                type="button"
                onClick={onClear}
                disabled={saving}
                className="min-h-[46px] px-4 rounded-2xl text-sm font-medium text-rose-300 bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/20 transition-colors inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving || !text.trim()}
              className="rose-violet-gradient flex-1 min-h-[46px] rounded-2xl text-sm font-medium text-white hover:opacity-95 transition-opacity disabled:opacity-50"
            >
              {saving ? 'Updating…' : 'Post daily status'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
