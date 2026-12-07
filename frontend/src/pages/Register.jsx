import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
    AlertCircle,
    Check,
    CheckCircle2,
    Circle,
    Eye,
    EyeOff,
    Loader2,
    ShieldCheck,
} from 'lucide-react';
import AuthLayout, {
    AUTH_BUTTON_PRIMARY_CLASS,
    AUTH_INPUT_CLASS,
} from '../components/AuthLayout';
import { useToast } from '../context/toastContext';
import apiClient, { setAuthSession } from '../api/axiosClient';
import {
    hasMinPasswordLength,
    hasPasswordLetterAndNumber,
    validatePasswordStrength,
} from '../utils/passwordValidation';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Register() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { showSuccess, showWarning, notifyApiError } = useToast();
    const redirectTimerRef = useRef(null);

    const inviteToken = String(
        searchParams.get('token') || searchParams.get('invite_token') || ''
    ).trim();
    const invitedEmailFromQuery = String(searchParams.get('email') || '').trim().toLowerCase();

    const [formData, setFormData] = useState({
        nama: '',
        email: invitedEmailFromQuery,
        password: '',
        confirmPassword: '',
    });

    const [inviteInfo, setInviteInfo] = useState(null);
    const [verifyingInvite, setVerifyingInvite] = useState(Boolean(inviteToken));

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        return () => {
            if (redirectTimerRef.current) {
                clearTimeout(redirectTimerRef.current);
            }
        };
    }, []);

    useEffect(() => {
        let active = true;

        async function verifyOptionalInvitation() {
            if (!inviteToken) {
                setVerifyingInvite(false);
                setInviteInfo(null);
                return;
            }

            setVerifyingInvite(true);
            try {
                const res = await apiClient.get('/api/auth/verify-invite', {
                    params: {
                        token: inviteToken,
                        ...(invitedEmailFromQuery ? { email: invitedEmailFromQuery } : {}),
                    },
                });

                if (!active) return;
                const data = res.data || {};
                setInviteInfo(data);
                if (data.invited_email) {
                    setFormData((prev) => ({
                        ...prev,
                        email: String(data.invited_email).trim().toLowerCase(),
                    }));
                }
            } catch {
                if (!active) return;
                setInviteInfo(null);
            } finally {
                if (active) {
                    setVerifyingInvite(false);
                }
            }
        }

        verifyOptionalInvitation();

        return () => {
            active = false;
        };
    }, [inviteToken, invitedEmailFromQuery]);

    const hasMinLength = hasMinPasswordLength(formData.password);
    const hasLetterAndNumber = hasPasswordLetterAndNumber(formData.password);
    const passwordsMatch =
        formData.confirmPassword.length > 0 && formData.password === formData.confirmPassword;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSuccessMsg('');

        const trimmedName = formData.nama.trim();
        const trimmedEmail = formData.email.trim().toLowerCase();

        if (!trimmedName || !trimmedEmail || !formData.password) {
            const msg = 'Nama lengkap, email, dan password wajib diisi.';
            setError(msg);
            showWarning(msg);
            return;
        }
        if (!EMAIL_REGEX.test(trimmedEmail)) {
            const msg = 'Format email tidak valid.';
            setError(msg);
            showWarning(msg);
            return;
        }
        const pwCheck = validatePasswordStrength(formData.password);
        if (!pwCheck.valid) {
            setError(pwCheck.message);
            showWarning(pwCheck.message);
            return;
        }
        if (formData.password !== formData.confirmPassword) {
            const msg = 'Konfirmasi password tidak cocok dengan password.';
            setError(msg);
            showWarning(msg);
            return;
        }

        setLoading(true);

        try {
            const payload = {
                nama: trimmedName,
                email: trimmedEmail,
                password: formData.password,
                confirmPassword: formData.confirmPassword,
            };

            const res = await apiClient.post('/api/auth/register', payload);
            const accessToken = res.data?.accessToken || res.data?.token;
            const user = res.data?.user;

            const message =
                res.data?.message ||
                'Akun berhasil dibuat. Mengarahkan ke portal SIMPRO...';

            setSuccessMsg(message);
            showSuccess(message);
            setFormData((prev) => ({
                ...prev,
                password: '',
                confirmPassword: '',
            }));

            if (accessToken && user) {
                setAuthSession({ accessToken, user });
            }

            if (redirectTimerRef.current) {
                clearTimeout(redirectTimerRef.current);
            }

            redirectTimerRef.current = setTimeout(() => {
                if (accessToken && user) {
                    navigate('/waiting-invitation', { replace: true });
                } else {
                    navigate('/login', { replace: true });
                }
            }, 900);
        } catch (err) {
            if (err.response?.status === 404) {
                const msg =
                    'Endpoint registrasi (/api/auth/register) belum tersedia di server backend.';
                setError(msg);
                notifyApiError(err, msg);
            } else {
                const msg = err.response?.data?.message || 'Registrasi gagal.';
                setError(msg);
                notifyApiError(err, msg);
            }
        } finally {
            setLoading(false);
        }
    };

    const isEmailLocked = Boolean(inviteInfo?.valid && inviteInfo?.invited_email);
    const canSubmit = !loading && !successMsg && !verifyingInvite;
    const loginLinkTo = inviteToken
        ? `/login?invite_token=${encodeURIComponent(inviteToken)}`
        : '/login';

    return (
        <AuthLayout
            title="Buat Akun Baru"
            subtitle="Daftarkan akun SIMPRO Anda. Penetapan posisi dan akses proyek diberikan saat Project Manager mengundang Anda."
            asideDescription="Buat akun SIMPRO terlebih dahulu. Setelah terdaftar, Anda akan langsung terhubung ke proyek begitu menerima undangan dari Project Manager."
            footer={
                <>
                    Sudah memiliki akun?{' '}
                    <Link
                        to={loginLinkTo}
                        className="font-semibold text-blue-400 hover:text-blue-300 transition"
                    >
                        Masuk di sini
                    </Link>
                </>
            }
        >
            {verifyingInvite && (
                <div className="bg-slate-800/60 border border-slate-700 text-slate-300 text-xs px-3.5 py-2.5 rounded-lg mb-4 flex items-center gap-2 text-left">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400 shrink-0" />
                    <span>Memeriksa tautan undangan proyek...</span>
                </div>
            )}

            {!verifyingInvite && inviteInfo?.valid && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs px-3.5 py-3 rounded-lg mb-4 text-left space-y-1">
                    <div className="flex items-center gap-2 font-semibold text-emerald-300">
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        <span>Undangan Proyek Terdeteksi</span>
                    </div>
                    <p>
                        Proyek: <strong className="text-white">{inviteInfo.nama_proyek}</strong>
                    </p>
                    <p>
                        Posisi Ditawarkan:{' '}
                        <strong className="text-white">{inviteInfo.role_code}</strong>
                    </p>
                    <p className="text-emerald-300/90">
                        Daftar dengan email{' '}
                        <strong className="text-white">{inviteInfo.invited_email}</strong> untuk
                        mengaktifkan undangan Anda.
                    </p>
                </div>
            )}

            {successMsg && (
                <div
                    role="status"
                    className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs sm:text-sm px-3.5 py-2.5 rounded-lg mb-4 flex items-start gap-2 text-left"
                >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                    <span>{successMsg}</span>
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

            <form onSubmit={handleSubmit} className="space-y-4 text-left">
                <div>
                    <label
                        htmlFor="register-nama"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                        Nama Lengkap
                    </label>
                    <input
                        id="register-nama"
                        type="text"
                        autoComplete="name"
                        required
                        placeholder="Contoh: Budi Santoso"
                        className={AUTH_INPUT_CLASS}
                        value={formData.nama}
                        onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                    />
                </div>

                <div>
                    <label
                        htmlFor="register-email"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                        Email
                    </label>
                    <input
                        id="register-email"
                        type="email"
                        autoComplete="email"
                        required
                        readOnly={isEmailLocked}
                        placeholder="nama@perusahaan.com"
                        className={`${AUTH_INPUT_CLASS} read-only:opacity-75`}
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                </div>

                <div>
                    <label
                        htmlFor="register-password"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                        Password
                    </label>
                    <div className="relative">
                        <input
                            id="register-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            minLength={6}
                            placeholder="Minimal 6 karakter"
                            className={`${AUTH_INPUT_CLASS} pr-10`}
                            value={formData.password}
                            onChange={(e) =>
                                setFormData({ ...formData, password: e.target.value })
                            }
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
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

                    {/* Indikator Validasi Password */}
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                        <div
                            className={`flex items-center gap-1.5 ${
                                hasMinLength ? 'text-emerald-400' : 'text-slate-400'
                            }`}
                        >
                            {hasMinLength ? (
                                <Check className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                                <Circle className="w-3 h-3 shrink-0" />
                            )}
                            <span>Minimal 6 karakter</span>
                        </div>
                        <div
                            className={`flex items-center gap-1.5 ${
                                hasLetterAndNumber ? 'text-emerald-400' : 'text-slate-400'
                            }`}
                        >
                            {hasLetterAndNumber ? (
                                <Check className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                                <Circle className="w-3 h-3 shrink-0" />
                            )}
                            <span>Kombinasi huruf & angka</span>
                        </div>
                    </div>
                </div>

                <div>
                    <label
                        htmlFor="register-confirm-password"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                        Konfirmasi Password
                    </label>
                    <div className="relative">
                        <input
                            id="register-confirm-password"
                            type={showConfirmPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            minLength={6}
                            placeholder="Ulangi password Anda"
                            className={`${AUTH_INPUT_CLASS} pr-10`}
                            value={formData.confirmPassword}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    confirmPassword: e.target.value,
                                })
                            }
                        />
                        <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            aria-label={
                                showConfirmPassword
                                    ? 'Sembunyikan konfirmasi password'
                                    : 'Tampilkan konfirmasi password'
                            }
                            className="p-1.5 rounded-md absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition cursor-pointer"
                        >
                            {showConfirmPassword ? (
                                <EyeOff className="w-4 h-4" />
                            ) : (
                                <Eye className="w-4 h-4" />
                            )}
                        </button>
                    </div>

                    {formData.confirmPassword.length > 0 && (
                        <p
                            className={`mt-1.5 text-[11px] flex items-center gap-1.5 ${
                                passwordsMatch ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                        >
                            {passwordsMatch ? (
                                <>
                                    <Check className="w-3.5 h-3.5 shrink-0" />
                                    <span>Konfirmasi password cocok</span>
                                </>
                            ) : (
                                <>
                                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Konfirmasi password belum cocok</span>
                                </>
                            )}
                        </p>
                    )}
                </div>

                <button
                    type="submit"
                    disabled={!canSubmit}
                    className={`${AUTH_BUTTON_PRIMARY_CLASS} mt-2`}
                >
                    {loading ? (
                        <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Mendaftarkan...</span>
                        </>
                    ) : (
                        <span>Daftar Akun</span>
                    )}
                </button>
            </form>
        </AuthLayout>
    );
}
