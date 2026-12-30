import { useEffect, useState } from 'react';
import { CheckCircle2, Copy, ShieldAlert, ShieldCheck, Trash2, X } from 'lucide-react';
import { LIMITS, type SafetyCheckInDoc } from '../types';

interface SafetyCheckInModalProps {
  existing: SafetyCheckInDoc | null;
  defaultMatchName?: string;
  defaultLocation?: string;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: {
    matchName: string;
    location: string;
    contactName: string;
    contactPhone: string;
    minutes: number;
  }) => void;
  onMarkSafe: () => void;
  onClear: () => void;
  onNotifyToast: (message: string) => void;
}

const TIMER_OPTIONS = [
  { label: '15 min', minutes: 15 },
  { label: '30 min', minutes: 30 },
  { label: '1 hour', minutes: 60 },
  { label: '2 hours', minutes: 120 },
];

export function SafetyCheckInModal({
  existing,
  defaultMatchName = '',
  defaultLocation = '',
  saving,
  onClose,
  onSave,
  onMarkSafe,
  onClear,
  onNotifyToast,
}: SafetyCheckInModalProps) {
  const [matchName, setMatchName] = useState(existing?.matchName || defaultMatchName);
  const [location, setLocation] = useState(existing?.location || defaultLocation);
  const [contactName, setContactName] = useState(existing?.contactName || '');
  const [contactPhone, setContactPhone] = useState(existing?.contactPhone || '');
  const [minutes, setMinutes] = useState(60);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!existing || existing.status !== 'active') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [existing]);

  const checkInMs = existing?.checkInAt ? new Date(existing.checkInAt).getTime() : 0;
  const remainingSec = existing?.status === 'active' ? Math.max(0, Math.floor((checkInMs - nowMs) / 1000)) : 0;
  const minsLeft = Math.floor(remainingSec / 60);
  const secsLeft = remainingSec % 60;
  const overdue = existing?.status === 'active' && checkInMs > 0 && nowMs >= checkInMs;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchName.trim() || !location.trim() || !contactName.trim()) {
      setError('Enter who you are meeting, the spot, and a trusted contact name.');
      return;
    }
    setError(null);
    onSave({
      matchName: matchName.trim().slice(0, LIMITS.displayNameMax),
      location: location.trim().slice(0, LIMITS.safetyLocationMax),
      contactName: contactName.trim().slice(0, LIMITS.displayNameMax),
      contactPhone: contactPhone.trim().slice(0, LIMITS.safetyPhoneMax),
      minutes,
    });
  };

  const shareSummary = async () => {
    const who = existing?.matchName || matchName || 'my match';
    const where = existing?.location || location || 'a public spot';
    const text = `Cupid Date Check-In: Meeting ${who} at ${where}. Check in with me around ${new Date(
      existing?.checkInAt || Date.now() + minutes * 60000,
    ).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Cupid Safety Check-In', text });
      } else {
        await navigator.clipboard.writeText(text);
        onNotifyToast('Check-in message copied to clipboard');
      }
    } catch {
      // User cancelled share
    }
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
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">Date check-in</h2>
              <p className="text-xs text-[#a199b5]">Private safety timer only you can view</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close safety check-in"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#b5a7c8] hover:bg-white/10 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {existing?.status === 'active' ? (
            <div className="space-y-4">
              <div
                className={`rounded-2xl p-5 text-center space-y-2 border ${
                  overdue
                    ? 'bg-rose-500/15 border-rose-400/40'
                    : 'bg-emerald-500/10 border-emerald-400/30'
                }`}
              >
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-white">
                  {overdue ? (
                    <ShieldAlert className="w-4 h-4 text-rose-300" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                  )}
                  <span>{overdue ? 'Check-in time reached' : 'Timer active'}</span>
                </div>
                <p className="font-display text-4xl font-bold text-white tabular-nums">
                  {overdue
                    ? '00:00'
                    : `${String(minsLeft).padStart(2, '0')}:${String(secsLeft).padStart(2, '0')}`}
                </p>
                <p className="text-xs text-[#d8d1e6]">
                  Meeting {existing.matchName} at {existing.location}
                </p>
                <p className="text-[11px] text-[#a199b5]">
                  Trusted contact: {existing.contactName}
                  {existing.contactPhone ? ` · ${existing.contactPhone}` : ''}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={shareSummary}
                  className="min-h-[44px] px-4 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Share details</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={onMarkSafe}
                  className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>I&apos;m safe</span>
                </button>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={onClear}
                className="w-full min-h-[40px] rounded-xl text-xs text-[#a199b5] hover:text-rose-300 inline-flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Cancel timer</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {existing?.status === 'safe' && (
                <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/25 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Last date marked safe ({existing.matchName}).</span>
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#b5a7c8]">Meeting who?</span>
                <input
                  type="text"
                  value={matchName}
                  onChange={(e) => setMatchName(e.target.value)}
                  maxLength={LIMITS.displayNameMax}
                  placeholder="First name"
                  className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-emerald-400/70"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#b5a7c8]">Where?</span>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  maxLength={LIMITS.safetyLocationMax}
                  placeholder="Café, park, or venue name"
                  className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-emerald-400/70"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#b5a7c8]">Trusted friend</span>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    maxLength={LIMITS.displayNameMax}
                    placeholder="Name"
                    className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-emerald-400/70"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#b5a7c8]">Phone (optional)</span>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    maxLength={LIMITS.safetyPhoneMax}
                    placeholder="+91 …"
                    className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white tabular-nums focus:outline-none focus:border-emerald-400/70"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[#b5a7c8] block">Check-in reminder</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {TIMER_OPTIONS.map((opt) => (
                    <button
                      key={opt.minutes}
                      type="button"
                      onClick={() => setMinutes(opt.minutes)}
                      className={`min-h-[40px] rounded-xl text-xs font-medium border transition-colors tabular-nums ${
                        minutes === opt.minutes
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-white'
                          : 'bg-white/5 border-white/10 text-[#b5a7c8] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="rose-violet-gradient w-full min-h-[46px] rounded-2xl text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                {saving ? 'Starting…' : 'Start check-in timer'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
