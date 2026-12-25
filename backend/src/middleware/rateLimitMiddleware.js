const db = require('../config/db');

const LOGIN_WINDOW_MS = 10 * 60 * 1000; // 10 menit
const LOGIN_MAX_ATTEMPTS_PER_ACCOUNT = 5;
const LOGIN_MAX_ATTEMPTS_PER_IP = 15;

const FORGOT_WINDOW_MS = 15 * 60 * 1000; // 15 menit
const FORGOT_MAX_ATTEMPTS = 3;

const RESET_WINDOW_MS = 15 * 60 * 1000; // 15 menit
const RESET_MAX_ATTEMPTS_PER_IP = 10;

function extractClientIp(req) {
    const cfIp = req.headers['cf-connecting-ip'];
    if (typeof cfIp === 'string' && cfIp.trim()) {
        return cfIp.trim().slice(0, 64);
    }
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
        return forwarded.split(',')[0].trim().slice(0, 64);
    }
    return String(req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

function normalizeRateIdentifier(raw = '') {
    return String(raw || '').trim().toLowerCase().slice(0, 120);
}

async function getActiveBlock(scope, rateKey) {
    const [rows] = await db.query(
        `SELECT attempts,
                TIMESTAMPDIFF(SECOND, NOW(), blocked_until) AS remaining_seconds,
                blocked_until
         FROM auth_rate_limits
         WHERE scope = ? AND rate_key = ?
         LIMIT 1`,
        [scope, rateKey]
    );
    if (!rows.length) return null;

    const row = rows[0];
    const remSec = Number(row.remaining_seconds || 0);
    if (row.blocked_until && remSec > 0) {
        return {
            blocked: true,
            retryAfterSeconds: remSec,
            blockedUntil: new Date(Date.now() + remSec * 1000).toISOString(),
        };
    }
    return null;
}

async function incrementBucket(scope, rateKey, maxAttempts, windowMs) {
    const windowSeconds = Math.max(1, Math.round(windowMs / 1000));
    const [rows] = await db.query(
        `SELECT id, attempts,
                TIMESTAMPDIFF(SECOND, window_started_at, NOW()) AS window_elapsed_sec,
                TIMESTAMPDIFF(SECOND, NOW(), blocked_until) AS block_remaining_sec,
                blocked_until
         FROM auth_rate_limits
         WHERE scope = ? AND rate_key = ?
         LIMIT 1`,
        [scope, rateKey]
    );

    if (!rows.length) {
        const isBlockedNow = maxAttempts <= 1;
        await db.query(
            `INSERT INTO auth_rate_limits (scope, rate_key, attempts, window_started_at, blocked_until)
             VALUES (?, ?, 1, NOW(), ${isBlockedNow ? 'DATE_ADD(NOW(), INTERVAL ? SECOND)' : 'NULL'})`,
            isBlockedNow ? [scope, rateKey, windowSeconds] : [scope, rateKey]
        );
        return {
            attempts: 1,
            blocked: isBlockedNow,
            retryAfterSeconds: isBlockedNow ? windowSeconds : 0,
            blockedUntil: isBlockedNow
                ? new Date(Date.now() + windowSeconds * 1000).toISOString()
                : null,
        };
    }

    const row = rows[0];
    const blockRem = Number(row.block_remaining_sec || 0);
    const windowElapsed = Number(row.window_elapsed_sec || 0);

    if (row.blocked_until && blockRem > 0) {
        return {
            attempts: Number(row.attempts || maxAttempts),
            blocked: true,
            retryAfterSeconds: blockRem,
            blockedUntil: new Date(Date.now() + blockRem * 1000).toISOString(),
        };
    }

    // Jika jendela waktu sudah lewat atau blokir sudah berakhir -> mulai jendela baru
    if (windowElapsed >= windowSeconds || (row.blocked_until && blockRem <= 0)) {
        const isBlockedNow = maxAttempts <= 1;
        await db.query(
            `UPDATE auth_rate_limits
             SET attempts = 1,
                 window_started_at = NOW(),
                 blocked_until = ${isBlockedNow ? 'DATE_ADD(NOW(), INTERVAL ? SECOND)' : 'NULL'}
             WHERE id = ?`,
            isBlockedNow ? [windowSeconds, row.id] : [row.id]
        );
        return {
            attempts: 1,
            blocked: isBlockedNow,
            retryAfterSeconds: isBlockedNow ? windowSeconds : 0,
            blockedUntil: isBlockedNow
                ? new Date(Date.now() + windowSeconds * 1000).toISOString()
                : null,
        };
    }

    const nextAttempts = Number(row.attempts || 0) + 1;
    const isNowBlocked = nextAttempts >= maxAttempts;

    await db.query(
        `UPDATE auth_rate_limits
         SET attempts = ?,
             blocked_until = ${isNowBlocked ? 'DATE_ADD(NOW(), INTERVAL ? SECOND)' : 'NULL'}
         WHERE id = ?`,
        isNowBlocked ? [nextAttempts, windowSeconds, row.id] : [nextAttempts, row.id]
    );

    return {
        attempts: nextAttempts,
        blocked: isNowBlocked,
        retryAfterSeconds: isNowBlocked ? windowSeconds : 0,
        blockedUntil: isNowBlocked
            ? new Date(Date.now() + windowSeconds * 1000).toISOString()
            : null,
    };
}

async function clearBucket(scope, rateKey) {
    await db.query(
        `DELETE FROM auth_rate_limits WHERE scope = ? AND rate_key = ?`,
        [scope, rateKey]
    );
}

function formatWaitLabel(seconds) {
    const mins = Math.ceil(seconds / 60);
    if (mins <= 1) return `${seconds} detik`;
    return `${mins} menit`;
}

async function loginRateLimitMiddleware(req, res, next) {
    const ip = extractClientIp(req);
    const rawIdentifier =
        req.body?.identifier ?? req.body?.email ?? req.body?.nama ?? '';
    const normIdent = normalizeRateIdentifier(rawIdentifier);
    const identKey = normIdent ? `${normIdent}|${ip}` : null;

    try {
        // 1. Cek blokir berdasarkan kombinasi identitas + IP
        if (identKey) {
            const identBlock = await getActiveBlock('login_ident', identKey);
            if (identBlock?.blocked) {
                res.setHeader('Retry-After', String(identBlock.retryAfterSeconds));
                return res.status(429).json({
                    message: `Terlalu banyak percobaan login gagal. Silakan coba lagi dalam ${formatWaitLabel(identBlock.retryAfterSeconds)}.`,
                    code: 'TOO_MANY_LOGIN_ATTEMPTS',
                    retryAfterSeconds: identBlock.retryAfterSeconds,
                    blockedUntil: identBlock.blockedUntil,
                });
            }
        }

        // 2. Cek blokir IP (mencegah bypass dengan mengganti-ganti email/username)
        const ipBlock = await getActiveBlock('login_ip', ip);
        if (ipBlock?.blocked) {
            res.setHeader('Retry-After', String(ipBlock.retryAfterSeconds));
            return res.status(429).json({
                message: `Terlalu banyak percobaan login dari jaringan Anda. Silakan coba lagi dalam ${formatWaitLabel(ipBlock.retryAfterSeconds)}.`,
                code: 'TOO_MANY_LOGIN_ATTEMPTS',
                retryAfterSeconds: ipBlock.retryAfterSeconds,
                blockedUntil: ipBlock.blockedUntil,
            });
        }

        // Pasang helper pada req agar authController hanya mencatat kegagalan nyata dan mereset saat sukses
        req.recordLoginFailure = async () => {
            try {
                const ipRes = await incrementBucket(
                    'login_ip',
                    ip,
                    LOGIN_MAX_ATTEMPTS_PER_IP,
                    LOGIN_WINDOW_MS
                );
                let identRes = null;
                if (identKey) {
                    identRes = await incrementBucket(
                        'login_ident',
                        identKey,
                        LOGIN_MAX_ATTEMPTS_PER_ACCOUNT,
                        LOGIN_WINDOW_MS
                    );
                }
                const active = identRes?.blocked ? identRes : ipRes?.blocked ? ipRes : null;
                return {
                    blocked: Boolean(active),
                    retryAfterSeconds: active?.retryAfterSeconds || 0,
                    blockedUntil: active?.blockedUntil || null,
                    remainingAttempts: identRes
                        ? Math.max(0, LOGIN_MAX_ATTEMPTS_PER_ACCOUNT - identRes.attempts)
                        : null,
                };
            } catch (err) {
                console.warn('[LOGIN RATE LIMIT RECORD WARN]:', err.message);
                return { blocked: false, retryAfterSeconds: 0, blockedUntil: null, remainingAttempts: null };
            }
        };

        req.clearLoginFailures = async (extraIdentifiers = []) => {
            try {
                if (identKey) {
                    await clearBucket('login_ident', identKey);
                }
                for (const alt of extraIdentifiers) {
                    const normAlt = normalizeRateIdentifier(alt);
                    if (normAlt) {
                        await clearBucket('login_ident', `${normAlt}|${ip}`);
                    }
                }
            } catch (err) {
                console.warn('[LOGIN RATE LIMIT CLEAR WARN]:', err.message);
            }
        };

        return next();
    } catch (err) {
        console.warn('[LOGIN RATE LIMIT WARN]:', err.message);
        req.recordLoginFailure = async () => ({ blocked: false, retryAfterSeconds: 0, blockedUntil: null, remainingAttempts: null });
        req.clearLoginFailures = async () => {};
        return next();
    }
}

async function forgotPasswordRateLimitMiddleware(req, res, next) {
    const ip = extractClientIp(req);
    const normEmail = normalizeRateIdentifier(req.body?.email || '');

    try {
        const ipBlock = await getActiveBlock('forgot_ip', ip);
        if (ipBlock?.blocked) {
            res.setHeader('Retry-After', String(ipBlock.retryAfterSeconds));
            return res.status(429).json({
                message: `Terlalu banyak permintaan reset password. Silakan coba lagi dalam ${formatWaitLabel(ipBlock.retryAfterSeconds)}.`,
                code: 'TOO_MANY_RESET_REQUESTS',
                retryAfterSeconds: ipBlock.retryAfterSeconds,
                blockedUntil: ipBlock.blockedUntil,
            });
        }

        if (normEmail) {
            const emailBlock = await getActiveBlock('forgot_email', normEmail);
            if (emailBlock?.blocked) {
                res.setHeader('Retry-After', String(emailBlock.retryAfterSeconds));
                return res.status(429).json({
                    message: `Terlalu banyak permintaan reset password untuk email ini. Silakan coba lagi dalam ${formatWaitLabel(emailBlock.retryAfterSeconds)}.`,
                    code: 'TOO_MANY_RESET_REQUESTS',
                    retryAfterSeconds: emailBlock.retryAfterSeconds,
                    blockedUntil: emailBlock.blockedUntil,
                });
            }
        }

        // Catat permintaan (baik email terdaftar maupun tidak, agar tidak bisa dipakai enumerasi atau spam email)
        await incrementBucket('forgot_ip', ip, FORGOT_MAX_ATTEMPTS, FORGOT_WINDOW_MS);
        if (normEmail) {
            await incrementBucket('forgot_email', normEmail, FORGOT_MAX_ATTEMPTS, FORGOT_WINDOW_MS);
        }
        return next();
    } catch (err) {
        console.warn('[FORGOT RATE LIMIT WARN]:', err.message);
        return next();
    }
}

async function resetPasswordRateLimitMiddleware(req, res, next) {
    const ip = extractClientIp(req);
    try {
        const ipBlock = await getActiveBlock('reset_ip', ip);
        if (ipBlock?.blocked) {
            res.setHeader('Retry-After', String(ipBlock.retryAfterSeconds));
            return res.status(429).json({
                message: `Terlalu banyak percobaan reset password. Silakan coba lagi dalam ${formatWaitLabel(ipBlock.retryAfterSeconds)}.`,
                code: 'TOO_MANY_RESET_ATTEMPTS',
                retryAfterSeconds: ipBlock.retryAfterSeconds,
                blockedUntil: ipBlock.blockedUntil,
            });
        }
        await incrementBucket('reset_ip', ip, RESET_MAX_ATTEMPTS_PER_IP, RESET_WINDOW_MS);
        return next();
    } catch (err) {
        console.warn('[RESET RATE LIMIT WARN]:', err.message);
        return next();
    }
}

async function clearLoginFailuresForUser(identifiers = []) {
    for (const raw of identifiers) {
        const norm = normalizeRateIdentifier(raw);
        if (!norm) continue;
        await db
            .query(`DELETE FROM auth_rate_limits WHERE scope = 'login_ident' AND rate_key LIKE ?`, [
                `${norm}|%`,
            ])
            .catch(() => {});
    }
}

module.exports = {
    loginRateLimitMiddleware,
    forgotPasswordRateLimitMiddleware,
    resetPasswordRateLimitMiddleware,
    clearLoginFailuresForUser,
};
