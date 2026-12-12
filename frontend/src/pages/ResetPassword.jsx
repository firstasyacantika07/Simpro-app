import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import AuthLayout, {
    AUTH_BUTTON_PRIMARY_CLASS,
    AUTH_INPUT_CLASS,
} from '../components/AuthLayout';
import apiClient from '../api/axiosClient';
import { useToast } from '../context/toastContext';
import { validatePasswordStrength } from '../utils/passwordValidation';

export default function ResetPassword() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { showSuccess, showWarning, notifyApiError } = useToast();

    const token = String(searchParams.get('token') || '').trim();

    const [checking, setChecking] = useState(true);
    const [tokenValid, setTokenValid] = useState(false);
    const [tokenError, setTokenError] = useState('');

    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showNew, setShowNew] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    useEffect(() => {
        let active = true;
        async function verifyToken() {
            if (!token || token.length < 32) {
                setTokenValid(false);
                setTokenError('Tautan reset password tidak valid atau tidak lengkap.');
                setChecking(false);
                return;
            }
            try {
                const res = await apiClient.get(
                    `/api/auth/reset-password/validate?token=${encodeURIComponent(token)}`
                );
                if (!active) return;
                if (res.data?.valid) {
                    setTokenValid(true);
                } else {
                    setTokenValid(false);
                    setTokenError(
                        res.data?.message ||
                            'Tautan reset password tidak valid atau sudah kedaluwarsa.'
                    );
                }
            } catch (err) {
                if (!active) return;
                setTokenValid(false);
                setTokenError(
                    err?.response?.data?.message ||
                        'Tautan reset password tidak valid, sudah digunakan, atau telah kedaluwarsa.'
                );
            } finally {
                if (active) setChecking(false);
            }
        }
        verifyToken();
        return () => {
            active = false;
        };
    }, [token]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (newPassword !== confirmPassword) {
            const msg = 'Konfirmasi password tidak cocok dengan password baru.';
            setError(msg);
            showWarning(msg);
            return;
        }

        const pwCheck = validatePasswordStrength(newPassword, { isUpdate: true });
        if (!pwCheck.valid) {
            setError(pwCheck.message);
            showWarning(pwCheck.message);
            return;
        }

        setSubmitting(true);
        try {
            const res = await apiClient.post('/api/auth/reset-password', {
                token,
                newPassword,
                confirmPassword,
            });
            const msg = res.data?.message || 'Password berhasil diperbarui.';
            setSuccessMsg(msg);
            showSuccess(msg);
            window.setTimeout(() => {
                navigate('/login', { replace: true });
            }, 2200);
        } catch (err) {
            const msg = err?.response?.data?.message || 'Gagal memperbarui password.';
            setError(msg);
            notifyApiError(err, msg);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AuthLayout
            title="Atur Ulang Password"
            subtitle="Buat password baru yang kuat (kombinasi huruf dan angka) untuk mengamankan akun SIMPRO Anda."
            footer={
                <>
                    Kembali ke halaman{' '}
                    <Link
                        to="/login"
                        className="font-semibold text-blue-400 hover:text-blue-300 transition"
                    >
                        Masuk
                    </Link>
                </>
            }
        >
            {checking ? (
                <div className="py-8 flex flex-col items-center justify-center gap-3 text-slate-300 text-sm">
                    <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
                    <span>Memverifikasi tautan reset password...</span>
                </div>
            ) : !tokenValid ? (
                <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs sm:text-sm px-4 py-4 rounded-xl flex items-start gap-2.5 text-left">
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-400" />
                    <div className="space-y-2">
                        <p className="font-semibold text-rose-200">
                            Tautan Reset Password Tidak Valid
                        </p>
                        <p>
                            {tokenError ||
                                'Tautan reset password sudah kedaluwarsa atau tidak dapat digunakan. Silakan ajukan permintaan reset password kembali.'}
                        </p>
                        <Link
                            to="/login"
                            className="inline-block text-xs font-semibold text-blue-400 hover:text-blue-300 underline"
                        >
                            Kembali ke Login dan minta tautan baru
                        </Link>
                    </div>
                </div>
            ) : successMsg ? (
                <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs sm:text-sm px-4 py-4 rounded-xl flex items-start gap-2.5 text-left">
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-400" />
                    <div className="space-y-1">
                        <p className="font-semibold text-emerald-200">Password Diperbarui</p>
                        <p>{successMsg}</p>
                        <p className="text-xs text-slate-400">Mengalihkan ke halaman login...</p>
                    </div>
                </div>
            ) : (
                <form onSubmit={handleSubmit} className="space-y-4 text-left">
                    {error && (
                        <div
                            role="alert"
                            className="bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs sm:text-sm px-3.5 py-2.5 rounded-lg flex items-start gap-2"
                        >
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                            <span>{error}</span>
                        </div>
                    )}

                    <div>
                        <label
                            htmlFor="reset-new-password"
                            className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                            Password Baru
                        </label>
                        <div className="relative">
                            <input
                                id="reset-new-password"
                                type={showNew ? 'text' : 'password'}
                                required
                                minLength={6}
                                placeholder="Min. 6 karakter (kombinasi huruf & angka)"
                                className={`${AUTH_INPUT_CLASS} pr-10`}
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                            />
                            <button
                                type="button"
                                onClick={() => setShowNew((v) => !v)}
                                aria-label={showNew ? 'Sembunyikan password' : 'Tampilkan password'}
                                className="p-1.5 rounded-md absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition cursor-pointer"
                            >
                                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                        </div>
                    </div>

                    <div>
                        <label
                            htmlFor="reset-confirm-password"
                            className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                            Konfirmasi Password Baru
                        </label>
                        <div className="relative">
                            <input
                                id="reset-confirm-password"
                                type={showConfirm ? 'text' : 'password'}
                                required
                                minLength={6}
                                placeholder="Ulangi password baru"
                                className={`${AUTH_INPUT_CLASS} pr-10`}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                            />
                            <button
                                type="button"
                                onClick={() => setShowConfirm((v) => !v)}
                                aria-label={
                                    showConfirm
                                        ? 'Sembunyikan konfirmasi password'
                                        : 'Tampilkan konfirmasi password'
                                }
                                className="p-1.5 rounded-md absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition cursor-pointer"
                            >
                                {showConfirm ? (
                                    <EyeOff className="w-4 h-4" />
                                ) : (
                                    <Eye className="w-4 h-4" />
                                )}
                            </button>
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={submitting}
                        className={`${AUTH_BUTTON_PRIMARY_CLASS} mt-2`}
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Menyimpan Password...</span>
                            </>
                        ) : (
                            <span>Simpan Password Baru</span>
                        )}
                    </button>
                </form>
            )}
        </AuthLayout>
    );
}
