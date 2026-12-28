import { useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Download,
  Heart,
  MessageCircle,
  Send,
  Share,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  getNotificationPrefs,
  getNotificationSupport,
  requestNotificationPermission,
  saveNotificationPrefs,
  sendAppNotification,
  type NotificationCategory,
  type NotificationPrefs,
} from '../lib/notifications';

interface NotificationSettingsCardProps {
  onNotifyToast: (message: string) => void;
}

const PREF_ROWS: Array<{
  key: NotificationCategory;
  label: string;
  description: string;
  icon: typeof Heart;
}> = [
  {
    key: 'matches',
    label: 'New matches',
    description: 'Alert when someone you liked matches back.',
    icon: Heart,
  },
  {
    key: 'messages',
    label: 'New messages',
    description: 'Alert when a match sends you a reply.',
    icon: MessageCircle,
  },
  {
    key: 'likes',
    label: 'Likes & reveals',
    description: 'Alert for likes activity and profile unlocks.',
    icon: Sparkles,
  },
];

export function NotificationSettingsCard({
  onNotifyToast,
}: NotificationSettingsCardProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [support, setSupport] = useState(() => getNotificationSupport());
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => getNotificationPrefs());
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  const handleInstallClick = async () => {
    if (isIOS && !isInstallable) {
      setShowIOSGuide((curr) => !curr);
      return;
    }
    const accepted = await install();
    if (accepted) {
      onNotifyToast('Cupid installed to your Home Screen');
    }
  };

  const handleEnableNotifications = async () => {
    if (support.needsIOSInstall) {
      setShowIOSGuide(true);
      return;
    }
    setRequesting(true);
    try {
      await requestNotificationPermission();
      const updated = getNotificationSupport();
      setSupport(updated);
      if (updated.permission === 'granted') {
        onNotifyToast('Notifications enabled on this device');
      } else if (updated.permission === 'denied') {
        onNotifyToast('Notifications are blocked in browser settings');
      }
    } finally {
      setRequesting(false);
    }
  };

  const handleTogglePref = (key: NotificationCategory) => {
    const next: NotificationPrefs = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    saveNotificationPrefs(next);
  };

  const handleSendTest = async () => {
    setSendingTest(true);
    try {
      const sent = await sendAppNotification({
        title: 'Cupid notifications are active',
        body: 'You will get alerts for new matches and messages on this device.',
        tag: 'cupid-test-alert',
        category: 'matches',
        force: true,
      });
      onNotifyToast(
        sent ? 'Test notification sent' : 'Allow notifications in settings to test alerts',
      );
    } finally {
      setSendingTest(false);
    }
  };

  const statusLabel = support.needsIOSInstall
    ? 'Install on iPhone first'
    : !support.supported
      ? 'Not supported in this browser'
      : support.permission === 'granted'
        ? 'Active on this device'
        : support.permission === 'denied'
          ? 'Blocked in browser settings'
          : 'Alerts are turned off';

  return (
    <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
              support.permission === 'granted'
                ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                : support.permission === 'denied'
                  ? 'bg-rose-500/15 border-rose-400/30 text-rose-300'
                  : 'bg-fuchsia-500/15 border-fuchsia-400/30 text-fuchsia-300'
            }`}
          >
            {support.permission === 'denied' ? (
              <BellOff className="w-5 h-5" />
            ) : (
              <Bell className="w-5 h-5" />
            )}
          </div>
          <div className="space-y-0.5 min-w-0">
            <h3 className="font-display text-base font-bold text-white">
              App &amp; Notifications
            </h3>
            <p className="text-xs text-[#a199b5] leading-relaxed">
              {statusLabel} · Works on Android Chrome and iOS Safari 16.4+ Home Screen app.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {support.permission === 'granted' ? (
            <button
              type="button"
              onClick={handleSendTest}
              disabled={sendingTest}
              className="min-h-[40px] px-3.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60 transition-colors"
            >
              <Send className="w-3.5 h-3.5 text-fuchsia-300" />
              <span>{sendingTest ? 'Sending…' : 'Send test alert'}</span>
            </button>
          ) : support.supported && support.permission === 'default' ? (
            <button
              type="button"
              onClick={handleEnableNotifications}
              disabled={requesting}
              className="rose-violet-gradient min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-95 disabled:opacity-60 transition-opacity"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>
                {requesting
                  ? 'Requesting…'
                  : support.needsIOSInstall
                    ? 'Enable on iPhone'
                    : 'Enable alerts'}
              </span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Denied guidance */}
      {support.permission === 'denied' && (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-400/25 px-4 py-3 text-xs text-rose-100 leading-relaxed">
          Notifications are currently blocked. Open your browser or phone Settings → Notifications → Cupid and set alerts to Allow, then reload this page.
        </div>
      )}

      {/* Install Cupid App bar (hidden when already installed) */}
      {!isInstalled && (
        <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center shrink-0 text-violet-300">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-semibold text-white">
                  Install Cupid on your phone
                </p>
                <p className="text-xs text-[#a199b5] leading-relaxed">
                  {isIOS
                    ? 'iOS requires adding Cupid to your Home Screen before alerts can appear.'
                    : 'Add Cupid to your Home Screen for full-screen browsing and native alerts.'}
                </p>
              </div>
            </div>

            {isInstallable || isIOS ? (
              <button
                type="button"
                onClick={handleInstallClick}
                className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-white/16 border border-white/12 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                {isIOS && !isInstallable ? (
                  <>
                    <Share className="w-3.5 h-3.5 text-fuchsia-300" />
                    <span>{showIOSGuide ? 'Hide steps' : 'How to install'}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5 text-fuchsia-300" />
                    <span>Install app</span>
                  </>
                )}
              </button>
            ) : (
              <span className="text-[11px] text-[#8d82a6] shrink-0">
                Use browser menu → Install app
              </span>
            )}
          </div>

          {showIOSGuide && (
            <div className="pt-3 border-t border-white/10 grid sm:grid-cols-3 gap-2.5 text-xs text-[#e6e0f0]">
              <div className="rounded-xl bg-[#140a21]/80 border border-white/8 p-3 space-y-1">
                <p className="font-semibold text-fuchsia-300">1. Tap Share</p>
                <p className="text-[#a199b5] leading-snug">
                  Open this page in Safari and tap the Share button at the bottom.
                </p>
              </div>
              <div className="rounded-xl bg-[#140a21]/80 border border-white/8 p-3 space-y-1">
                <p className="font-semibold text-fuchsia-300">2. Add to Home Screen</p>
                <p className="text-[#a199b5] leading-snug">
                  Scroll down and tap “Add to Home Screen”, then tap Add.
                </p>
              </div>
              <div className="rounded-xl bg-[#140a21]/80 border border-white/8 p-3 space-y-1">
                <p className="font-semibold text-fuchsia-300">3. Enable alerts</p>
                <p className="text-[#a199b5] leading-snug">
                  Open Cupid from your Home Screen and tap Enable alerts here.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {isInstalled && (
        <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-400/20 rounded-2xl px-3.5 py-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Installed as a standalone Cupid app on this device.</span>
        </div>
      )}

      {/* Per-category toggles */}
      <div className="divide-y divide-white/8 pt-1 border-t border-white/10">
        {PREF_ROWS.map((row) => {
          const Icon = row.icon;
          const enabled = prefs[row.key];
          return (
            <div
              key={row.key}
              className="py-3 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 text-fuchsia-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">
                    {row.label}
                  </p>
                  <p className="text-xs text-[#a199b5] truncate">
                    {row.description}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label={`Toggle ${row.label} notifications`}
                onClick={() => handleTogglePref(row.key)}
                className={`relative w-11 h-6 rounded-full transition-colors shrink-0 focus:outline-none ${
                  enabled ? 'rose-violet-gradient' : 'bg-white/14'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                    enabled ? 'translate-x-[22px]' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
