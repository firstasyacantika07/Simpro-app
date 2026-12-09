import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import ToastContainer from '../components/ToastContainer';
import { ToastContext, formatSafeErrorMessage } from './toastContext';
import { isCanceledError, isPageUnloading } from '../api/axiosClient';

const DEFAULT_DURATIONS = {
    success: 3800,
    info: 3800,
    warning: 4500,
    error: 5000,
};

const MAX_VISIBLE_TOASTS = 4;
const DEDUPE_WINDOW_MS = 2000;

export default function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const toastsRef = useRef([]);
    const timersRef = useRef(new Map());
    const closingTimersRef = useRef(new Map());
    const closingIdsRef = useRef(new Set());
    const lastShownRef = useRef(new Map());
    const seqRef = useRef(0);

    const clearTimer = useCallback((id) => {
        const timerId = timersRef.current.get(id);
        if (timerId) {
            clearTimeout(timerId);
            timersRef.current.delete(id);
        }
    }, []);

    const clearClosingTimer = useCallback((id) => {
        const closingId = closingTimersRef.current.get(id);
        if (closingId) {
            clearTimeout(closingId);
            closingTimersRef.current.delete(id);
        }
    }, []);

    const commitToasts = useCallback((nextList) => {
        toastsRef.current = nextList;
        setToasts(nextList);
    }, []);

    const removeToastImmediate = useCallback(
        (id) => {
            clearTimer(id);
            clearClosingTimer(id);
            closingIdsRef.current.delete(id);
            commitToasts(toastsRef.current.filter((t) => t.id !== id));
        },
        [clearTimer, clearClosingTimer, commitToasts]
    );

    const dismissToast = useCallback(
        (id) => {
            if (!id || closingIdsRef.current.has(id)) return;
            closingIdsRef.current.add(id);
            clearTimer(id);
            commitToasts(
                toastsRef.current.map((t) => (t.id === id ? { ...t, closing: true } : t))
            );
            clearClosingTimer(id);
            const closingTimeout = setTimeout(() => {
                removeToastImmediate(id);
            }, 180);
            closingTimersRef.current.set(id, closingTimeout);
        },
        [clearTimer, clearClosingTimer, commitToasts, removeToastImmediate]
    );

    const scheduleAutoDismiss = useCallback(
        (id, durationMs) => {
            clearTimer(id);
            if (!durationMs || durationMs <= 0 || closingIdsRef.current.has(id)) return;
            const timerId = setTimeout(() => {
                dismissToast(id);
            }, durationMs);
            timersRef.current.set(id, timerId);
        },
        [clearTimer, dismissToast]
    );

    const clearStaleToasts = useCallback(
        (maxAgeMs = 800) => {
            const now = Date.now();
            const current = toastsRef.current;
            if (current.length === 0) return;

            const kept = [];
            for (const toast of current) {
                const age = now - Number(toast.createdAt || 0);
                if (age >= maxAgeMs) {
                    clearTimer(toast.id);
                    clearClosingTimer(toast.id);
                    closingIdsRef.current.delete(toast.id);
                } else {
                    kept.push(toast);
                }
            }
            if (kept.length !== current.length) {
                commitToasts(kept);
            }
        },
        [clearTimer, clearClosingTimer, commitToasts]
    );

    useEffect(() => {
        const timers = timersRef.current;
        const closingTimers = closingTimersRef.current;
        const closingIds = closingIdsRef.current;
        const lastShown = lastShownRef.current;
        return () => {
            timers.forEach((timerId) => clearTimeout(timerId));
            timers.clear();
            closingTimers.forEach((t) => clearTimeout(t));
            closingTimers.clear();
            closingIds.clear();
            lastShown.clear();
        };
    }, []);

    const pushToast = useCallback(
        (type, rawMessage, options = {}) => {
            const message = String(rawMessage || '').trim();
            if (!message) return '';

            const now = Date.now();
            const replaceKey = options.replaceKey ? String(options.replaceKey) : '';
            const dedupeKey = `${type}:${message}`;
            const duration = options.duration ?? DEFAULT_DURATIONS[type] ?? 4000;

            // Cegah notifikasi identik yang masih aktif tampil atau muncul dalam jendela dedupe
            const activeDuplicate = toastsRef.current.find(
                (t) => !t.closing && t.type === type && t.message === message
            );
            if (activeDuplicate) {
                lastShownRef.current.set(dedupeKey, now);
                scheduleAutoDismiss(activeDuplicate.id, duration);
                return activeDuplicate.id;
            }

            const lastTime = lastShownRef.current.get(dedupeKey) || 0;
            if (now - lastTime < DEDUPE_WINDOW_MS) {
                return '';
            }
            lastShownRef.current.set(dedupeKey, now);

            const id = `toast-${++seqRef.current}-${now}`;

            const current = toastsRef.current;
            const filtered = replaceKey
                ? current.filter((t) => {
                      if (t.replaceKey === replaceKey) {
                          clearTimer(t.id);
                          clearClosingTimer(t.id);
                          closingIdsRef.current.delete(t.id);
                          return false;
                      }
                      return true;
                  })
                : current;

            let next = [
                ...filtered,
                {
                    id,
                    type,
                    title: options.title || '',
                    message,
                    replaceKey,
                    createdAt: now,
                    closing: false,
                },
            ];

            if (next.length > MAX_VISIBLE_TOASTS) {
                const dropped = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
                dropped.forEach((d) => {
                    clearTimer(d.id);
                    clearClosingTimer(d.id);
                    closingIdsRef.current.delete(d.id);
                });
                next = next.slice(next.length - MAX_VISIBLE_TOASTS);
            }

            commitToasts(next);
            scheduleAutoDismiss(id, duration);
            return id;
        },
        [clearTimer, clearClosingTimer, commitToasts, scheduleAutoDismiss]
    );

    const showSuccess = useCallback(
        (message, options) => pushToast('success', message, options),
        [pushToast]
    );
    const showError = useCallback(
        (message, options) => pushToast('error', message, options),
        [pushToast]
    );
    const showWarning = useCallback(
        (message, options) => pushToast('warning', message, options),
        [pushToast]
    );
    const showInfo = useCallback(
        (message, options) => pushToast('info', message, options),
        [pushToast]
    );
    const notifyApiError = useCallback(
        (err, fallback, options) => {
            if (isCanceledError(err) || isPageUnloading()) return '';
            const safeMsg = formatSafeErrorMessage(err, fallback);
            if (!safeMsg) return '';
            return pushToast('error', safeMsg, options);
        },
        [pushToast]
    );

    const value = useMemo(
        () => ({
            showSuccess,
            showError,
            showWarning,
            showInfo,
            notifyApiError,
            dismissToast,
            clearStaleToasts,
        }),
        [
            showSuccess,
            showError,
            showWarning,
            showInfo,
            notifyApiError,
            dismissToast,
            clearStaleToasts,
        ]
    );

    return (
        <ToastContext.Provider value={value}>
            {children}
            <ToastContainer
                toasts={toasts}
                onDismiss={dismissToast}
            />
        </ToastContext.Provider>
    );
}
