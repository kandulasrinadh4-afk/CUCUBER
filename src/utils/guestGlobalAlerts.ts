import { AlertPreferences, AlertPreset } from '../types';

/**
 * Isolated localStorage key for unauthenticated (guest) global alert preferences.
 * Never shared with signed-in Firebase accounts and never synced to Firestore on sign-in.
 */
export const GUEST_GLOBAL_ALERTS_KEY = 'cucuber_guest_global_alerts_v1';

const VALID_PRESETS = new Set<AlertPreset['id']>(['essential', 'balanced', 'everything', 'custom']);

const pickBoolean = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

/**
 * Safely merges a raw parsed object into default AlertPreferences while preserving
 * every explicit boolean value (including `false`) and valid preset name.
 */
export function normalizeGuestGlobalAlerts(
  raw: unknown,
  defaults: AlertPreferences
): AlertPreferences {
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const data = raw as Partial<AlertPreferences> & {
    events?: Partial<AlertPreferences['events']>;
    quietHours?: Partial<AlertPreferences['quietHours']>;
  };

  const preset: AlertPreset['id'] =
    typeof data.preset === 'string' && VALID_PRESETS.has(data.preset as AlertPreset['id'])
      ? (data.preset as AlertPreset['id'])
      : defaults.preset;

  const rawEvents: Partial<AlertPreferences['events']> =
    data.events && typeof data.events === 'object' ? data.events : {};
  const rawQuiet: Partial<AlertPreferences['quietHours']> =
    data.quietHours && typeof data.quietHours === 'object' ? data.quietHours : {};

  return {
    preset,
    busyMode: pickBoolean(data.busyMode, defaults.busyMode),
    pushEnabled: pickBoolean(data.pushEnabled, defaults.pushEnabled ?? true),
    soundEnabled: pickBoolean(data.soundEnabled, defaults.soundEnabled),
    vibrationEnabled: pickBoolean(data.vibrationEnabled, defaults.vibrationEnabled),
    quietHours: {
      enabled: pickBoolean(rawQuiet.enabled, defaults.quietHours.enabled),
      start: typeof rawQuiet.start === 'string' ? rawQuiet.start : defaults.quietHours.start,
      end: typeof rawQuiet.end === 'string' ? rawQuiet.end : defaults.quietHours.end,
    },
    events: {
      matchStart: pickBoolean(rawEvents.matchStart, defaults.events.matchStart),
      toss: pickBoolean(rawEvents.toss, defaults.events.toss),
      matchResult: pickBoolean(rawEvents.matchResult, defaults.events.matchResult),
      wicket: pickBoolean(rawEvents.wicket, defaults.events.wicket),
      halfCentury: pickBoolean(rawEvents.halfCentury, defaults.events.halfCentury),
      century: pickBoolean(rawEvents.century, defaults.events.century),
      boundaries: pickBoolean(rawEvents.boundaries, defaults.events.boundaries),
      rainDelay: pickBoolean(rawEvents.rainDelay, defaults.events.rainDelay),
      playResumed: pickBoolean(rawEvents.playResumed, defaults.events.playResumed),
      criticalOvers: pickBoolean(rawEvents.criticalOvers, defaults.events.criticalOvers),
    },
  };
}

export function loadGuestGlobalAlerts(defaults: AlertPreferences): AlertPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return defaults;
  }
  try {
    const raw = window.localStorage.getItem(GUEST_GLOBAL_ALERTS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return normalizeGuestGlobalAlerts(parsed, defaults);
  } catch {
    return defaults;
  }
}

export function saveGuestGlobalAlerts(preferences: AlertPreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(GUEST_GLOBAL_ALERTS_KEY, JSON.stringify(preferences));
  } catch {
    // Ignore storage quota errors
  }
}
