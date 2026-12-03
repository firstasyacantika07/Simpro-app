import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Building2,
    MapPin,
    ArrowRight,
    Plus,
    LogOut,
    Shield,
    Loader2,
} from 'lucide-react';
import apiClient, { logoutRequest } from '../api/axiosClient';
import RoleBadge from '../components/workspace/RoleBadge';
import { normalizeWorkspaceRole } from '../context/ProjectWorkspaceContext';

export default function GlobalPortalPage({ currentUser }) {
    const navigate = useNavigate();
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState({
        nama_proyek: '',
        lokasi: '',
        tanggal_mulai: '',
        target_selesai: '',
    });

    const isSuperAdmin = String(currentUser?.role || '').toLowerCase() === 'superadmin';
    const isPm =
        isSuperAdmin ||
        normalizeWorkspaceRole(currentUser?.posisi || currentUser?.role) === 'pm';

    const loadProjects = async () => {
        setLoading(true);
        try {
            const res = await apiClient.get('/api/proyek');
            setProjects(Array.isArray(res.data) ? res.data : res.data?.data || []);
        } catch (err) {
            console.error('Gagal memuat daftar proyek:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadProjects();
    }, []);

    const handleCreateProject = async (e) => {
        e.preventDefault();
        if (!form.nama_proyek.trim() || !form.lokasi.trim()) return;
        setCreating(true);
        try {
            const res = await apiClient.post('/api/proyek', form);
            setShowCreateModal(false);
            setForm({ nama_proyek: '', lokasi: '', tanggal_mulai: '', target_selesai: '' });
            if (res.data?.id) {
                navigate(`/projects/${res.data.id}/overview`);
            } else {
                await loadProjects();
            }
        } catch (err) {
            alert(err?.response?.data?.message || 'Gagal membuat proyek baru.');
        } finally {
            setCreating(false);
        }
    };

    const handleLogout = async () => {
        await logoutRequest();
        navigate('/login', { replace: true });
    };

    return (
        <div className="min-h-screen bg-[#070c16] text-slate-100 p-4 sm:p-8 text-left">
            <div className="max-w-6xl mx-auto space-y-6">
                {/* Top Bar */}
                <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-600/20">
                            <Building2 className="w-6 h-6" />
                        </div>
                        <div>
                            <div className="text-xs font-bold uppercase tracking-wider text-blue-400">
                                SIMPRO ERP · Global Portal
                            </div>
                            <h1 className="text-xl font-bold text-white">
                                Selamat Datang, {currentUser?.nama || 'Pengguna'}
                            </h1>
                            <p className="text-xs text-slate-400">
                                Pilih proyek untuk membuka Project Workspace sesuai peran Anda.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        {isSuperAdmin && (
                            <Link
                                to="/admin"
                                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-300 text-xs font-semibold transition"
                            >
                                <Shield className="w-4 h-4" />
                                <span>Panel SuperAdmin</span>
                            </Link>
                        )}
                        {isPm && (
                            <button
                                type="button"
                                onClick={() => setShowCreateModal(true)}
                                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                                <span>Proyek Baru</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleLogout}
                            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 text-xs font-medium transition cursor-pointer"
                        >
                            <LogOut className="w-4 h-4" />
                            <span>Logout</span>
                        </button>
                    </div>
                </div>

                {/* Daftar Proyek */}
                {loading ? (
                    <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                        <Loader2 className="w-7 h-7 text-blue-500 animate-spin" />
                        <span>Memuat daftar proyek Anda...</span>
                    </div>
                ) : projects.length === 0 ? (
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-10 text-center space-y-3">
                        <h2 className="text-base font-bold text-white">
                            Belum Ada Proyek Terdaftar
                        </h2>
                        <p className="text-xs text-slate-400 max-w-md mx-auto">
                            Anda belum tergabung dalam proyek aktif. Hubungi Project Manager untuk mendapatkan undangan proyek.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        {projects.map((p) => {
                            const roleLabel =
                                p.role_di_proyek ||
                                (isSuperAdmin ? 'SuperAdmin' : currentUser?.posisi || 'Staff Proyek');
                            const rKey = normalizeWorkspaceRole(roleLabel);
                            const prog = Number(p.persentase_progres || 0);

                            return (
                                <div
                                    key={p.id}
                                    className="bg-[#0e1626] border border-slate-800 hover:border-blue-500/40 rounded-2xl p-5 flex flex-col justify-between gap-4 transition"
                                >
                                    <div className="space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <RoleBadge roleCode={roleLabel} roleKey={rKey} />
                                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300">
                                                {p.status || 'Berjalan'}
                                            </span>
                                        </div>

                                        <div>
                                            <h2 className="text-base font-bold text-white line-clamp-2">
                                                {p.nama_proyek}
                                            </h2>
                                            <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-1">
                                                <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                                <span className="truncate">{p.lokasi || '-'}</span>
                                            </div>
                                        </div>

                                        <div className="space-y-1">
                                            <div className="flex justify-between text-xs">
                                                <span className="text-slate-400">Realisasi Fisik</span>
                                                <span className="font-bold text-emerald-400">
                                                    {prog}%
                                                </span>
                                            </div>
                                            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                                                <div
                                                    className="h-full bg-gradient-to-r from-blue-500 to-emerald-400 rounded-full"
                                                    style={{ width: `${Math.min(Math.max(prog, 0), 100)}%` }}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <Link
                                        to={`/projects/${p.id}/overview`}
                                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition"
                                    >
                                        <span>Masuk Workspace</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </Link>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Modal Tambah Proyek (PM / SuperAdmin) */}
                {showCreateModal && (
                    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
                        <form
                            onSubmit={handleCreateProject}
                            className="bg-[#0e1626] border border-slate-700 rounded-2xl p-6 max-w-md w-full space-y-4"
                        >
                            <h2 className="text-base font-bold text-white">Tambah Proyek Baru</h2>
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                    Nama Proyek *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={form.nama_proyek}
                                    onChange={(e) =>
                                        setForm((prev) => ({ ...prev, nama_proyek: e.target.value }))
                                    }
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Lokasi *</label>
                                <input
                                    type="text"
                                    required
                                    value={form.lokasi}
                                    onChange={(e) =>
                                        setForm((prev) => ({ ...prev, lokasi: e.target.value }))
                                    }
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Tanggal Mulai
                                    </label>
                                    <input
                                        type="date"
                                        value={form.tanggal_mulai}
                                        onChange={(e) =>
                                            setForm((prev) => ({
                                                ...prev,
                                                tanggal_mulai: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Target Selesai
                                    </label>
                                    <input
                                        type="date"
                                        value={form.target_selesai}
                                        onChange={(e) =>
                                            setForm((prev) => ({
                                                ...prev,
                                                target_selesai: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setShowCreateModal(false)}
                                    className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-300 cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={creating}
                                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                                >
                                    {creating ? 'Menyimpan...' : 'Simpan & Buka'}
                                </button>
                            </div>
                        </form>
                    </div>
                )}
            </div>
        </div>
    );
}