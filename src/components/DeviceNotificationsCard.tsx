import React, { useState, useEffect, useCallback } from 'react';
import {
  BellRing,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Trash2,
  RefreshCw,
  Send,
  Lock,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  BrowserNotificationPermission,
  RegisteredDeviceMetadata,
  getBrowserNotificationPermission,
  hasVapidKeyConfigured,
  isPushRuntimeSupported,
  listRegisteredDevices,
  removeRegisteredDevice,
  requestAndRegisterDeviceNotifications,
  sendDevTestPushNotification,
} from '../services/pushNotificationService';

interface DeviceNotificationsCardProps {
  pushEnabled: boolean;
  isDark: boolean;
}

export const DeviceNotificationsCard: React.FC<DeviceNotificationsCardProps> = ({
  pushEnabled,
  isDark,
}) => {
  const [supported, setSupported] = useState<boolean>(true);
  const [permission, setPermission] = useState<BrowserNotificationPermission>(() =>
    getBrowserNotificationPermission()
  );
  const [devices, setDevices] = useState<RegisteredDeviceMetadata[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [testLoading, setTestLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'warning' | 'error' | 'info';
    text: string;
  } | null>(null);

  const currentUid = auth.currentUser?.uid || null;
  const isAuthenticated = Boolean(currentUid);
  const vapidConfigured = hasVapidKeyConfigured();
  const isDevBuild = Boolean(
    (import.meta as unknown as { env?: Record<string, unknown> }).env?.DEV
  );

  const loadDevices = useCallback(async () => {
    if (!auth.currentUser) {
      setDevices([]);
      return;
    }
    setLoadingDevices(true);
    try {
      const list = await listRegisteredDevices();
      setDevices(list);
    } catch {
      // Keep UI quiet on transient fetch failure
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      const runtimeOk = await isPushRuntimeSupported();
      if (!active) return;
      setSupported(runtimeOk);
      setPermission(getBrowserNotificationPermission());
      if (auth.currentUser) {
        await loadDevices();
      } else {
        setDevices([]);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [currentUid, loadDevices]);

  const handleEnableNotifications = async () => {
    setActionLoading(true);
    setFeedback(null);
    try {
      const result = await requestAndRegisterDeviceNotifications(pushEnabled);
      setPermission(result.permission);

      if (result.status === 'registered') {
        setFeedback({ tone: 'success', text: result.message });
        await loadDevices();
      } else if (result.status === 'denied') {
        setFeedback({ tone: 'warning', text: result.message });
      } else if (result.status === 'vapid-missing' || result.status === 'push-disabled') {
        setFeedback({ tone: 'info', text: result.message });
      } else if (result.status === 'unauthenticated' || result.status === 'default') {
        setFeedback({ tone: 'info', text: result.message });
      } else {
        setFeedback({ tone: 'error', text: result.message });
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveDevice = async (deviceId: number) => {
    setFeedback(null);
    try {
      const ok = await removeRegisteredDevice(deviceId);
      if (ok) {
        setDevices((prev) => prev.filter((d) => d.id !== deviceId));
        setFeedback({ tone: 'info', text: 'Device removed from push notifications.' });
      } else {
        setFeedback({ tone: 'error', text: 'Could not remove that device.' });
      }
    } catch {
      setFeedback({ tone: 'error', text: 'Could not remove that device.' });
    }
  };

  const handleSendDevTest = async () => {
    setTestLoading(true);
    setFeedback(null);
    try {
      const result = await sendDevTestPushNotification(pushEnabled);
      setFeedback({
        tone: result.ok ? 'success' : 'warning',
        text: result.message,
      });
      if ((result.cleanedInvalidCount ?? 0) > 0) {
        await loadDevices();
      }
    } finally {
      setTestLoading(false);
    }
  };

  const statusBadge = !supported
    ? {
        label: 'NOT SUPPORTED',
        cls: isDark
          ? 'bg-slate-800 text-slate-400 border-slate-700'
          : 'bg-slate-100 text-slate-600 border-slate-300',
      }
    : !isAuthenticated
    ? {
        label: 'SIGN IN REQUIRED',
        cls: isDark
          ? 'bg-slate-800 text-slate-300 border-slate-700'
          : 'bg-slate-100 text-slate-700 border-slate-300',
      }
    : permission === 'denied'
    ? {
        label: 'BLOCKED',
        cls: isDark
          ? 'bg-red-500/15 text-red-300 border-red-500/30'
          : 'bg-red-50 text-red-700 border-red-200',
      }
    : permission === 'granted' && devices.length > 0 && pushEnabled
    ? {
        label: `${devices.length} ${devices.length === 1 ? 'DEVICE' : 'DEVICES'} READY`,
        cls: isDark
          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
          : 'bg-emerald-50 text-emerald-800 border-emerald-200',
      }
    : permission === 'granted' && !pushEnabled
    ? {
        label: 'PAUSED BY PREFERENCE',
        cls: isDark
          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          : 'bg-amber-50 text-amber-800 border-amber-200',
      }
    : permission === 'granted'
    ? {
        label: vapidConfigured ? 'PERMISSION GRANTED' : 'VAPID KEY REQUIRED',
        cls: isDark
          ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
          : 'bg-cyan-50 text-cyan-800 border-cyan-200',
      }
    : {
        label: 'NOT ENABLED',
        cls: isDark
          ? 'bg-slate-800 text-slate-300 border-slate-700'
          : 'bg-slate-100 text-slate-700 border-slate-300',
      };

  const canClickEnable =
    supported && isAuthenticated && permission !== 'denied' && pushEnabled && !actionLoading;

  return (
    <div
      className={`mt-3 p-4 rounded-2xl border space-y-3 ${
        isDark ? 'bg-slate-900/50 border-slate-700/60' : 'bg-slate-50/90 border-slate-200'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <BellRing className={`w-4 h-4 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`} />
            <h4 className="font-bold text-xs">Device Push Registration</h4>
            <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>
          </div>
          <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            {!supported &&
              'Web Push is unavailable in this browser or context. Use Chrome/Edge on desktop or Android over HTTPS.'}
            {supported &&
              !isAuthenticated &&
              'Guest browsing keeps preferences locally. Sign in to register devices for push notifications.'}
            {supported &&
              isAuthenticated &&
              permission === 'denied' &&
              'Browser notifications are blocked for this site. Re-enable them in your browser site settings if you want device alerts.'}
            {supported &&
              isAuthenticated &&
              permission === 'default' &&
              'Click below to allow browser notifications and register this device with Firebase Cloud Messaging.'}
            {supported &&
              isAuthenticated &&
              permission === 'granted' &&
              !pushEnabled &&
              'Browser permission is granted, but your Push Notifications preference above is turned off.'}
            {supported &&
              isAuthenticated &&
              permission === 'granted' &&
              pushEnabled &&
              !vapidConfigured &&
              'Permission is granted. Add VITE_FIREBASE_VAPID_KEY from Firebase Console to finish registering this device.'}
            {supported &&
              isAuthenticated &&
              permission === 'granted' &&
              pushEnabled &&
              vapidConfigured &&
              'Register or refresh this device to receive real notifications when alert delivery is enabled.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAuthenticated && supported && permission !== 'denied' && (
            <button
              type="button"
              onClick={handleEnableNotifications}
              disabled={!canClickEnable}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                permission === 'granted' && devices.length > 0
                  ? isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700'
                    : 'bg-white hover:bg-slate-100 text-cyan-800 border border-slate-300'
                  : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-xs'
              }`}
            >
              {actionLoading ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : permission === 'granted' ? (
                <RefreshCw className="w-3.5 h-3.5" />
              ) : (
                <BellRing className="w-3.5 h-3.5" />
              )}
              <span>
                {permission === 'granted' && devices.length > 0
                  ? 'Refresh Device'
                  : 'Enable Device Notifications'}
              </span>
            </button>
          )}

          {isAuthenticated && !supported && (
            <span
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 border ${
                isDark ? 'bg-slate-800/70 text-slate-400 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Unsupported</span>
            </span>
          )}

          {!isAuthenticated && (
            <span
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 border ${
                isDark ? 'bg-slate-800/70 text-slate-400 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Account Only</span>
            </span>
          )}

          {isDevBuild && isAuthenticated && devices.length > 0 && pushEnabled && (
            <button
              type="button"
              onClick={handleSendDevTest}
              disabled={testLoading}
              className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              {testLoading ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Send Dev Test</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-2.5 rounded-xl border text-[11px] font-medium flex items-start gap-2 ${
            feedback.tone === 'success'
              ? isDark
                ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : feedback.tone === 'error'
              ? isDark
                ? 'bg-red-950/30 border-red-500/30 text-red-300'
                : 'bg-red-50 border-red-200 text-red-800'
              : feedback.tone === 'warning'
              ? isDark
                ? 'bg-amber-950/30 border-amber-500/30 text-amber-300'
                : 'bg-amber-50 border-amber-200 text-amber-900'
              : isDark
              ? 'bg-cyan-950/30 border-cyan-500/30 text-cyan-200'
              : 'bg-cyan-50 border-cyan-200 text-cyan-900'
          }`}
        >
          {feedback.tone === 'success' ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {isAuthenticated && (devices.length > 0 || loadingDevices) && (
        <div className={`pt-2 border-t space-y-2 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-mono font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Registered Devices ({devices.length})
            </span>
          </div>
          {loadingDevices && devices.length === 0 ? (
            <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Checking registered devices...
            </p>
          ) : (
            <div className="space-y-1.5">
              {devices.map((device) => (
                <div
                  key={device.id}
                  className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                    isDark ? 'bg-slate-800/50 border-slate-700/60' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Smartphone className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">
                        {device.deviceLabel || device.platform}
                      </p>
                      <p className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        Updated {new Date(device.lastSeenAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveDevice(device.id)}
                    aria-label={`Remove ${device.deviceLabel || 'device'}`}
                    title="Remove this device"
                    className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                      isDark
                        ? 'text-slate-400 hover:text-red-400 hover:bg-red-950/30'
                        : 'text-slate-500 hover:text-red-600 hover:bg-red-50'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
