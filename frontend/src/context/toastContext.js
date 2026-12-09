import { createContext, useContext } from 'react';
import { isCanceledError, isPageUnloading } from '../api/axiosClient';

const noop = () => '';

export const ToastContext = createContext({
    showSuccess: noop,
    showError: noop,
    showWarning: noop,
    showInfo: noop,
    notifyApiError: noop,
    dismissToast: noop,
    clearStaleToasts: noop,
});

export function useToast() {
    return useContext(ToastContext);
}

const SENSITIVE_OR_SQL_PATTERN =
    /(SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+.+\s+SET|DELETE\s+FROM|ER_PARSE_ERROR|ER_BAD_FIELD_ERROR|ECONNREFUSED|at\s+\S+\s+\(.*:\d+:\d+\)|Bearer\s+[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+|password\s*[:=])/i;

/**
 * Mengubah objek error Axios/JS menjadi pesan ramah pengguna tanpa membocorkan informasi sensitif.
 */
export function formatSafeErrorMessage(err, fallback = 'Terjadi kesalahan. Silakan coba kembali.') {
    if (!err) return fallback;
    if (typeof err === 'string') {
        const clean = err.trim();
        if (!clean || SENSITIVE_OR_SQL_PATTERN.test(clean)) return fallback;
        return clean;
    }

    if (isCanceledError(err) || isPageUnloading()) {
        return '';
    }

    if (!err.response) {
        const errMsg = String(err.message || '');
        if (
            err.code === 'ECONNABORTED' ||
            err.code === 'ETIMEDOUT' ||
            /timeout/i.test(errMsg)
        ) {
            return 'Permintaan ke server melebihi batas waktu. Silakan coba beberapa saat lagi.';
        }

        const isNetworkFailure =
            err.code === 'ERR_NETWORK' ||
            err.code === 'ECONNREFUSED' ||
            errMsg === 'Network Error' ||
            (Boolean(err.isAxiosError) && Boolean(err.request));

        if (isNetworkFailure) {
            return 'Koneksi ke server terputus. Pastikan layanan backend aktif dan periksa jaringan Anda.';
        }

        return fallback;
    }

    const status = Number(err.response.status || 0);
    const rawMsg = String(err.response?.data?.message || '').trim();

    if (rawMsg && !SENSITIVE_OR_SQL_PATTERN.test(rawMsg)) {
        return rawMsg;
    }

    if (status === 401) return 'Sesi autentikasi berakhir. Silakan login kembali.';
    if (status === 403) return 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.';
    if (status === 404) return 'Data atau endpoint yang diminta tidak ditemukan.';
    if (status === 409) return 'Terjadi konflik data dengan catatan yang sudah ada.';
    if (status >= 500) return 'Terjadi gangguan pada server. Silakan coba beberapa saat lagi.';

    return fallback;
}
