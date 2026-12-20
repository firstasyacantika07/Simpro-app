import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    Building2,
    Plus,
    Search,
    Edit3,
    Trash2,
    Eye,
    RotateCcw,
    Calendar,
    MapPin,
    Users,
    Layers,
    Package,
    ClipboardCheck,
    X,
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    AlertTriangle,
    RefreshCw,
    MoreHorizontal,
    UserCheck,
    ArrowUpDown,
} from 'lucide-react';
import apiClient from '../../api/axiosClient';
import { useToast } from '../../context/toastContext';
import { formatDateId } from '../../utils/formatters';

const PROJECT_STATUSES = ['Perencanaan', 'Berjalan', 'Selesai', 'Tertunda'];

function getStatusBadgeClass(status, isArchived) {
    if (isArchived) {
        return 'bg-slate-700/60 text-slate-300 border-slate-600/60';
    }
    const clean = String(status || '').toLowerCase();
    if (clean === 'berjalan' || clean === 'aktif') {
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    }
    if (clean === 'selesai') {
        return 'bg-blue-500/15 text-blue-300 border-blue-500/30';
    }
    if (clean === 'tertunda') {
        return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    }
    return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
}

function getProgressBarClass(status, isArchived) {
    if (isArchived) return 'bg-slate-600';
    const clean = String(status || '').toLowerCase();
    if (clean === 'selesai') return 'bg-gradient-to-r from-blue-500 to-cyan-400';
    if (clean === 'tertunda') return 'bg-gradient-to-r from-rose-500 to-amber-400';
    if (clean === 'berjalan' || clean === 'aktif') {
        return 'bg-gradient-to-r from-emerald-500 to-teal-400';
    }
    return 'bg-gradient-to-r from-amber-500 to-blue-400';
}

function formatProjectCode(proj) {
    if (proj?.kode_proyek && String(proj.kode_proyek).trim() !== '') {
        return String(proj.kode_proyek).trim();
    }
    return `PRJ-${String(proj?.id || 0).padStart(3, '0')}`;
}

function createEmptyProjectForm() {
    return {
        nama_proyek: '',
        lokasi: '',
        tanggal_mulai: '',
        target_selesai: '',
        status: 'Perencanaan',
        gambar: '',
    };
}

export default function PmProjectCrudPanel({
    activeProjectId = null,
    onSelectProject = null,
    onOpenWorkspace = null,
    onProjectsChanged = null,
}) {
    const { showSuccess, showWarning, notifyApiError } = useToast();

    const [projects, setProjects] = useState([]);
    const [locations, setLocations] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [lokasiFilter, setLokasiFilter] = useState('ALL');
    const [sortBy, setSortBy] = useState('newest');
    const [page, setPage] = useState(1);
    const [pagination, setPagination] = useState({
        total: 0,
        page: 1,
        limit: 9,
        total_pages: 1,
    });
    const [openMenuId, setOpenMenuId] = useState(null);
    const menuContainerRef = useRef(null);

    // Modal Create / Edit
    const [formModalOpen, setFormModalOpen] = useState(false);
    const [formMode, setFormMode] = useState('create');
    const [editingProject, setEditingProject] = useState(null);
    const [formData, setFormData] = useState(() => createEmptyProjectForm());
    const [saving, setSaving] = useState(false);

    // Modal Detail
    const [detailProject, setDetailProject] = useState(null);

    // Modal Konfirmasi Hapus / Arsip
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [restoringId, setRestoringId] = useState(null);

    const loadProjects = useCallback(
        async (signal) => {
            setLoading(true);
            try {
                const params = new URLSearchParams();
                params.set('paginated', '1');
                params.set('page', String(page));
                params.set('limit', '9');
                if (statusFilter === 'Arsip' || statusFilter === 'ALL_WITH_ARCHIVE') {
                    params.set('include_archived', '1');
                }
                if (statusFilter !== 'ALL' && statusFilter !== 'ALL_WITH_ARCHIVE') {
                    params.set('status', statusFilter);
                }
                if (lokasiFilter && lokasiFilter !== 'ALL') {
                    params.set('lokasi', lokasiFilter);
                }
                if (sortBy) {
                    params.set('sort', sortBy);
                }
                if (searchQuery.trim()) {
                    params.set('q', searchQuery.trim());
                }

                const res = await apiClient.get(
                    `/api/proyek?${params.toString()}`,
                    signal ? { signal } : undefined
                );
                if (signal?.aborted) return;
            const list = Array.isArray(res.data?.data)
                ? res.data.data
                : Array.isArray(res.data)
                  ? res.data
                  : [];
            setProjects(list);
            if (Array.isArray(res.data?.locations)) {
                setLocations(res.data.locations);
            } else {
                const derived = Array.from(
                    new Set(list.map((p) => String(p.lokasi || '').trim()).filter(Boolean))
                );
                setLocations(derived);
            }
            if (res.data?.pagination) {
                setPagination(res.data.pagination);
            } else {
                setPagination({
                    total: list.length,
                    page: 1,
                    limit: 9,
                    total_pages: 1,
                });
            }
        } catch (err) {
            if (signal?.aborted || err?.code === 'ERR_CANCELED') return;
            notifyApiError(err, 'Gagal memuat daftar proyek.', { replaceKey: 'pm-projects-load' });
        } finally {
            if (!signal?.aborted) {
                setLoading(false);
            }
        }
    }, [page, statusFilter, lokasiFilter, sortBy, searchQuery, notifyApiError]);

    useEffect(() => {
        const controller = new AbortController();
        const timer = setTimeout(() => {
            loadProjects(controller.signal);
        }, 200);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [loadProjects]);

    useEffect(() => {
        if (!openMenuId) return undefined;
        const handleOutside = (e) => {
            if (menuContainerRef.current && !menuContainerRef.current.contains(e.target)) {
                setOpenMenuId(null);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [openMenuId]);

    useEffect(() => {
        if (!formModalOpen && !detailProject && !deleteTarget) return undefined;
        const onKeyDown = (e) => {
            if (e.key !== 'Escape') return;
            if (deleteTarget && !deleting) {
                setDeleteTarget(null);
                return;
            }
            if (formModalOpen && !saving) {
                setFormModalOpen(false);
                return;
            }
            if (detailProject) {
                setDetailProject(null);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [formModalOpen, detailProject, deleteTarget, saving, deleting]);

    const openCreateModal = () => {
        setFormMode('create');
        setEditingProject(null);
        setFormData(createEmptyProjectForm());
        setFormModalOpen(true);
    };

    const openEditModal = (proj) => {
        setFormMode('edit');
        setEditingProject(proj);
        setFormData({
            nama_proyek: proj.nama_proyek || '',
            lokasi: proj.lokasi || '',
            tanggal_mulai: proj.tanggal_mulai ? String(proj.tanggal_mulai).slice(0, 10) : '',
            target_selesai: proj.target_selesai ? String(proj.target_selesai).slice(0, 10) : '',
            status: proj.status || 'Perencanaan',
            gambar: proj.gambar || '',
        });
        setFormModalOpen(true);
    };

    const handleImageUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            showWarning('File banner harus berupa gambar (JPG, PNG, WebP).');
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            showWarning('Ukuran gambar banner maksimal 2 MB agar penyimpanan tetap cepat.');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            setFormData((prev) => ({ ...prev, gambar: String(reader.result || '') }));
        };
        reader.readAsDataURL(file);
    };

    const handleSubmitProject = async (e) => {
        e.preventDefault();
        if (saving) return;

        const cleanName = formData.nama_proyek.trim();
        const cleanLokasi = formData.lokasi.trim();
        if (!cleanName || !cleanLokasi) {
            showWarning('Nama proyek dan lokasi wajib diisi.');
            return;
        }
        if (
            formData.tanggal_mulai &&
            formData.target_selesai &&
            formData.tanggal_mulai > formData.target_selesai
        ) {
            showWarning('Target selesai tidak boleh lebih awal dari tanggal mulai.');
            return;
        }

        setSaving(true);
        try {
            const payload = {
                nama_proyek: cleanName,
                lokasi: cleanLokasi,
                tanggal_mulai: formData.tanggal_mulai || null,
                target_selesai: formData.target_selesai || null,
                status: formData.status || 'Perencanaan',
                ...(formData.gambar ? { gambar: formData.gambar } : {}),
            };

            let createdId = null;
            if (formMode === 'edit' && editingProject?.id) {
                await apiClient.put(`/api/proyek/${editingProject.id}`, payload);
                showSuccess(`Proyek "${cleanName}" berhasil diperbarui.`);
            } else {
                const res = await apiClient.post('/api/proyek', payload);
                createdId = res.data?.id || res.data?.data?.id || null;
                showSuccess(`Proyek "${cleanName}" berhasil ditambahkan.`);
            }

            setFormModalOpen(false);
            await loadProjects();
            await onProjectsChanged?.({
                action: formMode,
                projectId: editingProject?.id || createdId,
            });
        } catch (err) {
            notifyApiError(
                err,
                formMode === 'edit'
                    ? 'Gagal memperbarui data proyek.'
                    : 'Gagal menambahkan proyek baru.'
            );
        } finally {
            setSaving(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget || deleting) return;
        setDeleting(true);
        try {
            const res = await apiClient.delete(`/api/proyek/${deleteTarget.id}`);
            showSuccess(
                res.data?.message ||
                    `Proyek "${deleteTarget.nama_proyek}" berhasil diarsipkan.`
            );
            const removedId = deleteTarget.id;
            setDeleteTarget(null);
            if (detailProject?.id === removedId) {
                setDetailProject(null);
            }
            await loadProjects();
            await onProjectsChanged?.({ action: 'delete', projectId: removedId });
        } catch (err) {
            notifyApiError(err, 'Gagal menghapus atau mengarsipkan proyek.');
        } finally {
            setDeleting(false);
        }
    };

    const handleRestoreProject = async (proj) => {
        if (!proj?.id || restoringId) return;
        setRestoringId(proj.id);
        try {
            const res = await apiClient.patch(`/api/proyek/${proj.id}/restore`);
            showSuccess(res.data?.message || `Proyek "${proj.nama_proyek}" dipulihkan.`);
            await loadProjects();
            await onProjectsChanged?.({ action: 'restore', projectId: proj.id });
        } catch (err) {
            notifyApiError(err, 'Gagal memulihkan proyek.');
        } finally {
            setRestoringId(null);
        }
    };

    return (
        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
            {/* Header & Toolbar */}
            <div className="p-4 sm:p-5 border-b border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-lg bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                            <Building2 className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-white">
                                Manajemen Proyek Project Manager ({pagination.total})
                            </h2>
                            <p className="text-xs text-slate-400">
                                Tambah, lihat detail, perbarui informasi, atau arsipkan proyek yang Anda kelola.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => loadProjects()}
                            disabled={loading}
                            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer disabled:opacity-50"
                            title="Muat ulang daftar proyek"
                        >
                            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer transition"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Tambah Proyek</span>
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                    <div className="lg:col-span-5 relative">
                        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => {
                                setSearchQuery(e.target.value);
                                setPage(1);
                            }}
                            placeholder="Cari nama proyek, kode (PRJ-...), atau lokasi..."
                            className="w-full bg-[#131c2e] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500"
                        />
                    </div>

                    <div className="lg:col-span-2">
                        <select
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value);
                                setPage(1);
                            }}
                            aria-label="Filter status proyek"
                            className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                        >
                            <option value="ALL">Semua Proyek Aktif</option>
                            {PROJECT_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                    Status: {st}
                                </option>
                            ))}
                            <option value="Arsip">Proyek Diarsipkan</option>
                        </select>
                    </div>

                    <div className="lg:col-span-3">
                        <select
                            value={lokasiFilter}
                            onChange={(e) => {
                                setLokasiFilter(e.target.value);
                                setPage(1);
                            }}
                            aria-label="Filter lokasi proyek"
                            className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                        >
                            <option value="ALL">Semua Lokasi</option>
                            {locations.map((loc) => (
                                <option key={loc} value={loc}>
                                    {loc}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="lg:col-span-2 relative">
                        <ArrowUpDown className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                            value={sortBy}
                            onChange={(e) => {
                                setSortBy(e.target.value);
                                setPage(1);
                            }}
                            aria-label="Urutkan proyek"
                            className="w-full bg-[#131c2e] border border-slate-700 rounded-lg pl-8 pr-3 py-2 text-xs text-white"
                        >
                            <option value="newest">Terbaru</option>
                            <option value="start_desc">Mulai Terbaru</option>
                            <option value="target_asc">Target Terdekat</option>
                            <option value="name_asc">Nama A–Z</option>
                            <option value="name_desc">Nama Z–A</option>
                            <option value="progress_desc">Progress Tertinggi</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Grid Card Satuan Daftar Proyek */}
            <div className="p-4 sm:p-5">
                {projects.length === 0 ? (
                    <div className="bg-[#0b1220] border border-slate-800 rounded-xl p-10 text-center space-y-3">
                        <div className="w-12 h-12 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-slate-400 mx-auto">
                            <Building2 className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-white">
                                {loading ? 'Memuat daftar proyek...' : 'Belum Ada Proyek Ditemukan'}
                            </h3>
                            <p className="text-xs text-slate-400 max-w-md mx-auto">
                                {loading
                                    ? 'Sedang mengambil data proyek terbaru dari server.'
                                    : searchQuery || statusFilter !== 'ALL' || lokasiFilter !== 'ALL'
                                      ? 'Tidak ada proyek yang sesuai filter pencarian saat ini. Ubah filter atau buat proyek baru.'
                                      : 'Anda belum memiliki proyek aktif. Klik "Tambah Proyek" untuk memulai proyek baru.'}
                            </p>
                        </div>
                        {!loading && (
                            <div className="pt-1 flex justify-center gap-2">
                                {(searchQuery || statusFilter !== 'ALL' || lokasiFilter !== 'ALL') && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearchQuery('');
                                            setStatusFilter('ALL');
                                            setLokasiFilter('ALL');
                                            setPage(1);
                                        }}
                                        className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                                    >
                                        Reset Filter
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={openCreateModal}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Tambah Proyek</span>
                                </button>
                            </div>
                        )}
                    </div>
                ) : (
                    <div
                        ref={menuContainerRef}
                        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5"
                    >
                        {projects.map((p) => {
                            const isArchived =
                                Boolean(p.deleted_at) || Number(p.is_archived || 0) === 1;
                            const isCurrentActive =
                                activeProjectId && Number(p.id) === Number(activeProjectId);
                            const prog = Math.min(Math.max(Number(p.persentase_progres || 0), 0), 100);
                            const projectCode = formatProjectCode(p);
                            const menuOpen = openMenuId === p.id;

                            return (
                                <article
                                    key={p.id}
                                    className={`relative bg-[#111a2e] border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/30 ${
                                        isCurrentActive
                                            ? 'border-blue-500/60 ring-1 ring-blue-500/20'
                                            : isArchived
                                              ? 'border-slate-800/80 opacity-85 hover:border-slate-700'
                                              : 'border-slate-800 hover:border-blue-500/45'
                                    }`}
                                >
                                    <div className="space-y-3.5">
                                        {/* Baris Tag & Badge Status */}
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                <span
                                                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                                                        isArchived
                                                            ? 'bg-slate-800/80 text-slate-400 border-slate-700'
                                                            : 'bg-blue-500/10 text-blue-400 border-blue-500/25'
                                                    }`}
                                                >
                                                    {isArchived ? 'PROYEK DIARSIPKAN' : 'PROYEK AKTIF'}
                                                </span>
                                                <span className="text-[11px] font-mono text-slate-400 truncate">
                                                    {projectCode}
                                                </span>
                                            </div>

                                            <span
                                                className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${getStatusBadgeClass(
                                                    p.status,
                                                    isArchived
                                                )}`}
                                            >
                                                {isArchived ? 'Diarsipkan' : p.status || 'Perencanaan'}
                                            </span>
                                        </div>

                                        {/* Judul, Lokasi, dan PM */}
                                        <div className="space-y-1.5">
                                            <h3 className="text-base font-bold text-white leading-snug line-clamp-2">
                                                {p.nama_proyek}
                                            </h3>
                                            <div className="text-xs text-slate-400 flex items-center gap-1.5">
                                                <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                                <span className="truncate">
                                                    Lokasi: {p.lokasi || '-'}
                                                </span>
                                            </div>
                                            {p.pm_nama && (
                                                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                                                    <UserCheck className="w-3.5 h-3.5 text-cyan-400/80 shrink-0" />
                                                    <span className="truncate">
                                                        PM: <strong className="text-slate-200 font-medium">{p.pm_nama}</strong>
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        {/* Progress Bar */}
                                        <div className="bg-[#0b1220] border border-slate-800/90 rounded-lg p-3 space-y-1.5">
                                            <div className="flex items-center justify-between text-xs">
                                                <span className="text-slate-400 font-medium">
                                                    Progress Proyek
                                                </span>
                                                <span className="font-bold text-emerald-400 tabular-nums">
                                                    {prog}%
                                                </span>
                                            </div>
                                            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full transition-all duration-300 ${getProgressBarClass(
                                                        p.status,
                                                        isArchived
                                                    )}`}
                                                    style={{ width: `${prog}%` }}
                                                />
                                            </div>
                                        </div>

                                        {/* Jadwal Mulai & Target + Ringkasan Data */}
                                        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
                                            <div className="bg-[#0b1220]/70 border border-slate-800/70 rounded-lg px-2.5 py-2">
                                                <span className="text-slate-500 block">Mulai</span>
                                                <span className="text-slate-200 font-medium">
                                                    {p.tanggal_mulai
                                                        ? formatDateId(p.tanggal_mulai)
                                                        : 'Belum ditentukan'}
                                                </span>
                                            </div>
                                            <div className="bg-[#0b1220]/70 border border-slate-800/70 rounded-lg px-2.5 py-2">
                                                <span className="text-slate-500 block">Target</span>
                                                <span className="text-slate-200 font-medium">
                                                    {p.target_selesai
                                                        ? formatDateId(p.target_selesai)
                                                        : 'Belum ditentukan'}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                                            <span>
                                                {p.total_bangunan ?? 0} zona · {p.total_anggota ?? 0} anggota
                                            </span>
                                            <span>
                                                {p.total_mos ?? 0} MOS · {p.total_progress ?? 0} laporan
                                            </span>
                                        </div>
                                    </div>

                                    {/* Footer Aksi Card */}
                                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                                        {!isArchived ? (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (onOpenWorkspace) {
                                                        onOpenWorkspace(p);
                                                    } else if (onSelectProject) {
                                                        onSelectProject(p);
                                                    } else {
                                                        setDetailProject(p);
                                                    }
                                                }}
                                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer transition"
                                            >
                                                <ExternalLink className="w-3.5 h-3.5" />
                                                <span>Lihat Detail</span>
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                disabled={restoringId === p.id}
                                                onClick={() => handleRestoreProject(p)}
                                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
                                            >
                                                <RotateCcw className="w-3.5 h-3.5" />
                                                <span>
                                                    {restoringId === p.id
                                                        ? 'Memulihkan...'
                                                        : 'Pulihkan Proyek'}
                                                </span>
                                            </button>
                                        )}

                                        <div className="relative">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setOpenMenuId((prev) =>
                                                        prev === p.id ? null : p.id
                                                    )
                                                }
                                                aria-label={`Menu aksi ${p.nama_proyek}`}
                                                aria-expanded={menuOpen}
                                                className="inline-flex items-center justify-center p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer transition"
                                            >
                                                <MoreHorizontal className="w-4 h-4" />
                                            </button>

                                            {menuOpen && (
                                                <div className="absolute right-0 bottom-full mb-1.5 w-48 z-30 bg-[#0b1220] border border-slate-700 rounded-xl shadow-2xl shadow-black/60 py-1.5 text-xs">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setOpenMenuId(null);
                                                            setDetailProject(p);
                                                        }}
                                                        className="w-full text-left px-3.5 py-2 flex items-center gap-2 text-slate-200 hover:bg-slate-800 cursor-pointer"
                                                    >
                                                        <Eye className="w-3.5 h-3.5 text-cyan-400" />
                                                        <span>Ringkasan Proyek</span>
                                                    </button>

                                                    {!isArchived && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setOpenMenuId(null);
                                                                    openEditModal(p);
                                                                }}
                                                                className="w-full text-left px-3.5 py-2 flex items-center gap-2 text-slate-200 hover:bg-slate-800 cursor-pointer"
                                                            >
                                                                <Edit3 className="w-3.5 h-3.5 text-blue-400" />
                                                                <span>Edit Proyek</span>
                                                            </button>
                                                            <div className="my-1 border-t border-slate-800" />
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setOpenMenuId(null);
                                                                    setDeleteTarget(p);
                                                                }}
                                                                className="w-full text-left px-3.5 py-2 flex items-center gap-2 text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                                <span>Arsipkan / Hapus</span>
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Pagination */}
            {pagination.total_pages > 1 && (
                <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                    <span>
                        Halaman <strong className="text-white">{pagination.page}</strong> dari{' '}
                        <strong className="text-white">{pagination.total_pages}</strong> ({pagination.total}{' '}
                        proyek)
                    </span>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            disabled={page <= 1}
                            onClick={() => setPage((p) => Math.max(p - 1, 1))}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 cursor-pointer"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            disabled={page >= pagination.total_pages}
                            onClick={() => setPage((p) => Math.min(p + 1, pagination.total_pages))}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 cursor-pointer"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}

            {/* Modal Tambah / Edit Proyek via Portal */}
            {formModalOpen &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        role="dialog"
                        aria-modal="true"
                        onClick={() => !saving && setFormModalOpen(false)}
                        className="fixed inset-0 z-[9990] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    >
                        <form
                            onClick={(e) => e.stopPropagation()}
                            onSubmit={handleSubmitProject}
                            className="simpro-modal-enter bg-[#0e1626] border border-slate-700 rounded-xl p-5 sm:p-6 max-w-lg w-full space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
                        >
                            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                                <div>
                                    <h3 className="text-base font-bold text-white">
                                        {formMode === 'edit' ? 'Edit Informasi Proyek' : 'Tambah Proyek Baru'}
                                    </h3>
                                    <p className="text-xs text-slate-400 mt-0.5">
                                        {formMode === 'edit'
                                            ? 'Perbarui identitas, jadwal, atau status proyek.'
                                            : 'Proyek baru akan langsung siap digunakan untuk anggota, MOS, dan progres.'}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => setFormModalOpen(false)}
                                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                    Nama Proyek *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.nama_proyek}
                                    onChange={(e) =>
                                        setFormData((p) => ({ ...p, nama_proyek: e.target.value }))
                                    }
                                    placeholder="Contoh: Pembangunan Gedung Serbaguna"
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-white"
                                />
                            </div>

                            <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                    Lokasi Site *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.lokasi}
                                    onChange={(e) =>
                                        setFormData((p) => ({ ...p, lokasi: e.target.value }))
                                    }
                                    placeholder="Contoh: Surabaya, Jawa Timur"
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-white"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Tanggal Mulai
                                    </label>
                                    <input
                                        type="date"
                                        value={formData.tanggal_mulai}
                                        onChange={(e) =>
                                            setFormData((p) => ({
                                                ...p,
                                                tanggal_mulai: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Target Selesai
                                    </label>
                                    <input
                                        type="date"
                                        value={formData.target_selesai}
                                        onChange={(e) =>
                                            setFormData((p) => ({
                                                ...p,
                                                target_selesai: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Status Proyek
                                    </label>
                                    <select
                                        value={formData.status}
                                        onChange={(e) =>
                                            setFormData((p) => ({ ...p, status: e.target.value }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                                    >
                                        {PROJECT_STATUSES.map((st) => (
                                            <option key={st} value={st}>
                                                {st}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                    Foto / Banner Proyek (Opsional)
                                </label>
                                <input
                                    type="file"
                                    accept="image/*"
                                    onChange={handleImageUpload}
                                    className="w-full text-xs text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 cursor-pointer"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => setFormModalOpen(false)}
                                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                                >
                                    {saving
                                        ? 'Menyimpan...'
                                        : formMode === 'edit'
                                          ? 'Simpan Perubahan'
                                          : 'Simpan Proyek'}
                                </button>
                            </div>
                        </form>
                    </div>,
                    document.body
                )}

            {/* Modal Detail Proyek via Portal */}
            {detailProject &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        role="dialog"
                        aria-modal="true"
                        onClick={() => setDetailProject(null)}
                        className="fixed inset-0 z-[9990] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    >
                        <div
                            onClick={(e) => e.stopPropagation()}
                            className="simpro-modal-enter bg-[#0e1626] border border-slate-700 rounded-xl p-5 sm:p-6 max-w-xl w-full space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
                        >
                            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                                <div>
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                                        {formatProjectCode(detailProject)} · Detail Proyek
                                    </div>
                                    <h3 className="text-base font-bold text-white mt-0.5">
                                        {detailProject.nama_proyek}
                                    </h3>
                                    <div className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                                        <MapPin className="w-3.5 h-3.5 text-slate-500" />
                                        <span>{detailProject.lokasi || '-'}</span>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setDetailProject(null)}
                                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                <div className="bg-[#131c2e] border border-slate-800 rounded-lg p-3">
                                    <span className="text-slate-400 flex items-center gap-1">
                                        <Layers className="w-3.5 h-3.5 text-blue-400" /> Zona
                                    </span>
                                    <div className="text-base font-bold text-white mt-1 tabular-nums">
                                        {detailProject.total_bangunan ?? 0}
                                    </div>
                                </div>
                                <div className="bg-[#131c2e] border border-slate-800 rounded-lg p-3">
                                    <span className="text-slate-400 flex items-center gap-1">
                                        <Users className="w-3.5 h-3.5 text-purple-400" /> Anggota
                                    </span>
                                    <div className="text-base font-bold text-white mt-1 tabular-nums">
                                        {detailProject.total_anggota ?? 0}
                                    </div>
                                </div>
                                <div className="bg-[#131c2e] border border-slate-800 rounded-lg p-3">
                                    <span className="text-slate-400 flex items-center gap-1">
                                        <Package className="w-3.5 h-3.5 text-cyan-400" /> Data MOS
                                    </span>
                                    <div className="text-base font-bold text-white mt-1 tabular-nums">
                                        {detailProject.total_mos ?? 0}
                                    </div>
                                </div>
                                <div className="bg-[#131c2e] border border-slate-800 rounded-lg p-3">
                                    <span className="text-slate-400 flex items-center gap-1">
                                        <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" /> Progres
                                    </span>
                                    <div className="text-base font-bold text-emerald-400 mt-1 tabular-nums">
                                        {Number(detailProject.persentase_progres || 0)}%
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                <div className="bg-[#131c2e] border border-slate-800 rounded-lg p-3">
                                    <span className="text-slate-400 flex items-center gap-1">
                                        <Calendar className="w-3.5 h-3.5" /> Tanggal Mulai
                                    </span>
                                    <div className="font-semibold text-white mt-1">
                                        {detailProject.tanggal_mulai
                                            ? formatDateId(detailProject.tanggal_mulai)
                                            : 'Belum ditentukan'}
                                    </div>
                                </div>
                                <div className="bg-[#131c2e] border border-slate-800 rounded-lg p-3">
                                    <span className="text-slate-400 flex items-center gap-1">
                                        <Calendar className="w-3.5 h-3.5" /> Target Selesai
                                    </span>
                                    <div className="font-semibold text-white mt-1">
                                        {detailProject.target_selesai
                                            ? formatDateId(detailProject.target_selesai)
                                            : 'Belum ditentukan'}
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-800">
                                <button
                                    type="button"
                                    onClick={() => setDetailProject(null)}
                                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
                                >
                                    Tutup
                                </button>
                                {!detailProject.deleted_at &&
                                    Number(detailProject.is_archived || 0) === 0 && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const target = detailProject;
                                                    setDetailProject(null);
                                                    openEditModal(target);
                                                }}
                                                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-blue-300 cursor-pointer"
                                            >
                                                Edit Proyek
                                            </button>
                                            {(onOpenWorkspace || onSelectProject) && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const target = detailProject;
                                                        setDetailProject(null);
                                                        if (onOpenWorkspace) {
                                                            onOpenWorkspace(target);
                                                        } else {
                                                            onSelectProject?.(target);
                                                        }
                                                    }}
                                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                    <span>Buka Workspace Proyek</span>
                                                </button>
                                            )}
                                        </>
                                    )}
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

            {/* Modal Konfirmasi Soft Delete / Arsip Proyek via Portal */}
            {deleteTarget &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        role="dialog"
                        aria-modal="true"
                        onClick={() => !deleting && setDeleteTarget(null)}
                        className="fixed inset-0 z-[9995] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    >
                        <div
                            onClick={(e) => e.stopPropagation()}
                            className="simpro-modal-enter bg-[#0e1626] border border-slate-700 rounded-xl p-5 sm:p-6 max-w-md w-full space-y-4 shadow-2xl"
                        >
                            <div className="flex items-start gap-3">
                                <div className="w-10 h-10 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300 shrink-0">
                                    <AlertTriangle className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-white">
                                        Arsipkan / Nonaktifkan Proyek?
                                    </h3>
                                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                                        Proyek{' '}
                                        <strong className="text-white">
                                            &ldquo;{deleteTarget.nama_proyek}&rdquo;
                                        </strong>{' '}
                                        akan dinonaktifkan dari daftar aktif. Seluruh data MOS, laporan progres harian, zona bangunan, dan keanggotaan tetap tersimpan aman dan tidak akan terhapus.
                                    </p>
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                                <button
                                    type="button"
                                    disabled={deleting}
                                    onClick={() => setDeleteTarget(null)}
                                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    disabled={deleting}
                                    onClick={handleConfirmDelete}
                                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                                >
                                    {deleting ? 'Mengarsipkan...' : 'Ya, Arsipkan Proyek'}
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
}
