import { useState, useEffect, useMemo } from 'react';
import {
    AlertCircle,
    Edit3,
    Eye,
    EyeOff,
    Loader2,
    Save,
    Shield,
    UserPlus,
    X,
} from 'lucide-react';
import { useToast } from '../context/toastContext';
import { validatePasswordStrength } from '../utils/passwordValidation';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateUserFields(form, { mode, existingUsers = [], editingUserId = null }) {
    const errors = {};
    const trimmedName = String(form.nama || '').trim();
    const trimmedEmail = String(form.email || '').trim().toLowerCase();
    const password = String(form.password || '');
    const confirmPassword = String(form.confirmPassword || '');
    const role = form.role;
    const posisi = String(form.posisi || '').trim();

    if (!trimmedName) {
        errors.nama = 'Nama lengkap wajib diisi.';
    } else if (trimmedName.length < 2) {
        errors.nama = 'Nama lengkap minimal 2 karakter.';
    }

    if (!trimmedEmail) {
        errors.email = 'Email wajib diisi.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
        errors.email = 'Format email tidak valid (contoh: nama@perusahaan.com).';
    } else {
        const duplicate = existingUsers.some(
            (u) =>
                String(u.email || '').trim().toLowerCase() === trimmedEmail &&
                Number(u.id) !== Number(editingUserId || 0)
        );
        if (duplicate) {
            errors.email = 'Email sudah digunakan oleh akun pengguna lain.';
        }
    }

    if (mode === 'create') {
        const pwCheck = validatePasswordStrength(password);
        if (!pwCheck.valid) {
            errors.password = pwCheck.message;
        }

        if (!confirmPassword) {
            errors.confirmPassword = 'Konfirmasi password wajib diisi.';
        } else if (confirmPassword !== password) {
            errors.confirmPassword = 'Konfirmasi password tidak cocok dengan password.';
        }
    } else if (password.length > 0) {
        const pwCheck = validatePasswordStrength(password, { isUpdate: true });
        if (!pwCheck.valid) {
            errors.password = pwCheck.message;
        }
        if (confirmPassword !== password) {
            errors.confirmPassword = 'Konfirmasi password tidak cocok dengan password baru.';
        }
    }

    if (!['user', 'super_admin'].includes(role)) {
        errors.role = 'Role wajib dipilih.';
    }

    if (role === 'user' && mode === 'create' && !posisi) {
        errors.posisi = 'Posisi pekerjaan wajib dipilih untuk akun dengan role user.';
    }

    return errors;
}

export default function UserFormModal({
    open,
    mode = 'create',
    initialForm,
    editingUserId = null,
    existingUsers = [],
    posisiOptions = [],
    saving = false,
    serverError = '',
    serverFieldError = null,
    onClearServerError,
    onClose,
    onSubmit,
}) {
    const { showWarning } = useToast();
    const [form, setForm] = useState(() => ({
        nama: initialForm?.nama || '',
        email: initialForm?.email || '',
        password: '',
        confirmPassword: '',
        role: initialForm?.role || 'user',
        posisi: initialForm?.posisi || '',
        is_active: initialForm?.is_active ?? true,
    }));
    const [touched, setTouched] = useState({});
    const [submitted, setSubmitted] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape' && !saving) {
                onClose?.();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, saving, onClose]);

    const fieldErrors = useMemo(
        () => validateUserFields(form, { mode, existingUsers, editingUserId }),
        [form, mode, existingUsers, editingUserId]
    );

    const isFormValid = Object.keys(fieldErrors).length === 0;

    if (!open) return null;

    const getFieldError = (fieldName) => {
        if (serverFieldError?.field === fieldName && serverFieldError?.message) {
            return serverFieldError.message;
        }
        if ((touched[fieldName] || submitted) && fieldErrors[fieldName]) {
            return fieldErrors[fieldName];
        }
        return '';
    };

    const markTouched = (fieldName) => {
        setTouched((prev) => (prev[fieldName] ? prev : { ...prev, [fieldName]: true }));
    };

    const handleRoleChange = (nextRole) => {
        setForm((prev) => ({
            ...prev,
            role: nextRole,
            posisi: nextRole === 'super_admin' ? '' : prev.posisi,
        }));
        markTouched('role');
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        setSubmitted(true);
        if (!isFormValid || saving) {
            if (!isFormValid) {
                showWarning('Mohon periksa dan lengkapi semua field yang wajib diisi.');
            }
            return;
        }

        onSubmit?.({
            nama: form.nama.trim(),
            email: form.email.trim().toLowerCase(),
            password: form.password,
            role: form.role,
            posisi: form.role === 'super_admin' ? null : form.posisi || null,
            is_active: Boolean(form.is_active),
        });
    };

    const inputBaseClass = (hasError) =>
        `w-full bg-[#131c2e] border rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 outline-none transition focus:ring-2 ${
            hasError
                ? 'border-rose-500/80 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-slate-700 focus:border-blue-500 focus:ring-blue-500/20'
        }`;

    const namaErr = getFieldError('nama');
    const emailErr = getFieldError('email');
    const passwordErr = getFieldError('password');
    const confirmPasswordErr = getFieldError('confirmPassword');
    const roleErr = getFieldError('role');
    const posisiErr = getFieldError('posisi');

    return (
        <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget && !saving) {
                    onClose?.();
                }
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-form-modal-title"
        >
            <form
                onSubmit={handleSubmit}
                noValidate
                className="bg-[#0e1626] border border-slate-700 rounded-2xl w-full max-w-lg max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-2xl text-left"
            >
                {/* Header */}
                <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                            {mode === 'create' ? (
                                <UserPlus className="w-5 h-5" />
                            ) : (
                                <Edit3 className="w-5 h-5" />
                            )}
                        </div>
                        <div className="min-w-0">
                            <h2
                                id="user-form-modal-title"
                                className="text-base font-bold text-white leading-snug"
                            >
                                {mode === 'create'
                                    ? 'Tambah Akun Pengguna Baru'
                                    : 'Edit Data Akun Pengguna'}
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                                {mode === 'create'
                                    ? 'Lengkapi identitas, role, posisi, dan kata sandi untuk membuat akun yang siap login.'
                                    : 'Perubahan role atau posisi akan otomatis menginvalidasi sesi lama dan menerapkan hak akses baru.'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 transition cursor-pointer shrink-0"
                        aria-label="Tutup modal pengguna"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 sm:py-5 space-y-4">
                    {serverError && !serverFieldError?.field && (
                        <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{serverError}</span>
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {/* Nama Lengkap */}
                        <div className="sm:col-span-2">
                            <label
                                htmlFor="user-modal-nama"
                                className="block text-xs font-medium text-slate-300 mb-1.5"
                            >
                                Nama Lengkap <span className="text-rose-400">*</span>
                            </label>
                            <input
                                id="user-modal-nama"
                                type="text"
                                autoComplete="name"
                                value={form.nama}
                                onBlur={() => markTouched('nama')}
                                onChange={(e) => {
                                    onClearServerError?.();
                                    setForm((p) => ({ ...p, nama: e.target.value }));
                                }}
                                placeholder="Contoh: Muhammad Rizky"
                                className={inputBaseClass(Boolean(namaErr))}
                            />
                            {namaErr && (
                                <p className="text-[11px] text-rose-400 mt-1">{namaErr}</p>
                            )}
                        </div>

                        {/* Email */}
                        <div className="sm:col-span-2">
                            <label
                                htmlFor="user-modal-email"
                                className="block text-xs font-medium text-slate-300 mb-1.5"
                            >
                                Email <span className="text-rose-400">*</span>
                            </label>
                            <input
                                id="user-modal-email"
                                type="email"
                                autoComplete="email"
                                value={form.email}
                                onBlur={() => markTouched('email')}
                                onChange={(e) => {
                                    onClearServerError?.();
                                    setForm((p) => ({ ...p, email: e.target.value }));
                                }}
                                placeholder="nama@perusahaan.com"
                                className={inputBaseClass(Boolean(emailErr))}
                            />
                            {emailErr && (
                                <p className="text-[11px] text-rose-400 mt-1">{emailErr}</p>
                            )}
                        </div>

                        {/* Password */}
                        <div className="sm:col-span-2">
                            <label
                                htmlFor="user-modal-password"
                                className="block text-xs font-medium text-slate-300 mb-1.5"
                            >
                                {mode === 'create' ? (
                                    <>
                                        Password <span className="text-rose-400">*</span>{' '}
                                        <span className="text-slate-500 font-normal">(min. 6 karakter)</span>
                                    </>
                                ) : (
                                    <>
                                        Password Baru{' '}
                                        <span className="text-slate-500 font-normal">
                                            (opsional, kosongkan jika tidak diubah)
                                        </span>
                                    </>
                                )}
                            </label>
                            <div className="relative">
                                <input
                                    id="user-modal-password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    value={form.password}
                                    onBlur={() => markTouched('password')}
                                    onChange={(e) => {
                                        onClearServerError?.();
                                        setForm((p) => ({ ...p, password: e.target.value }));
                                    }}
                                    placeholder={
                                        mode === 'create'
                                            ? 'Minimal 6 karakter'
                                            : 'Biarkan kosong jika tidak ingin mengganti'
                                    }
                                    className={`${inputBaseClass(Boolean(passwordErr))} pr-10`}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    className="p-1.5 rounded-lg absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                                    aria-label={
                                        showPassword ? 'Sembunyikan password' : 'Tampilkan password'
                                    }
                                >
                                    {showPassword ? (
                                        <EyeOff className="w-4 h-4" />
                                    ) : (
                                        <Eye className="w-4 h-4" />
                                    )}
                                </button>
                            </div>
                            {passwordErr && (
                                <p className="text-[11px] text-rose-400 mt-1">{passwordErr}</p>
                            )}
                        </div>

                        {/* Konfirmasi Password (selalu saat create, atau saat password baru diisi pada edit) */}
                        {(mode === 'create' || form.password.length > 0) && (
                            <div className="sm:col-span-2">
                                <label
                                    htmlFor="user-modal-confirm-password"
                                    className="block text-xs font-medium text-slate-300 mb-1.5"
                                >
                                    Konfirmasi Password <span className="text-rose-400">*</span>
                                </label>
                                <div className="relative">
                                    <input
                                        id="user-modal-confirm-password"
                                        type={showConfirmPassword ? 'text' : 'password'}
                                        autoComplete="new-password"
                                        value={form.confirmPassword}
                                        onBlur={() => markTouched('confirmPassword')}
                                        onChange={(e) =>
                                            setForm((p) => ({
                                                ...p,
                                                confirmPassword: e.target.value,
                                            }))
                                        }
                                        placeholder="Ketik ulang password yang sama"
                                        className={`${inputBaseClass(Boolean(confirmPasswordErr))} pr-10`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowConfirmPassword((v) => !v)}
                                        className="p-1.5 rounded-lg absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                                        aria-label={
                                            showConfirmPassword
                                                ? 'Sembunyikan konfirmasi password'
                                                : 'Tampilkan konfirmasi password'
                                        }
                                    >
                                        {showConfirmPassword ? (
                                            <EyeOff className="w-4 h-4" />
                                        ) : (
                                            <Eye className="w-4 h-4" />
                                        )}
                                    </button>
                                </div>
                                {confirmPasswordErr && (
                                    <p className="text-[11px] text-rose-400 mt-1">
                                        {confirmPasswordErr}
                                    </p>
                                )}
                            </div>
                        )}

                        {/* Role */}
                        <div>
                            <label
                                htmlFor="user-modal-role"
                                className="block text-xs font-medium text-slate-300 mb-1.5"
                            >
                                Role (Kategori) <span className="text-rose-400">*</span>
                            </label>
                            <select
                                id="user-modal-role"
                                value={form.role}
                                onBlur={() => markTouched('role')}
                                onChange={(e) => handleRoleChange(e.target.value)}
                                className={inputBaseClass(Boolean(roleErr))}
                            >
                                <option value="user" className="bg-[#131c2e] text-slate-100">
                                    User (user)
                                </option>
                                <option
                                    value="super_admin"
                                    className="bg-[#131c2e] text-slate-100"
                                >
                                    Super Admin (super_admin)
                                </option>
                            </select>
                            {roleErr && (
                                <p className="text-[11px] text-rose-400 mt-1">{roleErr}</p>
                            )}
                        </div>

                        {/* Status Akun */}
                        <div>
                            <label
                                htmlFor="user-modal-status"
                                className="block text-xs font-medium text-slate-300 mb-1.5"
                            >
                                Status Akun
                            </label>
                            <select
                                id="user-modal-status"
                                value={form.is_active ? 'active' : 'inactive'}
                                onChange={(e) =>
                                    setForm((p) => ({
                                        ...p,
                                        is_active: e.target.value === 'active',
                                    }))
                                }
                                className={inputBaseClass(false)}
                            >
                                <option value="active" className="bg-[#131c2e] text-slate-100">
                                    Aktif
                                </option>
                                <option value="inactive" className="bg-[#131c2e] text-slate-100">
                                    Nonaktif
                                </option>
                            </select>
                        </div>

                        {/* Posisi Pekerjaan (otomatis menyesuaikan Role) */}
                        {form.role === 'user' ? (
                            <div className="sm:col-span-2">
                                <label
                                    htmlFor="user-modal-posisi"
                                    className="block text-xs font-medium text-slate-300 mb-1.5"
                                >
                                    Posisi Pekerjaan{' '}
                                    {mode === 'create' ? (
                                        <span className="text-rose-400">*</span>
                                    ) : (
                                        <span className="text-slate-500 font-normal">
                                            (Opsional jika belum bergabung proyek)
                                        </span>
                                    )}
                                </label>
                                <select
                                    id="user-modal-posisi"
                                    value={form.posisi}
                                    onBlur={() => markTouched('posisi')}
                                    onChange={(e) => {
                                        onClearServerError?.();
                                        setForm((p) => ({ ...p, posisi: e.target.value }));
                                    }}
                                    className={inputBaseClass(Boolean(posisiErr))}
                                >
                                    <option value="" className="bg-[#131c2e] text-slate-400">
                                        {mode === 'create'
                                            ? '-- Pilih Posisi Pekerjaan --'
                                            : 'Belum Ditentukan (Waiting Invitation)'}
                                    </option>
                                    {posisiOptions.map((opt) => (
                                        <option
                                            key={opt.code}
                                            value={opt.code}
                                            className="bg-[#131c2e] text-slate-100"
                                        >
                                            {opt.label} ({opt.code})
                                        </option>
                                    ))}
                                </select>
                                {posisiErr && (
                                    <p className="text-[11px] text-rose-400 mt-1">{posisiErr}</p>
                                )}
                            </div>
                        ) : (
                            <div className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2">
                                <Shield className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                                <span>
                                    Akun <strong>super_admin</strong> memiliki akses penuh ke
                                    Dashboard Super Admin dan tidak memerlukan atribut posisi.
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="shrink-0 px-5 sm:px-6 py-3.5 border-t border-slate-800 bg-[#0b1220]/70 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-slate-200 transition cursor-pointer"
                    >
                        Batal
                    </button>
                    <button
                        type="submit"
                        disabled={!isFormValid || saving}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold text-white transition cursor-pointer"
                    >
                        {saving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                            <Save className="w-3.5 h-3.5" />
                        )}
                        <span>
                            {saving
                                ? 'Menyimpan...'
                                : mode === 'create'
                                  ? 'Buat Akun'
                                  : 'Simpan Perubahan'}
                        </span>
                    </button>
                </div>
            </form>
        </div>
    );
}
