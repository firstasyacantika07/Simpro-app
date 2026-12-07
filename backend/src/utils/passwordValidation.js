const MIN_PASSWORD_LENGTH = 6;

function validatePasswordStrength(rawPassword, { isUpdate = false } = {}) {
  const password = typeof rawPassword === 'string' ? rawPassword : String(rawPassword ?? '');
  const label = isUpdate ? 'Password baru' : 'Password';

  if (!password) {
    return {
      valid: false,
      message: `${label} wajib diisi.`,
    };
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: `${label} minimal ${MIN_PASSWORD_LENGTH} karakter.`,
    };
  }

  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      message: `${label} harus mengandung kombinasi huruf dan angka.`,
    };
  }

  return { valid: true, message: '' };
}

module.exports = {
  MIN_PASSWORD_LENGTH,
  validatePasswordStrength,
};
