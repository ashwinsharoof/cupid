import { useState } from 'react';
import { CheckCircle2, Flag, Loader2, X } from 'lucide-react';
import { LIMITS, REPORT_REASONS, type ReportReason } from '../types';

export interface ReportTarget {
  userId: string;
  displayName: string;
}

interface ReportUserModalProps {
  target: ReportTarget;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: { reason: ReportReason; comment: string }) => Promise<void>;
}

export function ReportUserModal({
  target,
  submitting,
  onClose,
  onSubmit,
}: ReportUserModalProps) {
  const [reason, setReason] = useState<ReportReason>(REPORT_REASONS[0]);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = comment.trim().slice(0, LIMITS.reportCommentMax);
    if (!trimmed) {
      setError('Please add a brief comment so our team can review this report.');
      return;
    }
    setError(null);
    try {
      await onSubmit({ reason, comment: trimmed });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="glass-panel rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-white/10 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-rose-300 text-xs font-semibold">
              <Flag className="w-4 h-4" />
              <span>Report user</span>
            </div>
            <h2 className="font-display text-lg font-bold text-white">
              Report {target.displayName}
            </h2>
            <p className="text-xs text-[#a199b5]">
              Reports are confidential and reviewed directly in the admin console.
            </p>
          </div>
          {!submitting && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report modal"
              className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-[#a199b5] hover:bg-white/10 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {sent ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7 text-emerald-300" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-white">Report submitted</h3>
              <p className="text-xs text-[#a199b5] leading-relaxed">
                Thank you for helping keep Cupid safe. Our moderation team will review your report against {target.displayName}.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rose-violet-gradient w-full min-h-[46px] rounded-2xl text-sm font-semibold text-white"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#f5f2fa]">Reason for report</p>
              <div className="grid grid-cols-1 gap-1.5">
                {REPORT_REASONS.map((option) => {
                  const active = reason === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setReason(option)}
                      className={`min-h-[42px] px-3.5 rounded-xl border text-left text-xs font-medium transition-colors ${
                        active
                          ? 'bg-rose-500/18 border-rose-400/60 text-white'
                          : 'bg-white/4 border-white/10 text-[#c7badb] hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#f5f2fa]">Details / comment</span>
                <span className="text-[#8e82a3] tabular-nums">
                  {comment.length}/{LIMITS.reportCommentMax}
                </span>
              </div>
              <textarea
                rows={4}
                maxLength={LIMITS.reportCommentMax}
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  setError(null);
                }}
                placeholder="Tell us what happened…"
                className="w-full rounded-xl bg-white/5 border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-[#766d8c] focus:outline-none focus:border-rose-400/60 resize-none"
              />
            </label>

            {error && (
              <p className="text-xs text-rose-300 bg-rose-500/12 border border-rose-500/30 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl bg-white/6 hover:bg-white/12 text-xs font-medium text-[#c7badb]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting…</span>
                  </>
                ) : (
                  <>
                    <Flag className="w-4 h-4" />
                    <span>Submit report</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
