export const MIN_PASSWORD_LENGTH = 6;

export function hasMinPasswordLength(password = '') {
    return String(password || '').length >= MIN_PASSWORD_LENGTH;
}

export function hasPasswordLetterAndNumber(password = '') {
    const str = String(password || '');
    return /[a-zA-Z]/.test(str) && /[0-9]/.test(str);
}

export function validatePasswordStrength(rawPassword, { isUpdate = false } = {}) {
    const password = typeof rawPassword === 'string' ? rawPassword : String(rawPassword ?? '');
    const label = isUpdate ? 'Password baru' : 'Password';

    if (!password) {
        return {
            valid: false,
            message: `${label} wajib diisi.`,
        };
    }

    if (!hasMinPasswordLength(password)) {
        return {
            valid: false,
            message: `${label} minimal ${MIN_PASSWORD_LENGTH} karakter.`,
        };
    }

    if (!hasPasswordLetterAndNumber(password)) {
        return {
            valid: false,
            message: `${label} harus mengandung kombinasi huruf dan angka.`,
        };
    }

    return { valid: true, message: '' };
}
