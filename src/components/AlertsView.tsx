import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  Volume2,
  ShieldAlert,
  Sparkles,
  Zap,
  CheckCircle2,
  Radio,
  Sliders,
  AlertCircle,
  Play,
  Check,
  Smartphone,
  Vibrate,
  ChevronRight,
  Clock,
} from 'lucide-react';
import { MatchAlertPreference, MatchData, UserProfile, AlertPreferences } from '../types';
import { DEFAULT_USER } from '../data/mockData';
import { auth } from '../lib/firebase';
import { updateUserPreferences } from '../services/userService';
import {
  getActiveMatchAlertSubscriptions,
  getStableMatchId,
} from '../utils/matchAlertLifecycle';
import { saveGuestGlobalAlerts } from '../utils/guestGlobalAlerts';
import { DeviceNotificationsCard } from './DeviceNotificationsCard';

interface AlertsViewProps {
  user: UserProfile;
  setUser: React.Dispatch<React.SetStateAction<UserProfile>>;
  matches?: MatchData[];
  onOpenMatchAlerts?: (match: MatchData) => void;
  onUpdateMatchAlert?: (
    match: MatchData,
    patch: Partial<MatchAlertPreference>
  ) => Promise<void> | void;
  alertsLoading?: boolean;
}

export const AlertsView: React.FC<AlertsViewProps> = ({
  user,
  setUser,
  matches = [],
  onOpenMatchAlerts,
  onUpdateMatchAlert,
  alertsLoading = false,
}) => {
  const [activePreview, setActivePreview] = useState<string | null>(null);
  const [globalSaveError, setGlobalSaveError] = useState<string | null>(null);
  const [globalSaveStatus, setGlobalSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const isDark = user.theme === 'dark';
  const prefs = user.preferences || DEFAULT_USER.preferences;
  const events = prefs.events || DEFAULT_USER.preferences.events;
  const activeSubscriptions = getActiveMatchAlertSubscriptions(matches, user.matchAlerts);

  // Track latest preferences synchronously so rapid consecutive clicks never read stale closures
  const latestPrefsRef = useRef<AlertPreferences>(prefs);
  useEffect(() => {
    latestPrefsRef.current = user.preferences || DEFAULT_USER.preferences;
  }, [user.preferences]);

  const savedStatusTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (savedStatusTimerRef.current !== null) {
        window.clearTimeout(savedStatusTimerRef.current);
      }
    };
  }, []);

  const markSaved = () => {
    setGlobalSaveStatus('saved');
    if (savedStatusTimerRef.current !== null) {
      window.clearTimeout(savedStatusTimerRef.current);
    }
    savedStatusTimerRef.current = window.setTimeout(() => {
      setGlobalSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev));
    }, 1500);
  };

  const getEnabledLiveLabels = (pref?: MatchAlertPreference): string[] => {
    if (!pref) return [];
    const labels: string[] = [];
    if (pref.wicket) labels.push('Wickets');
    if (pref.fours) labels.push('Fours');
    if (pref.sixes) labels.push('Sixes');
    if (pref.milestones) labels.push('Milestones');
    if (pref.rainDelay) labels.push('Rain');
    if (pref.playResumed) labels.push('Resume');
    if (pref.matchResult) labels.push('Result');
    return labels;
  };

  const EVENT_TO_FIRESTORE_KEY: Partial<Record<keyof AlertPreferences['events'], 'wickets' | 'halfCentury' | 'milestones' | 'boundaries' | 'rainDelays' | 'playResumed' | 'criticalOvers' | 'matchResult'>> = {
    wicket: 'wickets',
    halfCentury: 'halfCentury',
    century: 'milestones',
    boundaries: 'boundaries',
    rainDelay: 'rainDelays',
    playResumed: 'playResumed',
    criticalOvers: 'criticalOvers',
    matchResult: 'matchResult',
  };

  const updatePreset = async (preset: AlertPreferences['preset']) => {
    if (alertsLoading) return;
    const prevPrefs = latestPrefsRef.current;
    const prevEvents = prevPrefs.events || DEFAULT_USER.preferences.events;
    let newEvents = { ...prevEvents };

    if (preset === 'essential') {
      newEvents = {
        ...prevEvents,
        matchStart: true,
        toss: false,
        matchResult: true,
        wicket: true,
        halfCentury: false,
        century: true,
        boundaries: false,
        rainDelay: true,
        playResumed: true,
        criticalOvers: true,
      };
    } else if (preset === 'balanced') {
      newEvents = {
        ...prevEvents,
        matchStart: true,
        toss: true,
        matchResult: true,
        wicket: true,
        halfCentury: true,
        century: true,
        boundaries: false,
        rainDelay: true,
        playResumed: true,
        criticalOvers: true,
      };
    } else if (preset === 'everything') {
      newEvents = {
        ...prevEvents,
        matchStart: true,
        toss: true,
        matchResult: true,
        wicket: true,
        halfCentury: true,
        century: true,
        boundaries: true,
        rainDelay: true,
        playResumed: true,
        criticalOvers: true,
      };
    }

    const nextPrefs: AlertPreferences = {
      ...prevPrefs,
      preset,
      events: newEvents,
    };
    latestPrefsRef.current = nextPrefs;

    setUser((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        preset,
        events: newEvents,
      },
    }));

    if (auth.currentUser?.uid) {
      setGlobalSaveError(null);
      setGlobalSaveStatus('saving');
      try {
        if (preset === 'custom') {
          await updateUserPreferences(auth.currentUser.uid, {
            defaultAlertPreset: 'custom',
          });
        } else {
          await updateUserPreferences(auth.currentUser.uid, {
            defaultAlertPreset: preset,
            notificationPreferences: {
              wickets: newEvents.wicket,
              halfCentury: newEvents.halfCentury,
              milestones: newEvents.century,
              boundaries: newEvents.boundaries,
              rainDelays: newEvents.rainDelay,
              playResumed: newEvents.playResumed,
              criticalOvers: newEvents.criticalOvers,
              matchResult: newEvents.matchResult,
            },
          });
        }
        markSaved();
      } catch (err: any) {
        console.warn('Could not sync alert preset to Firestore:', err);
        latestPrefsRef.current = {
          ...latestPrefsRef.current,
          preset: prevPrefs.preset,
          events: prevEvents,
        };
        setUser((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            preset: prevPrefs.preset,
            events: prevEvents,
          },
        }));
        setGlobalSaveStatus('idle');
        setGlobalSaveError(err?.message || 'Could not save alert preset. Changes were reverted.');
      }
    } else {
      saveGuestGlobalAlerts(nextPrefs);
      markSaved();
    }
  };

  const toggleEvent = async (key: keyof AlertPreferences['events']) => {
    if (alertsLoading) return;
    const prevPrefs = latestPrefsRef.current;
    const prevEvents = prevPrefs.events || DEFAULT_USER.preferences.events;
    const prevValue = Boolean(prevEvents[key]);
    const nextValue = !prevValue;
    const prevPreset = prevPrefs.preset;

    const updatedEvents = {
      ...prevEvents,
      [key]: nextValue,
    };

    latestPrefsRef.current = {
      ...prevPrefs,
      preset: 'custom',
      events: updatedEvents,
    };

    setUser((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        preset: 'custom',
        events: {
          ...(prev.preferences?.events || DEFAULT_USER.preferences.events),
          [key]: nextValue,
        },
      },
    }));

    const firestoreKey = EVENT_TO_FIRESTORE_KEY[key];
    if (auth.currentUser?.uid && firestoreKey) {
      setGlobalSaveError(null);
      setGlobalSaveStatus('saving');
      try {
        await updateUserPreferences(auth.currentUser.uid, {
          defaultAlertPreset: 'custom',
          notificationPreferences: {
            [firestoreKey]: nextValue,
          },
        });
        markSaved();
      } catch (err: any) {
        console.warn('Could not sync alert event to Firestore:', err);
        latestPrefsRef.current = {
          ...latestPrefsRef.current,
          preset: prevPreset,
          events: {
            ...(latestPrefsRef.current.events || DEFAULT_USER.preferences.events),
            [key]: prevValue,
          },
        };
        setUser((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            preset: prevPreset,
            events: {
              ...(prev.preferences?.events || DEFAULT_USER.preferences.events),
              [key]: prevValue,
            },
          },
        }));
        setGlobalSaveStatus('idle');
        setGlobalSaveError(err?.message || 'Could not save alert preference. Changes were reverted.');
      }
    } else if (!auth.currentUser?.uid) {
      saveGuestGlobalAlerts(latestPrefsRef.current);
      markSaved();
    }
  };

  const toggleDeliveryChannel = async (
    field: 'pushEnabled' | 'soundEnabled' | 'vibrationEnabled',
    firestoreKey: 'push' | 'sound' | 'haptics'
  ) => {
    if (alertsLoading) return;
    const prevPrefs = latestPrefsRef.current;
    const prevValue = prevPrefs[field] ?? true;
    const nextValue = !prevValue;

    latestPrefsRef.current = {
      ...prevPrefs,
      [field]: nextValue,
    };

    setUser((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        [field]: nextValue,
      },
    }));

    if (auth.currentUser?.uid) {
      setGlobalSaveError(null);
      setGlobalSaveStatus('saving');
      try {
        await updateUserPreferences(auth.currentUser.uid, {
          notificationPreferences: {
            [firestoreKey]: nextValue,
          },
        });
        markSaved();
      } catch (err: any) {
        console.warn(`Could not sync ${firestoreKey} delivery channel to Firestore:`, err);
        latestPrefsRef.current = {
          ...latestPrefsRef.current,
          [field]: prevValue,
        };
        setUser((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            [field]: prevValue,
          },
        }));
        setGlobalSaveStatus('idle');
        setGlobalSaveError(err?.message || 'Could not save delivery channel preference. Changes were reverted.');
      }
    } else {
      saveGuestGlobalAlerts(latestPrefsRef.current);
      markSaved();
    }
  };

  const toggleBusyMode = async () => {
    if (alertsLoading) return;
    const prevPrefs = latestPrefsRef.current;
    const prevBusy = Boolean(prevPrefs.busyMode);
    const nextBusy = !prevBusy;

    latestPrefsRef.current = {
      ...prevPrefs,
      busyMode: nextBusy,
    };

    setUser((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        busyMode: nextBusy,
      },
    }));

    if (auth.currentUser?.uid) {
      setGlobalSaveError(null);
      setGlobalSaveStatus('saving');
      try {
        await updateUserPreferences(auth.currentUser.uid, {
          busyModeEnabled: nextBusy,
        });
        markSaved();
      } catch (err: any) {
        console.warn('Could not sync busy mode to Firestore:', err);
        latestPrefsRef.current = {
          ...latestPrefsRef.current,
          busyMode: prevBusy,
        };
        setUser((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            busyMode: prevBusy,
          },
        }));
        setGlobalSaveStatus('idle');
        setGlobalSaveError(err?.message || 'Could not save Busy Mode setting. Changes were reverted.');
      }
    } else {
      saveGuestGlobalAlerts(latestPrefsRef.current);
      markSaved();
    }
  };

  const playAlertSound = (soundText: string) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const now = ctx.currentTime;
      if (soundText.toLowerCase().includes('siren') || soundText.toLowerCase().includes('wicket')) {
        // Custom Wicket Siren: dual-tone frequency modulation
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(650, now);
        osc.frequency.linearRampToValueAtTime(950, now + 0.25);
        osc.frequency.linearRampToValueAtTime(650, now + 0.5);
        osc.frequency.linearRampToValueAtTime(950, now + 0.75);
        osc.frequency.linearRampToValueAtTime(650, now + 1.0);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.1);
      } else {
        // Bell / Chime tone
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.2);
      }
    } catch (e) {
      console.warn('Audio playback error:', e);
    }
  };

  const triggerPreview = (eventTitle: string, soundText: string) => {
    setActivePreview(`${eventTitle}: ${soundText}`);
    playAlertSound(soundText);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([200, 100, 200]);
      } catch {
        // Ignore vibration errors
      }
    }
    setTimeout(() => setActivePreview(null), 3000);
  };

  return (
    <div className="space-y-6 pb-24 max-w-4xl mx-auto">
      {/* Alert Sound Test Flash Notification */}
      {activePreview && (
        <div className="fixed top-20 left-4 right-4 sm:left-auto z-50 p-4 rounded-2xl bg-cyan-500 text-slate-950 font-bold text-xs shadow-2xl flex items-center gap-3 border border-cyan-300 animate-bounce max-w-md">
          <Volume2 className="w-5 h-5 shrink-0 animate-pulse" />
          <div>
            <p className="font-extrabold text-sm">ALERT SOUND TEST</p>
            <p className="text-[11px] font-normal">{activePreview}</p>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="space-y-1">
        <div className={`flex items-center gap-2 text-xs font-mono font-bold ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}>
          <Bell className="w-4 h-4" />
          <span>SMART NOTIFICATION ENGINE</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight">Notification & Alert Rules</h1>
        <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600 font-medium'}`}>
          Manage active match subscriptions and global alert rules independently. Completed, abandoned, cancelled, and no-result matches are automatically removed from active alerts.
        </p>
        {globalSaveError && (
          <div
            role="alert"
            className={`mt-2 p-3 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 ${
              isDark
                ? 'bg-red-950/30 border-red-500/40 text-red-300'
                : 'bg-red-50 border-red-300 text-red-800'
            }`}
          >
            <span>{globalSaveError}</span>
            <button
              type="button"
              onClick={() => setGlobalSaveError(null)}
              className="text-[11px] font-bold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {alertsLoading && (
        <div
          role="status"
          aria-live="polite"
          className={`p-6 rounded-3xl border space-y-4 ${
            isDark ? 'bg-[#091b2e] border-slate-800' : 'bg-white border-slate-200 shadow-xs'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-4 h-4 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin shrink-0" />
            <div>
              <p className="text-sm font-bold">Loading your saved alert preferences...</p>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Global presets, delivery channels, and event rules will appear once your profile finishes loading.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-pulse">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`h-16 rounded-2xl border ${
                  isDark ? 'bg-slate-800/50 border-slate-700/40' : 'bg-slate-100 border-slate-200'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {!alertsLoading && (
      <>

      {/* Active Match Alert Subscriptions (UPCOMING & LIVE only — COMPLETED excluded) */}
      <div
        className={`p-5 rounded-3xl border space-y-4 ${
          isDark ? 'bg-[#091b2e] border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className={`w-4 h-4 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`} />
            <h2 className="font-bold text-sm">Active Match Alerts</h2>
          </div>
          <span
            className={`text-[11px] font-mono ${
              isDark ? 'text-slate-400' : 'text-slate-600'
            }`}
          >
            {activeSubscriptions.live.length} Live · {activeSubscriptions.upcoming.length} Upcoming
          </span>
        </div>

        {activeSubscriptions.live.length === 0 && activeSubscriptions.upcoming.length === 0 ? (
          <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            No active match subscriptions right now. Open any upcoming or live match in Matches and choose the <strong>Match Alerts</strong> tab to customize alerts for that match.
          </p>
        ) : (
          <div className="space-y-4">
            {activeSubscriptions.live.length > 0 && (
              <div className="space-y-2">
                <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-red-400">
                  Live Matches
                </p>
                {activeSubscriptions.live.map((m) => {
                  const id = getStableMatchId(m);
                  const pref = user.matchAlerts?.[id];
                  const tags = getEnabledLiveLabels(pref);
                  return (
                    <div
                      key={id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                        isDark ? 'bg-slate-800/40 border-slate-700/60' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenMatchAlerts?.(m)}
                        className="text-left min-w-0 flex-1"
                      >
                        <p className="font-bold text-xs truncate">
                          {m.teamA.name} vs {m.teamB.name}
                        </p>
                        <p className={`text-[10px] truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          {tags.join(' · ') || 'Live alerts active'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMatchAlerts?.(m)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 ${
                          isDark ? 'bg-slate-900 text-cyan-300 border border-slate-700' : 'bg-white text-cyan-800 border border-slate-300'
                        }`}
                      >
                        <span>Manage</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {activeSubscriptions.upcoming.length > 0 && (
              <div className="space-y-2">
                <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-blue-400 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>Upcoming Match-Start Reminders</span>
                </p>
                {activeSubscriptions.upcoming.map((m) => {
                  const id = getStableMatchId(m);
                  return (
                    <div
                      key={id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                        isDark ? 'bg-slate-800/40 border-slate-700/60' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenMatchAlerts?.(m)}
                        className="text-left min-w-0 flex-1"
                      >
                        <p className="font-bold text-xs truncate">
                          {m.teamA.name} vs {m.teamB.name}
                        </p>
                        <p className={`text-[10px] truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          Match-start reminder enabled · Live alerts activate at start
                        </p>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onUpdateMatchAlert && (
                          <button
                            type="button"
                            onClick={() => onUpdateMatchAlert(m, { matchStart: false })}
                            className={`px-2 py-1.5 rounded-lg text-[10px] font-bold border ${
                              isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            Disable
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenMatchAlerts?.(m)}
                          className={`px-2 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-0.5 ${
                            isDark ? 'bg-slate-900 text-cyan-300 border border-slate-700' : 'bg-white text-cyan-800 border border-slate-300'
                          }`}
                        >
                          <span>View</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Alert Presets Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label className={`block text-xs font-mono font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-700 font-extrabold'}`}>
            1. Select Alert Preset:
          </label>
          {globalSaveStatus === 'saving' && (
            <span className={`text-[11px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Saving...
            </span>
          )}
          {globalSaveStatus === 'saved' && (
            <span className={`text-[11px] font-mono flex items-center gap-1 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { id: 'essential', title: 'Essential', desc: 'Wickets, Results & Rain' },
            { id: 'balanced', title: 'Balanced', desc: 'Milestones & Key Overs' },
            { id: 'everything', title: 'Everything', desc: 'Boundaries & Every Ball' },
            { id: 'custom', title: 'Custom', desc: 'Tailored event rules' },
          ].map((p) => (
            <button
              key={p.id}
              onClick={() => updatePreset(p.id as any)}
              className={`p-3.5 rounded-2xl border text-left transition-all relative ${
                prefs.preset === p.id
                  ? isDark
                    ? 'bg-cyan-500/15 border-cyan-400 text-cyan-300 shadow-md shadow-cyan-500/10'
                    : 'bg-cyan-100 border-cyan-400 text-cyan-950 font-extrabold shadow-xs'
                  : isDark
                  ? 'bg-[#091b2e] border-slate-800 text-slate-300 hover:border-slate-700'
                  : 'bg-white border-slate-300 text-slate-900 hover:border-slate-400 shadow-2xs font-bold'
              }`}
            >
              {prefs.preset === p.id && (
                <Check className={`w-4 h-4 absolute top-3 right-3 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`} />
              )}
              <h4 className="font-bold text-xs">{p.title}</h4>
              <p className={`text-[10px] mt-0.5 leading-snug ${isDark ? 'text-slate-400' : 'text-slate-600 font-medium'}`}>{p.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Busy Mode Toggle Card */}
      <div
        className={`p-5 rounded-3xl border ${
          isDark
            ? 'bg-gradient-to-r from-amber-950/20 via-slate-900 to-amber-950/20 border-amber-500/30'
            : 'bg-amber-50/90 border-amber-300 shadow-xs'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-600 border border-amber-500/30">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Busy Mode (Hourly Silent Digest)</h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-700 font-medium'}`}>
                Consolidates live alerts into a clean summary every 30-60 mins during meetings.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleBusyMode}
            className={`w-12 h-6 rounded-full transition-colors relative shrink-0 p-0 focus:outline-none ${
              prefs.busyMode ? 'bg-amber-500' : 'bg-slate-400'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full bg-white absolute top-0.5 left-0.5 transition-transform shadow-xs pointer-events-none ${
                prefs.busyMode ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Global Notification Output Channels */}
      <div
        className={`p-5 rounded-3xl border space-y-3 ${
          isDark ? 'bg-[#091b2e] border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <h3 className={`text-xs font-mono font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-700 font-extrabold'}`}>
          2. Delivery Channels & Preferences
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div
            onClick={() => toggleDeliveryChannel('pushEnabled', 'push')}
            className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${isDark ? 'bg-slate-800/40 border-slate-700/50 hover:border-cyan-500/40' : 'bg-slate-50 border-slate-200 hover:border-cyan-500/50'}`}
          >
            <div className="flex items-center gap-2">
              <Smartphone className={`w-4 h-4 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`} />
              <span className="font-bold text-xs">Push Notifications</span>
            </div>
            <input
              type="checkbox"
              checked={prefs.pushEnabled ?? true}
              onClick={(e) => e.stopPropagation()}
              onChange={() => toggleDeliveryChannel('pushEnabled', 'push')}
              aria-label="Push Notifications"
              className="w-4 h-4 rounded text-cyan-600 focus:ring-cyan-400 bg-slate-100 border-slate-300 cursor-pointer"
            />
          </div>

          <div
            onClick={() => toggleDeliveryChannel('soundEnabled', 'sound')}
            className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${isDark ? 'bg-slate-800/40 border-slate-700/50 hover:border-cyan-500/40' : 'bg-slate-50 border-slate-200 hover:border-cyan-500/50'}`}
          >
            <div className="flex items-center gap-2">
              <Volume2 className={`w-4 h-4 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`} />
              <span className="font-bold text-xs">Audio Sirens / Chimes</span>
            </div>
            <input
              type="checkbox"
              checked={prefs.soundEnabled ?? true}
              onClick={(e) => e.stopPropagation()}
              onChange={() => toggleDeliveryChannel('soundEnabled', 'sound')}
              aria-label="Audio Sirens / Chimes"
              className="w-4 h-4 rounded text-cyan-600 focus:ring-cyan-400 bg-slate-100 border-slate-300 cursor-pointer"
            />
          </div>

          <div
            onClick={() => toggleDeliveryChannel('vibrationEnabled', 'haptics')}
            className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${isDark ? 'bg-slate-800/40 border-slate-700/50 hover:border-cyan-500/40' : 'bg-slate-50 border-slate-200 hover:border-cyan-500/50'}`}
          >
            <div className="flex items-center gap-2">
              <Vibrate className={`w-4 h-4 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`} />
              <span className="font-bold text-xs">Device Haptics</span>
            </div>
            <input
              type="checkbox"
              checked={prefs.vibrationEnabled ?? true}
              onClick={(e) => e.stopPropagation()}
              onChange={() => toggleDeliveryChannel('vibrationEnabled', 'haptics')}
              aria-label="Device Haptics"
              className="w-4 h-4 rounded text-cyan-600 focus:ring-cyan-400 bg-slate-100 border-slate-300 cursor-pointer"
            />
          </div>
        </div>
        <DeviceNotificationsCard
          pushEnabled={prefs.pushEnabled ?? true}
          isDark={isDark}
        />
      </div>

      {/* Category 1: Batting & Wickets */}
      <div
        className={`p-5 rounded-3xl border space-y-4 ${
          isDark ? 'bg-[#091b2e] border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800/60' : 'border-slate-200'}`}>
          <div className="flex items-center gap-2">
            <Zap className={`w-4 h-4 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`} />
            <h3 className="font-bold text-sm">3. Batting & Wicket Triggers</h3>
          </div>
          <button
            onClick={() => triggerPreview('Wicket Alert', '🔊 Custom Wicket Siren + Vibration')}
            className={`text-xs font-bold hover:underline flex items-center gap-1 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}
          >
            <Play className="w-3 h-3" /> Test Sound
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { key: 'wicket', title: 'Wicket Fallen', desc: 'Instant siren on any dismissal' },
            { key: 'halfCentury', title: '50 Runs Milestone', desc: 'Alert when batter reaches 50' },
            { key: 'century', title: '100 Runs Century', desc: 'Special celebration chime on 100' },
            { key: 'boundaries', title: 'Boundaries (4s & 6s)', desc: 'Notify on every 4 or 6' },
          ].map((item) => (
            <div
              key={item.key}
              onClick={() => toggleEvent(item.key as any)}
              className={`p-3 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                isDark
                  ? 'bg-slate-800/40 border-slate-700/50 hover:border-cyan-500/40'
                  : 'bg-slate-50 border-slate-200 hover:border-cyan-500/50 shadow-2xs'
              }`}
            >
              <div>
                <span className="font-bold text-xs block">{item.title}</span>
                <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-600 font-medium'}`}>{item.desc}</span>
              </div>
              <input
                type="checkbox"
                checked={item.key === 'boundaries' ? Boolean(events.boundaries) : (events[item.key as keyof typeof events] ?? true)}
                onClick={(e) => e.stopPropagation()}
                onChange={() => toggleEvent(item.key as any)}
                aria-label={item.title}
                className="w-4 h-4 rounded text-cyan-600 focus:ring-cyan-400 bg-slate-100 border-slate-300 cursor-pointer"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Category 2: Weather & Interruptions */}
      <div
        className={`p-5 rounded-3xl border space-y-4 ${
          isDark ? 'bg-[#091b2e] border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800/60' : 'border-slate-200'}`}>
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-500" />
            <h3 className="font-bold text-sm">4. Weather & Match Interruptions</h3>
          </div>
          <button
            onClick={() => triggerPreview('Play Resumed', '🔔 Play Resumed Bell + Scoreboard Flash')}
            className={`text-xs font-bold hover:underline flex items-center gap-1 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}
          >
            <Play className="w-3 h-3" /> Test Sound
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { key: 'rainDelay', title: 'Rain Delay Stopped Play', desc: 'Alert when covers come out' },
            { key: 'playResumed', title: 'Play Resumed Alert', desc: 'Notify when players walk back on field' },
            { key: 'criticalOvers', title: 'Final 5 Critical Overs', desc: 'Alert at start of tight chases' },
            { key: 'matchResult', title: 'Match Result Summary', desc: 'Instant post-match scorecard alert' },
          ].map((item) => (
            <div
              key={item.key}
              onClick={() => toggleEvent(item.key as any)}
              className={`p-3 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                isDark
                  ? 'bg-slate-800/40 border-slate-700/50 hover:border-cyan-500/40'
                  : 'bg-slate-50 border-slate-200 hover:border-cyan-500/50 shadow-2xs'
              }`}
            >
              <div>
                <span className="font-bold text-xs block">{item.title}</span>
                <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-600 font-medium'}`}>{item.desc}</span>
              </div>
              <input
                type="checkbox"
                checked={events[item.key as keyof typeof events] ?? true}
                onClick={(e) => e.stopPropagation()}
                onChange={() => toggleEvent(item.key as any)}
                aria-label={item.title}
                className="w-4 h-4 rounded text-cyan-600 focus:ring-cyan-400 bg-slate-100 border-slate-300 cursor-pointer"
              />
            </div>
          ))}
        </div>
      </div>
      </>
      )}
    </div>
  );
};
