import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Info, KeyRound, Loader2, X } from 'lucide-react';
import AuthLayout, {
    AUTH_BUTTON_PRIMARY_CLASS,
    AUTH_INPUT_CLASS,
} from '../components/AuthLayout';
import { useToast } from '../context/toastContext';
import apiClient, {
    getAccessToken,
    getStoredUser,
    refreshAccessToken,
    setAuthSession,
} from '../api/axiosClient';
import { resolvePostLoginPath } from '../utils/roleRouting';
import { validatePasswordStrength } from '../utils/passwordValidation';

const REMEMBER_IDENTIFIER_KEY = 'simpro_remember_identifier';

export default function Login() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { showSuccess, showWarning, showError, notifyApiError } = useToast();

    const inviteToken = String(
        searchParams.get('invite_token') || searchParams.get('token') || ''
    ).trim();
    const sessionUpdatedNotice = searchParams.get('reason') === 'session_updated';

    const [identifier, setIdentifier] = useState(() => {
        try {
            return localStorage.getItem(REMEMBER_IDENTIFIER_KEY) || '';
        } catch {
            return '';
        }
    });
    const [rememberIdentifier, setRememberIdentifier] = useState(() => {
        try {
            return Boolean(localStorage.getItem(REMEMBER_IDENTIFIER_KEY));
        } catch {
            return false;
        }
    });
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const [showForgot, setShowForgot] = useState(false);
    const [resetEmail, setResetEmail] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [resetMsg, setResetMsg] = useState('');
    const [resetError, setResetError] = useState('');
    const [resetLoading, setResetLoading] = useState(false);

    useEffect(() => {
        let active = true;

        async function checkExistingSession() {
            const existingToken = getAccessToken();
            const existingUser = getStoredUser();

            if (existingToken && existingUser) {
                navigate(resolvePostLoginPath(existingUser), { replace: true });
                return;
            }

            if (!existingUser) return;

            try {
                const refreshed = await refreshAccessToken();
                if (!active || !refreshed?.accessToken) return;

                const nextUser = refreshed?.user || getStoredUser() || existingUser;
                navigate(resolvePostLoginPath(nextUser), { replace: true });
            } catch {
                // Biarkan di halaman login jika tidak ada refresh token valid
            }
        }

        checkExistingSession();

        return () => {
            active = false;
        };
    }, [navigate]);

    useEffect(() => {
        if (!showForgot) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape' && !resetLoading) {
                setShowForgot(false);
                setResetMsg('');
                setResetError('');
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [showForgot, resetLoading]);

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');

        const cleanIdentifier = identifier.trim();
        if (!cleanIdentifier || !password) {
            const msg = 'Nama/email dan password wajib diisi.';
            setError(msg);
            showWarning(msg);
            return;
        }

        setLoading(true);
        try {
            try {
                if (rememberIdentifier) {
                    localStorage.setItem(REMEMBER_IDENTIFIER_KEY, cleanIdentifier);
                } else {
                    localStorage.removeItem(REMEMBER_IDENTIFIER_KEY);
                }
            } catch {
                // Abaikan error akses localStorage
            }

            const payload = {
                identifier: cleanIdentifier,
                password,
                ...(inviteToken ? { invite_token: inviteToken } : {}),
            };

            const res = await apiClient.post('/api/auth/login', payload);

            const accessToken = res.data?.accessToken || res.data?.token;
            const user = res.data?.user;

            if (!accessToken || !user) {
                const msg = 'Respons login tidak lengkap dari server.';
                setError(msg);
                showError(msg);
                return;
            }

            setAuthSession({ accessToken, user });
            showSuccess(`Selamat datang, ${user.nama || 'Pengguna'}.`);
            navigate(resolvePostLoginPath(user), { replace: true });
        } catch (err) {
            if (!err?.response) {
                const msg =
                    'Server backend tidak memberikan respons. Pastikan layanan backend aktif dan periksa koneksi Anda.';
                setError(msg);
                showError(msg);
            } else {
                const msg =
                    err.response?.data?.message ||
                    'Login gagal. Periksa kembali kredensial Anda.';
                setError(msg);
                notifyApiError(err, msg);
            }
        } finally {
            setLoading(false);
        }
    };

    const handleForgotPassword = async (e) => {
        e.preventDefault();
        setResetMsg('');
        setResetError('');

        const pwCheck = validatePasswordStrength(newPassword, { isUpdate: true });
        if (!pwCheck.valid) {
            setResetError(pwCheck.message);
            showWarning(pwCheck.message);
            return;
        }

        setResetLoading(true);

        try {
            const res = await apiClient.post('/api/auth/forgot-password', {
                email: resetEmail.trim(),
                newPassword,
            });

            const msg = res.data?.message || 'Password berhasil diperbarui.';
            setResetMsg(msg);
            showSuccess(msg);

            setTimeout(() => {
                setShowForgot(false);
                setResetMsg('');
                setResetError('');
                setResetEmail('');
                setNewPassword('');
            }, 1800);
        } catch (err) {
            const msg = err.response?.data?.message || 'Gagal mereset password.';
            setResetError(msg);
            notifyApiError(err, msg);
        } finally {
            setResetLoading(false);
        }
    };

    const registerLinkTo = inviteToken
        ? `/register?token=${encodeURIComponent(inviteToken)}`
        : '/register';

    return (
        <>
            <AuthLayout
                title="Masuk ke SIMPRO"
                subtitle="Gunakan nama atau email terdaftar beserta password untuk mengakses dashboard sesuai posisi Anda."
                footer={
                    <>
                        Belum punya akun?{' '}
                        <Link
                            to={registerLinkTo}
                            className="font-semibold text-blue-400 hover:text-blue-300 transition"
                        >
                            Daftar sekarang
                        </Link>
                    </>
                }
            >
                {sessionUpdatedNotice && (
                    <div className="bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs px-3.5 py-2.5 rounded-lg mb-4 flex items-start gap-2 text-left">
                        <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                        <span>
                            Hak akses atau posisi Anda telah diperbarui oleh Super Admin. Silakan
                            login kembali untuk memuat akses terbaru.
                        </span>
                    </div>
                )}

                {inviteToken && (
                    <div className="bg-blue-500/10 border border-blue-500/30 text-blue-200 text-xs px-3.5 py-2.5 rounded-lg mb-4 flex items-start gap-2 text-left">
                        <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-400" />
                        <span>
                            Undangan proyek terdeteksi. Masuk dengan akun terdaftar untuk
                            mengaktifkan keanggotaan proyek Anda.
                        </span>
                    </div>
                )}

                {error && (
                    <div
                        role="alert"
                        className="bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs sm:text-sm px-3.5 py-2.5 rounded-lg mb-4 flex items-start gap-2 text-left"
                    >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                        <span>{error}</span>
                    </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4 text-left">
                    <div>
                        <label
                            htmlFor="login-identifier"
                            className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                            Nama atau Email
                        </label>
                        <input
                            id="login-identifier"
                            type="text"
                            autoComplete="username"
                            required
                            placeholder="nama@perusahaan.com atau nama lengkap"
                            className={AUTH_INPUT_CLASS}
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                        />
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <label
                                htmlFor="login-password"
                                className="block text-xs font-medium text-slate-300"
                            >
                                Password
                            </label>
                            <button
                                type="button"
                                onClick={() => {
                                    setResetError('');
                                    setResetMsg('');
                                    setShowForgot(true);
                                }}
                                className="text-xs font-medium text-blue-400 hover:text-blue-300 transition cursor-pointer"
                            >
                                Lupa password?
                            </button>
                        </div>
                        <div className="relative">
                            <input
                                id="login-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                required
                                placeholder="Masukkan password Anda"
                                className={`${AUTH_INPUT_CLASS} pr-10`}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                aria-label={
                                    showPassword ? 'Sembunyikan password' : 'Tampilkan password'
                                }
                                className="p-1.5 rounded-md absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition cursor-pointer"
                            >
                                {showPassword ? (
                                    <EyeOff className="w-4 h-4" />
                                ) : (
                                    <Eye className="w-4 h-4" />
                                )}
                            </button>
                        </div>
                    </div>

                    <div className="flex items-center justify-between pt-0.5">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-slate-300 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={rememberIdentifier}
                                onChange={(e) => setRememberIdentifier(e.target.checked)}
                                className="w-4 h-4 rounded border border-slate-700 bg-[#131c2e] text-blue-600 focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                            />
                            <span>Ingat email/nama di perangkat ini</span>
                        </label>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className={`${AUTH_BUTTON_PRIMARY_CLASS} mt-2`}
                    >
                        {loading ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Memproses...</span>
                            </>
                        ) : (
                            <span>Masuk</span>
                        )}
                    </button>
                </form>
            </AuthLayout>

            {/* Modal Lupa Password */}
            {showForgot && (
                <div
                    className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50"
                    onMouseDown={(e) => {
                        if (e.target === e.currentTarget && !resetLoading) {
                            setShowForgot(false);
                            setResetMsg('');
                            setResetError('');
                        }
                    }}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="forgot-modal-title"
                >
                    <div className="bg-[#0e1523] border border-slate-700 w-full max-w-md rounded-xl shadow-2xl overflow-hidden text-left">
                        <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                                <div className="w-9 h-9 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                                    <KeyRound className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3
                                        id="forgot-modal-title"
                                        className="text-base font-bold text-white"
                                    >
                                        Reset Password
                                    </h3>
                                    <p className="text-xs text-slate-400 mt-0.5">
                                        Masukkan email terdaftar dan password baru Anda.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={resetLoading}
                                onClick={() => {
                                    setShowForgot(false);
                                    setResetMsg('');
                                    setResetError('');
                                }}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
                                aria-label="Tutup modal reset password"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <form onSubmit={handleForgotPassword} className="p-5 space-y-4">
                            {resetMsg && (
                                <p className="text-xs bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-3.5 py-2.5 rounded-lg">
                                    {resetMsg}
                                </p>
                            )}
                            {resetError && (
                                <p className="text-xs bg-rose-500/10 border border-rose-500/30 text-rose-300 px-3.5 py-2.5 rounded-lg">
                                    {resetError}
                                </p>
                            )}

                            <div>
                                <label
                                    htmlFor="forgot-email"
                                    className="block text-xs font-medium text-slate-300 mb-1.5"
                                >
                                    Email Terdaftar
                                </label>
                                <input
                                    id="forgot-email"
                                    type="email"
                                    required
                                    placeholder="nama@perusahaan.com"
                                    className={AUTH_INPUT_CLASS}
                                    value={resetEmail}
                                    onChange={(e) => setResetEmail(e.target.value)}
                                />
                            </div>

                            <div>
                                <label
                                    htmlFor="forgot-new-password"
                                    className="block text-xs font-medium text-slate-300 mb-1.5"
                                >
                                    Password Baru
                                </label>
                                <div className="relative">
                                    <input
                                        id="forgot-new-password"
                                        type={showNewPassword ? 'text' : 'password'}
                                        required
                                        minLength={6}
                                        placeholder="Min. 6 karakter (huruf & angka)"
                                        className={`${AUTH_INPUT_CLASS} pr-10`}
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowNewPassword((v) => !v)}
                                        aria-label={
                                            showNewPassword
                                                ? 'Sembunyikan password baru'
                                                : 'Tampilkan password baru'
                                        }
                                        className="p-1.5 rounded-md absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition cursor-pointer"
                                    >
                                        {showNewPassword ? (
                                            <EyeOff className="w-4 h-4" />
                                        ) : (
                                            <Eye className="w-4 h-4" />
                                        )}
                                    </button>
                                </div>
                            </div>

                            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    disabled={resetLoading}
                                    onClick={() => {
                                        setShowForgot(false);
                                        setResetMsg('');
                                        setResetError('');
                                    }}
                                    className="px-4 py-2.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={resetLoading}
                                    className="px-4 py-2.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg transition cursor-pointer inline-flex items-center justify-center gap-1.5"
                                >
                                    {resetLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                    <span>{resetLoading ? 'Menyimpan...' : 'Simpan Password'}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}
