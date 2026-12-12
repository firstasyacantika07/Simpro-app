import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import apiClient, {
    clearAuthSession,
    getAccessToken,
    getStoredUser,
    logoutRequest,
} from '../api/axiosClient';

const LAST_ACTIVITY_KEY = 'simpro_last_activity_at';
const SESSION_SYNC_KEY = 'simpro_session_sync_event';
const IDLE_MINUTES_KEY = 'simpro_idle_timeout_minutes';

const PUBLIC_PATHS = ['/', '/login', '/register', '/reset-password', '/unauthorized'];
const ACTIVITY_EVENTS = [
    'mousemove',
    'mousedown',
    'keydown',
    'scroll',
    'touchstart',
    'input',
    'click',
];

const ACTIVITY_THROTTLE_MS = 1000;
const HEARTBEAT_INTERVAL_MS = 3 * 60 * 1000; // Kirim heartbeat backend maks setiap 3 menit HANYA jika ada aktivitas nyata
const CHECK_INTERVAL_MS = 5000;

export function resolveIdleTimeoutMinutes() {
    const envVal = Number(import.meta.env.VITE_IDLE_TIMEOUT_MINUTES);
    try {
        const stored = Number(localStorage.getItem(IDLE_MINUTES_KEY));
        if (Number.isFinite(stored) && stored >= 1 && stored <= 1440) {
            return Math.round(stored);
        }
    } catch {
        // abaikan error localStorage
    }
    if (Number.isFinite(envVal) && envVal >= 1 && envVal <= 1440) {
        return Math.round(envVal);
    }
    return 30;
}

export function saveIdleTimeoutMinutes(minutes) {
    const num = Number(minutes);
    if (!Number.isFinite(num) || num < 1 || num > 1440) return;
    try {
        localStorage.setItem(IDLE_MINUTES_KEY, String(Math.round(num)));
    } catch {
        // abaikan
    }
}

export function broadcastSessionLogout(reason = 'manual') {
    try {
        localStorage.setItem(
            SESSION_SYNC_KEY,
            JSON.stringify({ type: 'LOGOUT', reason, at: Date.now() })
        );
    } catch {
        // abaikan
    }
}

/**
 * Pengelola Auto-Logout saat tidak ada aktivitas pengguna:
 * - Default 30 menit (dapat diubah ke 60 menit via VITE_IDLE_TIMEOUT_MINUTES / SESSION_IDLE_TIMEOUT_MINUTES).
 * - Hanya mereset timer pada interaksi pengguna nyata (mouse, klik, keyboard, scroll, input).
 * - Tersinkronisasi antar-tab melalui localStorage storage event.
 * - Tidak aktif pada halaman publik (Landing, Login, Register, Reset Password).
 */
export default function IdleSessionManager() {
    const location = useLocation();
    const navigate = useNavigate();

    const lastActivityRef = useRef(Date.now());
    const lastWriteRef = useRef(0);
    const lastHeartbeatRef = useRef(0);
    const hasPendingActivityForHeartbeatRef = useRef(false);
    const loggingOutRef = useRef(false);

    const isPublicRoute = PUBLIC_PATHS.includes(location.pathname);

    useEffect(() => {
        if (isPublicRoute) return undefined;

        const hasSession = () => Boolean(getAccessToken() || getStoredUser());
        if (!hasSession()) return undefined;

        loggingOutRef.current = false;
        const now = Date.now();
        try {
            const storedTs = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || 0);
            const timeoutMs = resolveIdleTimeoutMinutes() * 60 * 1000;
            if (storedTs > 0 && now - storedTs < timeoutMs) {
                lastActivityRef.current = storedTs;
            } else {
                lastActivityRef.current = now;
                localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
            }
        } catch {
            lastActivityRef.current = now;
        }

        const triggerIdleLogout = async (fromOtherTab = false) => {
            if (loggingOutRef.current) return;
            loggingOutRef.current = true;
            const minutes = resolveIdleTimeoutMinutes();

            if (!fromOtherTab) {
                broadcastSessionLogout('idle_timeout');
                try {
                    await logoutRequest();
                } catch {
                    clearAuthSession();
                }
            } else {
                clearAuthSession();
            }

            navigate(`/login?reason=idle_timeout&minutes=${minutes}`, { replace: true });
        };

        const markUserActivity = () => {
            if (loggingOutRef.current || !hasSession()) return;
            const ts = Date.now();
            if (ts - lastWriteRef.current < ACTIVITY_THROTTLE_MS) return;

            lastWriteRef.current = ts;
            lastActivityRef.current = ts;
            hasPendingActivityForHeartbeatRef.current = true;

            try {
                localStorage.setItem(LAST_ACTIVITY_KEY, String(ts));
            } catch {
                // abaikan
            }
        };

        const handleStorageSync = (event) => {
            if (event.key === LAST_ACTIVITY_KEY && event.newValue) {
                const otherTs = Number(event.newValue);
                if (Number.isFinite(otherTs) && otherTs > lastActivityRef.current) {
                    lastActivityRef.current = otherTs;
                }
                return;
            }
            if (event.key === SESSION_SYNC_KEY && event.newValue) {
                try {
                    const payload = JSON.parse(event.newValue);
                    if (payload?.type === 'LOGOUT') {
                        if (payload.reason === 'idle_timeout') {
                            triggerIdleLogout(true);
                        } else {
                            clearAuthSession();
                            navigate('/login', { replace: true });
                        }
                    }
                } catch {
                    // abaikan JSON malformed
                }
            }
        };

        ACTIVITY_EVENTS.forEach((evt) => {
            window.addEventListener(evt, markUserActivity, { passive: true });
        });
        window.addEventListener('storage', handleStorageSync);

        const intervalId = window.setInterval(async () => {
            if (loggingOutRef.current || !hasSession()) return;
            const timeoutMs = resolveIdleTimeoutMinutes() * 60 * 1000;
            const currentTs = Date.now();

            // Sinkronkan juga dari localStorage jika tab lain baru aktif
            try {
                const storedTs = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || 0);
                if (storedTs > lastActivityRef.current) {
                    lastActivityRef.current = storedTs;
                }
            } catch {
                // abaikan
            }

            if (currentTs - lastActivityRef.current >= timeoutMs) {
                await triggerIdleLogout(false);
                return;
            }

            // Kirim heartbeat ke backend HANYA jika memang ada aktivitas pengguna nyata sejak heartbeat terakhir
            if (
                hasPendingActivityForHeartbeatRef.current &&
                currentTs - lastHeartbeatRef.current >= HEARTBEAT_INTERVAL_MS &&
                getAccessToken()
            ) {
                hasPendingActivityForHeartbeatRef.current = false;
                lastHeartbeatRef.current = currentTs;
                try {
                    const res = await apiClient.post('/api/auth/activity');
                    if (res.data?.idleTimeoutMinutes) {
                        saveIdleTimeoutMinutes(res.data.idleTimeoutMinutes);
                    }
                } catch (err) {
                    if (err?.response?.data?.code === 'SESSION_IDLE_EXPIRED') {
                        await triggerIdleLogout(false);
                    }
                }
            }
        }, CHECK_INTERVAL_MS);

        return () => {
            ACTIVITY_EVENTS.forEach((evt) => {
                window.removeEventListener(evt, markUserActivity);
            });
            window.removeEventListener('storage', handleStorageSync);
            window.clearInterval(intervalId);
        };
    }, [isPublicRoute, navigate]);

    return null;
}
