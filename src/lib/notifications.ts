export type NotificationCategory = 'matches' | 'messages' | 'likes';

export interface NotificationPrefs {
  matches: boolean;
  messages: boolean;
  likes: boolean;
}

export interface NotificationSupport {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  isIOS: boolean;
  isStandalone: boolean;
  needsIOSInstall: boolean;
}

const PREFS_STORAGE_KEY = 'cupid_notification_prefs_v1';

const DEFAULT_PREFS: NotificationPrefs = {
  matches: true,
  messages: true,
  likes: true,
};

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAppleMobile = /iPhone|iPad|iPod/i.test(ua);
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isAppleMobile || isIPadOS;
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const displayStandalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const navigatorStandalone =
    'standalone' in window.navigator &&
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return Boolean(displayStandalone || navigatorStandalone);
}

export function getNotificationPrefs(): NotificationPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      matches: typeof parsed.matches === 'boolean' ? parsed.matches : true,
      messages: typeof parsed.messages === 'boolean' ? parsed.messages : true,
      likes: typeof parsed.likes === 'boolean' ? parsed.likes : true,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getNotificationSupport(): NotificationSupport {
  const isIOS = isIOSDevice();
  const isStandalone = isStandaloneMode();
  const hasNotificationAPI = typeof window !== 'undefined' && 'Notification' in window;
  const needsIOSInstall = isIOS && !isStandalone;

  if (!hasNotificationAPI) {
    return {
      supported: false,
      permission: 'unsupported',
      isIOS,
      isStandalone,
      needsIOSInstall,
    };
  }

  return {
    supported: true,
    permission: window.Notification.permission,
    isIOS,
    isStandalone,
    needsIOSInstall,
  };
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return window.Notification.permission;
  }
}

export interface SendNotificationOptions {
  title: string;
  body: string;
  tag: string;
  category: NotificationCategory;
  force?: boolean;
}

export async function sendAppNotification(
  options: SendNotificationOptions,
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (window.Notification.permission !== 'granted') {
    return false;
  }

  if (!options.force) {
    const prefs = getNotificationPrefs();
    if (!prefs[options.category]) {
      return false;
    }
  }

  const notificationOptions: NotificationOptions = {
    body: options.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: options.tag,
  };

  try {
    if ('serviceWorker' in navigator) {
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1200)),
      ]);
      if (registration) {
        await registration.showNotification(options.title, notificationOptions);
        return true;
      }
    }
  } catch {
    // Fall back to Window Notification constructor below
  }

  try {
    new window.Notification(options.title, notificationOptions);
    return true;
  } catch {
    return false;
  }
}
