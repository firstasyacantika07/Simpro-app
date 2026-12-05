import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import ToastContainer from '../components/ToastContainer';
import { ToastContext, formatSafeErrorMessage } from './toastContext';

const DEFAULT_DURATIONS = {
    success: 3800,
    info: 3800,
    warning: 4500,
    error: 5000,
};

const MAX_VISIBLE_TOASTS = 4;
const DEDUPE_WINDOW_MS = 1200;

export default function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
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

    const removeToastImmediate = useCallback(
        (id) => {
            clearTimer(id);
            clearClosingTimer(id);
            closingIdsRef.current.delete(id);
            setToasts((prev) => prev.filter((t) => t.id !== id));
        },
        [clearTimer, clearClosingTimer]
    );

    const dismissToast = useCallback(
        (id) => {
            if (!id || closingIdsRef.current.has(id)) return;
            closingIdsRef.current.add(id);
            clearTimer(id);
            setToasts((prev) =>
                prev.map((t) => (t.id === id ? { ...t, closing: true } : t))
            );
            clearClosingTimer(id);
            const closingTimeout = setTimeout(() => {
                removeToastImmediate(id);
            }, 180);
            closingTimersRef.current.set(id, closingTimeout);
        },
        [clearTimer, clearClosingTimer, removeToastImmediate]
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

    useEffect(() => {
        const timers = timersRef.current;
        const closingTimers = closingTimersRef.current;
        const closingIds = closingIdsRef.current;
        return () => {
            timers.forEach((timerId) => clearTimeout(timerId));
            timers.clear();
            closingTimers.forEach((t) => clearTimeout(t));
            closingTimers.clear();
            closingIds.clear();
        };
    }, []);

    const pushToast = useCallback(
        (type, rawMessage, options = {}) => {
            const message = String(rawMessage || '').trim();
            if (!message) return '';

            const now = Date.now();
            const replaceKey = options.replaceKey ? String(options.replaceKey) : '';
            const dedupeKey = `${type}:${message}`;
            const lastTime = lastShownRef.current.get(dedupeKey) || 0;
            if (now - lastTime < DEDUPE_WINDOW_MS) {
                return '';
            }
            lastShownRef.current.set(dedupeKey, now);

            const id = `toast-${++seqRef.current}-${now}`;
            const duration = options.duration ?? DEFAULT_DURATIONS[type] ?? 4000;

            setToasts((prev) => {
                const filtered = replaceKey
                    ? prev.filter((t) => {
                          if (t.replaceKey === replaceKey) {
                              clearTimer(t.id);
                              clearClosingTimer(t.id);
                              closingIdsRef.current.delete(t.id);
                              return false;
                          }
                          return true;
                      })
                    : prev;

                const next = [
                    ...filtered,
                    {
                        id,
                        type,
                        title: options.title || '',
                        message,
                        replaceKey,
                        closing: false,
                    },
                ];
                if (next.length > MAX_VISIBLE_TOASTS) {
                    const dropped = next[0];
                    clearTimer(dropped.id);
                    clearClosingTimer(dropped.id);
                    closingIdsRef.current.delete(dropped.id);
                    return next.slice(next.length - MAX_VISIBLE_TOASTS);
                }
                return next;
            });

            scheduleAutoDismiss(id, duration);
            return id;
        },
        [clearTimer, clearClosingTimer, scheduleAutoDismiss]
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
        }),
        [showSuccess, showError, showWarning, showInfo, notifyApiError, dismissToast]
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
