import { useState, useEffect } from 'react';
import {
    Camera,
    KeyRound,
    Lock,
    Mail,
    Phone,
    Save,
    Shield,
    Trash2,
    User,
    X,
    Building2,
} from 'lucide-react';
import apiClient, { getStoredUser, setAuthSession } from '../api/axiosClient';
import { useToast } from '../context/toastContext';
import { POSISI_LABELS, normalizePosisiKey, normalizeSystemRole } from '../utils/roleRouting';
import { validatePasswordStrength } from '../utils/passwordValidation';

export default function ProfileEditModal({ open, onClose }) {
    if (!open) return null;
    return <ProfileEditModalBody onClose={onClose} />;
}

function ProfileEditModalBody({ onClose }) {
    const { showSuccess, showWarning, notifyApiError } = useToast();

    const [user, setUser] = useState(() => getStoredUser());
    const [nama, setNama] = useState(() => getStoredUser()?.nama || '');
    const [noTelepon, setNoTelepon] = useState(() => getStoredUser()?.no_telepon || '');
    const [avatar, setAvatar] = useState(() => getStoredUser()?.avatar || null);
    const [showPasswordSection, setShowPasswordSection] = useState(false);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [saving, setSaving] = useState(false);
    const [loadingMe, setLoadingMe] = useState(true);

    useEffect(() => {
        let active = true;
        apiClient
            .get('/api/auth/me')
            .then((res) => {
                if (!active) return;
                const fresh = res.data?.user;
                if (fresh) {
                    setUser(fresh);
                    setNama(fresh.nama || '');
                    setNoTelepon(fresh.no_telepon || '');
                    setAvatar(fresh.avatar || null);
                    setAuthSession({ user: fresh });
                }
            })
            .catch(() => {
                // Gunakan data tersimpan jika /api/auth/me gagal minor
            })
            .finally(() => {
                if (active) setLoadingMe(false);
            });

        return () => {
            active = false;
        };
    }, []);

    const sysRole = normalizeSystemRole(user?.role);
    const isSuperAdmin = sysRole === 'super_admin';
    const posisiKey = normalizePosisiKey(user?.posisi);
    const roleDisplay = isSuperAdmin ? 'Super Admin' : 'User';
    const posisiDisplay = isSuperAdmin
        ? 'Administrator Sistem (Tidak Terikat Posisi)'
        : POSISI_LABELS[posisiKey] || user?.posisi_label || user?.posisi || 'Belum Ditentukan';
    const memberships = Array.isArray(user?.memberships) ? user.memberships : [];

    const initials = (nama || user?.nama || 'U')
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

    const handleAvatarUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
            showWarning('Format foto profil harus berupa gambar PNG, JPG, atau WebP.');
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            showWarning('Ukuran foto profil maksimal 2 MB.');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            setAvatar(String(reader.result || ''));
        };
        reader.readAsDataURL(file);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saving) return;

        const cleanNama = nama.trim();
        const cleanPhone = noTelepon.trim();

        if (!cleanNama || cleanNama.length < 2) {
            showWarning('Nama lengkap minimal 2 karakter.');
            return;
        }
        if (cleanPhone && (!/^[0-9+\-\s()]{7,25}$/.test(cleanPhone))) {
            showWarning('Format nomor telepon tidak valid (7–25 digit).');
            return;
        }

        if (showPasswordSection && newPassword) {
            if (!currentPassword) {
                showWarning('Masukkan password saat ini untuk mengganti password.');
                return;
            }
            const pwCheck = validatePasswordStrength(newPassword, { isUpdate: true });
            if (!pwCheck.valid) {
                showWarning(pwCheck.message);
                return;
            }
            if (newPassword !== confirmPassword) {
                showWarning('Konfirmasi password baru tidak cocok.');
                return;
            }
        }

        setSaving(true);
        try {
            const payload = {
                nama: cleanNama,
                no_telepon: cleanPhone || null,
                avatar,
                ...(showPasswordSection && newPassword
                    ? {
                          current_password: currentPassword,
                          new_password: newPassword,
                          confirm_password: confirmPassword,
                      }
                    : {}),
            };

            const res = await apiClient.put('/api/auth/profile', payload);
            const updatedUser = res.data?.user;
            if (updatedUser) {
                setUser(updatedUser);
                setAuthSession({ user: updatedUser });
            }

            showSuccess(res.data?.message || 'Profil Anda berhasil diperbarui.');
            onClose?.();
        } catch (err) {
            notifyApiError(err, 'Gagal memperbarui profil Anda. Silakan coba kembali.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <form
                onSubmit={handleSubmit}
                className="bg-[#0e1626] border border-slate-700 rounded-xl p-5 sm:p-6 max-w-xl w-full space-y-5 my-8 shadow-2xl simpro-modal-enter"
            >
                <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                            Profil Saya
                        </div>
                        <h2 className="text-base font-bold text-white mt-0.5">
                            Edit Informasi Akun
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Perbarui nama, foto profil, nomor telepon, atau kata sandi akun Anda.
                        </p>
                    </div>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer disabled:opacity-50"
                        aria-label="Tutup modal profil"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Foto Profil */}
                <div className="flex flex-wrap items-center gap-4 bg-[#131c2e] border border-slate-800 rounded-xl p-4">
                    {avatar ? (
                        <img
                            src={avatar}
                            alt="Foto Profil"
                            className="w-16 h-16 rounded-xl object-cover border border-slate-600 shrink-0"
                        />
                    ) : (
                        <div className="w-16 h-16 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-lg font-bold text-blue-300 shrink-0">
                            {initials}
                        </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-2">
                        <div className="text-xs font-semibold text-white">
                            Foto Profil / Avatar
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 cursor-pointer transition">
                                <Camera className="w-3.5 h-3.5 text-blue-400" />
                                <span>Pilih Foto</span>
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={handleAvatarUpload}
                                    className="hidden"
                                />
                            </label>
                            {avatar && (
                                <button
                                    type="button"
                                    onClick={() => setAvatar(null)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs text-rose-300 cursor-pointer"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Hapus Foto</span>
                                </button>
                            )}
                        </div>
                        <p className="text-[11px] text-slate-400">
                            Format JPG, PNG, atau WebP (maks. 2 MB).
                        </p>
                    </div>
                </div>

                {/* Field Editable */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                        <label className="block text-xs text-slate-400 mb-1">
                            Nama Lengkap *
                        </label>
                        <div className="relative">
                            <User className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                required
                                value={nama}
                                onChange={(e) => setNama(e.target.value)}
                                placeholder="Nama lengkap Anda"
                                className="w-full bg-[#131c2e] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs text-slate-400 mb-1">
                            Nomor Telepon
                        </label>
                        <div className="relative">
                            <Phone className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="tel"
                                value={noTelepon}
                                onChange={(e) => setNoTelepon(e.target.value)}
                                placeholder="Contoh: 081234567890"
                                className="w-full bg-[#131c2e] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white"
                            />
                        </div>
                    </div>
                </div>

                {/* Field Read-Only Terproteksi */}
                <div className="bg-[#0b1220] border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        <span className="flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-slate-500" />
                            Informasi Terproteksi (Hanya Admin)
                        </span>
                        {loadingMe && <span className="text-blue-400">Menyinkronkan...</span>}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                            <span className="text-[11px] text-slate-500 flex items-center gap-1 mb-1">
                                <Mail className="w-3 h-3" /> Email Akun
                            </span>
                            <input
                                type="text"
                                disabled
                                readOnly
                                value={user?.email || '-'}
                                className="w-full bg-[#131c2e]/60 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-400 cursor-not-allowed"
                            />
                        </div>
                        <div>
                            <span className="text-[11px] text-slate-500 flex items-center gap-1 mb-1">
                                <Shield className="w-3 h-3" /> Role Sistem
                            </span>
                            <input
                                type="text"
                                disabled
                                readOnly
                                value={roleDisplay}
                                className="w-full bg-[#131c2e]/60 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-400 cursor-not-allowed"
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <span className="text-[11px] text-slate-500 flex items-center gap-1 mb-1">
                                <Building2 className="w-3 h-3" /> Posisi Pekerjaan
                            </span>
                            <input
                                type="text"
                                disabled
                                readOnly
                                value={posisiDisplay}
                                className="w-full bg-[#131c2e]/60 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-400 cursor-not-allowed"
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <span className="text-[11px] text-slate-500 block mb-1">
                                Hak Akses Proyek
                            </span>
                            {isSuperAdmin ? (
                                <div className="px-3 py-2 rounded-lg bg-[#131c2e]/60 border border-slate-800 text-xs text-amber-300">
                                    Otoritas Penuh Seluruh Sistem &amp; Proyek
                                </div>
                            ) : memberships.length === 0 ? (
                                <div className="px-3 py-2 rounded-lg bg-[#131c2e]/60 border border-slate-800 text-xs text-slate-400">
                                    Belum tergabung pada proyek aktif
                                </div>
                            ) : (
                                <div className="flex flex-wrap gap-1.5">
                                    {memberships.map((m) => (
                                        <span
                                            key={`${m.project_id}-${m.role_code}`}
                                            className="px-2.5 py-1 rounded-lg bg-[#131c2e] border border-slate-700 text-[11px] text-slate-200"
                                        >
                                            {m.nama_proyek} ({m.role_code})
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Ganti Password Opsional */}
                <div className="border border-slate-800 rounded-xl p-3.5 space-y-3 bg-[#131c2e]/60">
                    <button
                        type="button"
                        onClick={() => setShowPasswordSection((v) => !v)}
                        className="w-full flex items-center justify-between text-xs font-semibold text-slate-200 cursor-pointer"
                    >
                        <span className="flex items-center gap-2">
                            <KeyRound className="w-4 h-4 text-amber-400" />
                            <span>Ubah Password Akun (Opsional)</span>
                        </span>
                        <span className="text-[11px] text-blue-400">
                            {showPasswordSection ? 'Tutup' : 'Ganti Password'}
                        </span>
                    </button>

                    {showPasswordSection && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                            <div>
                                <label className="block text-[11px] text-slate-400 mb-1">
                                    Password Saat Ini *
                                </label>
                                <input
                                    type="password"
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    placeholder="Password lama"
                                    className="w-full bg-[#0e1626] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] text-slate-400 mb-1">
                                    Password Baru *
                                </label>
                                <input
                                    type="password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="Min. 6 karakter (huruf & angka)"
                                    className="w-full bg-[#0e1626] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] text-slate-400 mb-1">
                                    Konfirmasi Password *
                                </label>
                                <input
                                    type="password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="Ulangi password baru"
                                    className="w-full bg-[#0e1626] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                                />
                            </div>
                        </div>
                    )}
                </div>

                <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-800">
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
                    >
                        Batal
                    </button>
                    <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                    >
                        <Save className="w-3.5 h-3.5" />
                        <span>{saving ? 'Menyimpan...' : 'Simpan Profil'}</span>
                    </button>
                </div>
            </form>
        </div>
    );
}
