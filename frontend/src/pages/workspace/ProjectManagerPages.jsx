import { useEffect, useState, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import TablePagination from '../../components/TablePagination';
import StableTableWrapper from '../../components/StableTableWrapper';
import useTablePagination from '../../hooks/useTablePagination';
import {
    Building2,
    Users,
    TrendingUp,
    Package,
    FileSpreadsheet,
    Mail,
    Plus,
    Trash2,
    Save,
    Download,
    CheckCircle2,
    Clock,
    AlertCircle,
    UserMinus,
    RefreshCw,
    Send,
    Ban,
    Image as ImageIcon,
} from 'lucide-react';
import {
    ProtectedReportImage,
    ReportImageLightbox,
} from '../../components/ReportImageGallery';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
} from 'recharts';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import apiClient from '../../api/axiosClient';
import { useProjectWorkspace } from '../../context/ProjectWorkspaceContext';
import PermissionGuard from '../../components/workspace/PermissionGuard';
import BuildingProgressTableCard from '../../components/workspace/BuildingProgressTableCard';
import UserAutocompleteInput from '../../components/UserAutocompleteInput';
import ConfirmActionModal from '../../components/ConfirmActionModal';
import { useToast } from '../../context/toastContext';
import { formatDateId, getInvitationStatusMeta } from '../../utils/formatters';

const FALLBACK_INVITE_ROLES = [
    'Admin Proyek',
    'QS (Quantity Surveyor)',
    'Logistik',
    'Staff Proyek',
    'Project Manager',
];

export default function ProjectManagerPages({ section = 'overview' }) {
    const {
        projectId,
        project,
        buildings,
        hasPermission,
        refreshWorkspace,
        currentUser,
    } = useProjectWorkspace();
    const { showSuccess, showWarning, notifyApiError } = useToast();

    const [progressList, setProgressList] = useState([]);
    const [mosList, setMosList] = useState([]);
    const [members, setMembers] = useState([]);
    const [invitations, setInvitations] = useState([]);
    const [loading, setLoading] = useState(false);
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    // Form edit proyek
    const [projectForm, setProjectForm] = useState({
        nama_proyek: '',
        lokasi: '',
        tanggal_mulai: '',
        target_selesai: '',
        status: 'Berjalan',
        gambar: '',
    });
    const [savingProject, setSavingProject] = useState(false);

    // Form bangunan baru
    const [newBuildingName, setNewBuildingName] = useState('');
    const [newBuildingProgress, setNewBuildingProgress] = useState('0');
    const [addingBuilding, setAddingBuilding] = useState(false);

    // Form undangan email
    const [inviteEmail, setInviteEmail] = useState('');
    const [selectedInviteUser, setSelectedInviteUser] = useState(null);
    const [inviteRole, setInviteRole] = useState('QS (Quantity Surveyor)');
    const [inviteRoles, setInviteRoles] = useState(FALLBACK_INVITE_ROLES);
    const [emailCheckResult, setEmailCheckResult] = useState(null);
    const [sendingInvite, setSendingInvite] = useState(false);
    const [busyInviteId, setBusyInviteId] = useState(null);

    // Filter monitoring
    const [selectedBuildingId, setSelectedBuildingId] = useState('ALL');
    const [mosSearch, setMosSearch] = useState('');
    const [lightboxImage, setLightboxImage] = useState(null);
    const [confirmState, setConfirmState] = useState({
        open: false,
        title: '',
        message: '',
        confirmLabel: 'Ya, Lanjutkan',
        tone: 'danger',
        loading: false,
        onConfirm: null,
    });

    useEffect(() => {
        if (project) {
            setProjectForm({
                nama_proyek: project.nama_proyek || '',
                lokasi: project.lokasi || '',
                tanggal_mulai: project.tanggal_mulai
                    ? String(project.tanggal_mulai).slice(0, 10)
                    : '',
                target_selesai: project.target_selesai
                    ? String(project.target_selesai).slice(0, 10)
                    : '',
                status: project.status || 'Berjalan',
                gambar: project.gambar || '',
            });
        }
    }, [project]);

    const loadPmData = useCallback(async () => {
        if (!projectId) return;
        setLoading(true);
        try {
            const [progRes, mosRes, memRes, invRes, rolesRes] = await Promise.all([
                apiClient.get(`/api/proyek/${projectId}/progress-harian`).catch(() => ({ data: [] })),
                apiClient.get(`/api/fitur/mos?proyek_id=${projectId}`).catch(() => ({ data: [] })),
                apiClient.get(`/api/proyek/${projectId}/anggota`).catch(() => ({ data: [] })),
                apiClient
                    .get(`/api/proyek/${projectId}/invitations`)
                    .catch(() => ({ data: { data: [] } })),
                apiClient
                    .get('/api/proyek/roles/active')
                    .catch(() => ({ data: { data: [] } })),
            ]);

            setProgressList(Array.isArray(progRes.data) ? progRes.data : progRes.data?.data || []);
            setMosList(Array.isArray(mosRes.data) ? mosRes.data : mosRes.data?.data || []);
            setMembers(Array.isArray(memRes.data) ? memRes.data : memRes.data?.data || []);
            setInvitations(invRes.data?.data || []);
            const fetchedRoles = (rolesRes.data?.data || [])
                .map((r) => r.role_name)
                .filter(Boolean);
            if (fetchedRoles.length > 0) {
                setInviteRoles(fetchedRoles);
            }
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        loadPmData();
    }, [loadPmData]);

    // Agregasi MOS per kode, nama material, dan satuan
    const mosSummary = useMemo(() => {
        const map = new Map();
        mosList.forEach((row) => {
            const kodeKey = String(row.kode_material || '').trim().toUpperCase();
            const namaKey = String(row.nama_material || '').trim().toLowerCase();
            const satuanKey = String(row.satuan || 'Unit').trim().toLowerCase();
            const key = `${kodeKey}::${namaKey}::${satuanKey}`;
            const masuk = Number(row.jumlah_masuk ?? row.jumlah ?? 0);
            const terpakai = Number(row.jumlah_terpakai ?? 0);
            const existing = map.get(key) || {
                key,
                kode_material: row.kode_material || '-',
                nama_material: row.nama_material,
                satuan: row.satuan || 'Unit',
                total_masuk: 0,
                total_terpakai: 0,
                sisa: 0,
            };
            existing.total_masuk += masuk;
            existing.total_terpakai += terpakai;
            existing.sisa = Math.max(existing.total_masuk - existing.total_terpakai, 0);
            map.set(key, existing);
        });
        return Array.from(map.values());
    }, [mosList]);

    // Grafik tren progres harian
    const progressTrendSeries = useMemo(() => {
        const byDate = new Map();
        const sorted = [...progressList].sort((a, b) =>
            String(a.tanggal_laporan || '').localeCompare(String(b.tanggal_laporan || ''))
        );
        sorted.forEach((item) => {
            const tgl = String(item.tanggal_laporan || '').slice(0, 10);
            if (!tgl) return;
            const entry = byDate.get(tgl) || { tanggal: tgl, total: 0, count: 0 };
            entry.total += Number(item.bobot_realisasi || 0);
            entry.count += 1;
            byDate.set(tgl, entry);
        });
        return Array.from(byDate.values()).map((d) => ({
            tanggal: d.tanggal,
            rata_progres: Number((d.total / d.count).toFixed(2)),
        }));
    }, [progressList]);

    const filteredProgress = useMemo(() => {
        if (selectedBuildingId === 'ALL') return progressList;
        return progressList.filter(
            (p) => String(p.bangunan_id) === String(selectedBuildingId)
        );
    }, [progressList, selectedBuildingId]);

    const filteredMosSummary = useMemo(() => {
        const q = mosSearch.trim().toLowerCase();
        if (!q) return mosSummary;
        return mosSummary.filter(
            (m) =>
                m.nama_material.toLowerCase().includes(q) ||
                m.kode_material.toLowerCase().includes(q)
        );
    }, [mosSummary, mosSearch]);

    const membersPagination = useTablePagination(members, { resetKey: `${projectId}` });
    const invitationsPagination = useTablePagination(invitations, { resetKey: `${projectId}` });
    const progressPagination = useTablePagination(filteredProgress, {
        resetKey: `${projectId}-${selectedBuildingId}`,
    });
    const mosSummaryPagination = useTablePagination(filteredMosSummary, {
        resetKey: `${projectId}-${mosSearch}`,
    });

    const handleUpdateProject = async (e) => {
        e.preventDefault();
        setSavingProject(true);
        setFeedback({ type: '', text: '' });
        try {
            await apiClient.put(`/api/proyek/${projectId}`, projectForm);
            const okMsg = 'Informasi proyek berhasil diperbarui.';
            setFeedback({ type: 'success', text: okMsg });
            showSuccess(okMsg);
            await refreshWorkspace();
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Gagal memperbarui proyek.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        } finally {
            setSavingProject(false);
        }
    };

    const handleImageUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            setProjectForm((prev) => ({ ...prev, gambar: String(reader.result || '') }));
        };
        reader.readAsDataURL(file);
    };

    const handleAddBuilding = async (e) => {
        e.preventDefault();
        if (!newBuildingName.trim()) {
            showWarning('Nama bangunan wajib diisi.');
            return;
        }
        setAddingBuilding(true);
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.post(`/api/proyek/${projectId}/bangunan`, {
                nama_bangunan: newBuildingName.trim(),
                persentase_progres: Number(newBuildingProgress) || 0,
            });
            setNewBuildingName('');
            setNewBuildingProgress('0');
            const okMsg = res.data?.message || 'Bangunan berhasil ditambahkan.';
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg);
            await refreshWorkspace();
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Gagal menambah bangunan.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        } finally {
            setAddingBuilding(false);
        }
    };

    const handleDeleteBuilding = (bangunanId, namaBangunan) => {
        setConfirmState({
            open: true,
            title: 'Konfirmasi Hapus Bangunan',
            message: `Hapus bangunan "${namaBangunan}" dari proyek ini? Tindakan ini tidak dapat dibatalkan.`,
            confirmLabel: 'Ya, Hapus Bangunan',
            tone: 'danger',
            loading: false,
            onConfirm: async () => {
                setConfirmState((prev) => ({ ...prev, loading: true }));
                setFeedback({ type: '', text: '' });
                try {
                    await apiClient.delete(`/api/proyek/${projectId}/bangunan/${bangunanId}`);
                    const okMsg = `Bangunan "${namaBangunan}" berhasil dihapus.`;
                    setFeedback({ type: 'success', text: okMsg });
                    showSuccess(okMsg);
                    await refreshWorkspace();
                } catch (err) {
                    const errMsg = err?.response?.data?.message || 'Gagal menghapus bangunan.';
                    setFeedback({
                        type: 'error',
                        text: errMsg,
                    });
                    notifyApiError(err, errMsg);
                } finally {
                    setConfirmState((prev) => ({ ...prev, open: false, loading: false }));
                }
            },
        });
    };

    const handleCheckEmail = async (emailVal = inviteEmail) => {
        const clean = String(emailVal || '').trim().toLowerCase();
        if (!clean || !clean.includes('@')) {
            setEmailCheckResult(null);
            return;
        }
        try {
            const res = await apiClient.get(
                `/api/proyek/${projectId}/check-email?email=${encodeURIComponent(clean)}`
            );
            setEmailCheckResult(res.data?.data || null);
        } catch {
            setEmailCheckResult(null);
        }
    };

    const handleSendInvitation = async (e) => {
        e.preventDefault();
        const targetEmail = inviteEmail.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
            const warnMsg = 'Pilih akun dari daftar rekomendasi atau masukkan alamat email yang valid.';
            setFeedback({
                type: 'error',
                text: warnMsg,
            });
            showWarning(warnMsg);
            return;
        }
        setSendingInvite(true);
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.post(`/api/proyek/${projectId}/invite`, {
                invited_email: targetEmail,
                requested_role_code: inviteRole,
            });
            setInviteEmail('');
            setSelectedInviteUser(null);
            setEmailCheckResult(null);
            const okMsg =
                res.data?.message ||
                'Undangan berstatus Pending berhasil dikirim ke pengguna.';
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg);
            await loadPmData();
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Gagal mengirim undangan anggota.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        } finally {
            setSendingInvite(false);
        }
    };

    const handleResendInvitation = async (invitationId, email) => {
        setBusyInviteId(invitationId);
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.post(
                `/api/proyek/${projectId}/invitations/${invitationId}/resend`
            );
            const okMsg = res.data?.message || `Undangan untuk ${email} berhasil dikirim ulang.`;
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg);
            await loadPmData();
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Gagal mengirim ulang undangan.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        } finally {
            setBusyInviteId(null);
        }
    };

    const handleCancelInvitation = (invitationId, email) => {
        setConfirmState({
            open: true,
            title: 'Konfirmasi Batalkan Undangan',
            message: `Batalkan undangan proyek untuk ${email}?`,
            confirmLabel: 'Ya, Batalkan Undangan',
            tone: 'warning',
            loading: false,
            onConfirm: async () => {
                setConfirmState((prev) => ({ ...prev, loading: true }));
                setBusyInviteId(invitationId);
                setFeedback({ type: '', text: '' });
                try {
                    const res = await apiClient.post(
                        `/api/proyek/${projectId}/invitations/${invitationId}/cancel`
                    );
                    const okMsg = res.data?.message || `Undangan untuk ${email} dibatalkan.`;
                    setFeedback({
                        type: 'success',
                        text: okMsg,
                    });
                    showSuccess(okMsg);
                    await loadPmData();
                } catch (err) {
                    const errMsg = err?.response?.data?.message || 'Gagal membatalkan undangan.';
                    setFeedback({
                        type: 'error',
                        text: errMsg,
                    });
                    notifyApiError(err, errMsg);
                } finally {
                    setBusyInviteId(null);
                    setConfirmState((prev) => ({ ...prev, open: false, loading: false }));
                }
            },
        });
    };

    const handleRemoveMember = (memberId, nama) => {
        setConfirmState({
            open: true,
            title: 'Konfirmasi Hapus Anggota Proyek',
            message: `Nonaktifkan keanggotaan ${nama} pada proyek ini?`,
            confirmLabel: 'Ya, Nonaktifkan',
            tone: 'danger',
            loading: false,
            onConfirm: async () => {
                setConfirmState((prev) => ({ ...prev, loading: true }));
                try {
                    await apiClient.delete(`/api/proyek/${projectId}/anggota/${memberId}`);
                    const okMsg = `Keanggotaan ${nama} dinonaktifkan.`;
                    setFeedback({ type: 'success', text: okMsg });
                    showSuccess(okMsg);
                    await loadPmData();
                    await refreshWorkspace();
                } catch (err) {
                    const errMsg = err?.response?.data?.message || 'Gagal menonaktifkan anggota.';
                    setFeedback({
                        type: 'error',
                        text: errMsg,
                    });
                    notifyApiError(err, errMsg);
                } finally {
                    setConfirmState((prev) => ({ ...prev, open: false, loading: false }));
                }
            },
        });
    };

    const handleExportMos = async (format) => {
        try {
            const res = await apiClient.get(
                `/api/fitur/mos/export/${format}?proyek_id=${projectId}`,
                { responseType: 'blob' }
            );
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute(
                'download',
                `Laporan_MOS_${project?.nama_proyek || projectId}.${format === 'excel' ? 'xlsx' : 'pdf'}`
            );
            document.body.appendChild(link);
            link.click();
            link.remove();
            showSuccess(`Laporan MOS (${format.toUpperCase()}) berhasil diunduh.`);
        } catch (err) {
            const errMsg = err?.response?.data?.message || `Gagal mengunduh laporan MOS (${format}).`;
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        }
    };

    const handleExportProgressPdf = () => {
        const doc = new jsPDF();
        doc.setFontSize(14);
        doc.text(`Laporan Rekap Progress — ${project?.nama_proyek || 'Proyek'}`, 14, 18);
        doc.setFontSize(10);
        doc.text(
            `Lokasi: ${project?.lokasi || '-'} | Progres Keseluruhan: ${Number(
                project?.persentase_progres || 0
            )}%`,
            14,
            25
        );

        autoTable(doc, {
            startY: 32,
            head: [['Tanggal', 'Bangunan', 'Uraian Pekerjaan', 'Bobot (%)', 'Cuaca', 'Kendala']],
            body: progressList.map((p) => [
                String(p.tanggal_laporan || '').slice(0, 10),
                p.nama_bangunan || '-',
                p.uraian_pekerjaan || '-',
                `${Number(p.bobot_realisasi || 0)}%`,
                p.cuaca || '-',
                p.catatan || '-',
            ]),
            styles: { fontSize: 8 },
        });

        doc.save(`Laporan_Progress_${project?.nama_proyek || projectId}.pdf`);
    };

    const overallProgress = Number(project?.persentase_progres || 0);
    const totalMosSisa = mosSummary.reduce((acc, item) => acc + item.sisa, 0);

    return (
        <div className="space-y-6">
            {/* SECTION 1: PROJECT OVERVIEW & PROJECT ANALYTICS */}
            {section === 'overview' && (
                <div className="space-y-6">
                    {/* KPI Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Progres Keseluruhan</span>
                                <TrendingUp className="w-4 h-4 text-emerald-400" />
                            </div>
                            <div className="text-2xl font-bold text-emerald-400 mt-1 tabular-nums">
                                {overallProgress}%
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Rata-rata {buildings.length} bangunan/zona
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Bangunan / Zona</span>
                                <Building2 className="w-4 h-4 text-blue-400" />
                            </div>
                            <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                                {buildings.length}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                {progressList.length} laporan harian masuk
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Tim Proyek Aktif</span>
                                <Users className="w-4 h-4 text-purple-400" />
                            </div>
                            <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                                {members.length}
                            </div>
                            <div className="text-[11px] text-amber-300 mt-1">
                                {
                                    invitations.filter((i) => i.status === 'pending_approval')
                                        .length
                                }{' '}
                                undangan menunggu
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Item Material (MOS)</span>
                                <Package className="w-4 h-4 text-cyan-400" />
                            </div>
                            <div className="text-2xl font-bold text-cyan-300 mt-1 tabular-nums">
                                {mosSummary.length}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Total sisa unit: {Number(totalMosSisa.toFixed(2))}
                            </div>
                        </div>
                    </div>

                    {/* Tabel Progres Setiap Bangunan */}
                    <BuildingProgressTableCard
                        project={project}
                        projectId={projectId}
                        buildings={buildings}
                        memberships={currentUser?.memberships}
                    />

                    {/* Project Analytics Charts */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                        <div className="xl:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                            <h2 className="text-sm font-semibold text-white mb-1">
                                Realisasi Progres per Bangunan (%)
                            </h2>
                            <p className="text-xs text-slate-400 mb-4">
                                Perbandingan capaian fisik terbaru pada setiap gedung/zona proyek.
                            </p>
                            {buildings.length === 0 ? (
                                <div className="h-60 flex items-center justify-center text-xs text-slate-500">
                                    Belum ada bangunan terdaftar pada proyek ini.
                                </div>
                            ) : (
                                <div className="h-60 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart
                                            data={buildings.map((b) => ({
                                                nama: b.nama_bangunan,
                                                progres: Number(b.persentase_progres || 0),
                                            }))}
                                        >
                                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                                            <XAxis dataKey="nama" stroke="#94a3b8" fontSize={11} />
                                            <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                                            <Tooltip
                                                contentStyle={{
                                                    backgroundColor: '#0b1220',
                                                    borderColor: '#334155',
                                                    borderRadius: '12px',
                                                    fontSize: '12px',
                                                }}
                                            />
                                            <Bar
                                                dataKey="progres"
                                                name="Progres (%)"
                                                fill="#10b981"
                                                radius={[6, 6, 0, 0]}
                                            />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>

                        <div className="xl:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                            <h2 className="text-sm font-semibold text-white mb-1">
                                Tren Progres Harian Lapangan
                            </h2>
                            <p className="text-xs text-slate-400 mb-4">
                                Perkembangan rata-rata bobot realisasi dari laporan QS harian.
                            </p>
                            {progressTrendSeries.length === 0 ? (
                                <div className="h-60 flex items-center justify-center text-xs text-slate-500">
                                    Belum ada riwayat laporan progress harian.
                                </div>
                            ) : (
                                <div className="h-60 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={progressTrendSeries}>
                                            <defs>
                                                <linearGradient id="pmProg" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                                                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                                            <XAxis dataKey="tanggal" stroke="#94a3b8" fontSize={11} />
                                            <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                                            <Tooltip
                                                contentStyle={{
                                                    backgroundColor: '#0b1220',
                                                    borderColor: '#334155',
                                                    borderRadius: '12px',
                                                    fontSize: '12px',
                                                }}
                                            />
                                            <Legend wrapperStyle={{ fontSize: '12px' }} />
                                            <Area
                                                type="monotone"
                                                dataKey="rata_progres"
                                                name="Rata-rata Bobot (%)"
                                                stroke="#3b82f6"
                                                fillOpacity={1}
                                                fill="url(#pmProg)"
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* SECTION 2: PROJECT MANAGEMENT & BUILDING MANAGEMENT */}
            {section === 'project-info' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4">
                        <h2 className="text-sm font-bold text-white">
                            Identitas & Jadwal Proyek
                        </h2>
                        <form onSubmit={handleUpdateProject} className="space-y-3">
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                    Nama Proyek *
                                </label>
                                <input
                                    type="text"
                                    required
                                    disabled={!hasPermission('project.manage')}
                                    value={projectForm.nama_proyek}
                                    onChange={(e) =>
                                        setProjectForm((p) => ({
                                            ...p,
                                            nama_proyek: e.target.value,
                                        }))
                                    }
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white disabled:opacity-60"
                                />
                            </div>
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                    Lokasi Site *
                                </label>
                                <input
                                    type="text"
                                    required
                                    disabled={!hasPermission('project.manage')}
                                    value={projectForm.lokasi}
                                    onChange={(e) =>
                                        setProjectForm((p) => ({ ...p, lokasi: e.target.value }))
                                    }
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white disabled:opacity-60"
                                />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Tanggal Mulai
                                    </label>
                                    <input
                                        type="date"
                                        disabled={!hasPermission('project.manage')}
                                        value={projectForm.tanggal_mulai}
                                        onChange={(e) =>
                                            setProjectForm((p) => ({
                                                ...p,
                                                tanggal_mulai: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white disabled:opacity-60"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Target Selesai
                                    </label>
                                    <input
                                        type="date"
                                        disabled={!hasPermission('project.manage')}
                                        value={projectForm.target_selesai}
                                        onChange={(e) =>
                                            setProjectForm((p) => ({
                                                ...p,
                                                target_selesai: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white disabled:opacity-60"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Status Proyek
                                    </label>
                                    <select
                                        disabled={!hasPermission('project.manage')}
                                        value={projectForm.status}
                                        onChange={(e) =>
                                            setProjectForm((p) => ({
                                                ...p,
                                                status: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white disabled:opacity-60"
                                    >
                                        <option value="Berjalan">Berjalan</option>
                                        <option value="Selesai">Selesai</option>
                                        <option value="Tertunda">Tertunda</option>
                                    </select>
                                </div>
                            </div>

                            {hasPermission('project.manage') && (
                                <>
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">
                                            Foto / Banner Proyek
                                        </label>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={handleImageUpload}
                                            className="w-full text-xs text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 cursor-pointer"
                                        />
                                    </div>
                                    <div className="pt-2 flex flex-wrap items-center gap-2.5">
                                        <button
                                            type="submit"
                                            disabled={savingProject}
                                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                                        >
                                            <Save className="w-4 h-4" />
                                            <span>
                                                {savingProject
                                                    ? 'Menyimpan...'
                                                    : 'Simpan Perubahan Proyek'}
                                            </span>
                                        </button>
                                        <Link
                                            to="/portal"
                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200"
                                        >
                                            <Building2 className="w-3.5 h-3.5 text-blue-400" />
                                            <span>Kelola Semua Proyek di Portal</span>
                                        </Link>
                                    </div>
                                </>
                            )}
                        </form>
                    </div>

                    {/* Manajemen Bangunan / Zona */}
                    <div className="lg:col-span-5 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4">
                        <h2 className="text-sm font-bold text-white">
                            Daftar Bangunan / Zona Site ({buildings.length})
                        </h2>

                        <PermissionGuard permission="building.manage" silent>
                            <form onSubmit={handleAddBuilding} className="space-y-2.5">
                                <div className="grid grid-cols-3 gap-2">
                                    <input
                                        type="text"
                                        required
                                        value={newBuildingName}
                                        onChange={(e) => setNewBuildingName(e.target.value)}
                                        placeholder="Nama Gedung / Blok"
                                        className="col-span-2 bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                    <input
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.1"
                                        value={newBuildingProgress}
                                        onChange={(e) => setNewBuildingProgress(e.target.value)}
                                        placeholder="Bobot %"
                                        className="bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={addingBuilding}
                                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>Tambah Bangunan</span>
                                </button>
                            </form>
                        </PermissionGuard>

                        <div className="space-y-2 max-h-80 overflow-y-auto">
                            {buildings.map((b) => (
                                <div
                                    key={b.id}
                                    className="flex items-center justify-between gap-2 bg-[#131c2e] border border-slate-800 rounded-xl p-3"
                                >
                                    <div className="min-w-0">
                                        <div className="text-xs font-semibold text-white truncate">
                                            {b.nama_bangunan}
                                        </div>
                                        <div className="text-[11px] text-emerald-400">
                                            Progres: {Number(b.persentase_progres || 0)}%
                                        </div>
                                    </div>
                                    <PermissionGuard permission="building.manage" silent>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleDeleteBuilding(b.id, b.nama_bangunan)
                                            }
                                            className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 cursor-pointer"
                                            title="Hapus bangunan"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </PermissionGuard>
                                </div>
                            ))}
                            {buildings.length === 0 && (
                                <p className="text-xs text-slate-500 text-center py-4">
                                    Belum ada zona/bangunan pada proyek ini.
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* SECTION 3: MEMBER MANAGEMENT & EMAIL INVITATION */}
            {section === 'members' && (
                <div className="space-y-6">
                    <PermissionGuard permission="member.invite">
                        <form
                            onSubmit={handleSendInvitation}
                            className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-3"
                        >
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                                <div className="md:col-span-5">
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Nama atau Email Calon Anggota *
                                    </label>
                                    <UserAutocompleteInput
                                        value={inviteEmail}
                                        projectId={projectId}
                                        placeholder="Ketik nama atau email pengguna..."
                                        onChange={(nextVal) => {
                                            setInviteEmail(nextVal);
                                            setSelectedInviteUser(null);
                                            setEmailCheckResult(null);
                                        }}
                                        onSelectUser={(pickedUser) => {
                                            setSelectedInviteUser(pickedUser);
                                            if (pickedUser?.email) {
                                                handleCheckEmail(pickedUser.email);
                                            }
                                        }}
                                    />
                                </div>
                                <div className="md:col-span-4">
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Role di Proyek
                                    </label>
                                    <select
                                        value={inviteRole}
                                        onChange={(e) => setInviteRole(e.target.value)}
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                                    >
                                        {inviteRoles.map((r) => (
                                            <option key={r} value={r}>
                                                {r}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="md:col-span-3">
                                    <button
                                        type="submit"
                                        disabled={
                                            sendingInvite ||
                                            emailCheckResult?.already_member ||
                                            Boolean(emailCheckResult?.pending_invitation)
                                        }
                                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                                    >
                                        <Mail className="w-4 h-4" />
                                        <span>
                                            {sendingInvite ? 'Mengirim...' : 'Kirim Undangan'}
                                        </span>
                                    </button>
                                </div>
                            </div>

                            {selectedInviteUser && !emailCheckResult && (
                                <div className="px-3.5 py-2 rounded-xl text-xs border bg-emerald-500/10 border-emerald-500/30 text-emerald-300">
                                    Akun dipilih: <strong>{selectedInviteUser.nama}</strong> ({selectedInviteUser.email})
                                </div>
                            )}

                            {emailCheckResult && (
                                <div
                                    className={`px-3.5 py-2.5 rounded-xl text-xs border ${
                                        emailCheckResult.already_member || emailCheckResult.pending_invitation
                                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                                            : emailCheckResult.user_exists
                                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                                              : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                                    }`}
                                >
                                    {emailCheckResult.already_member
                                        ? `Email ${emailCheckResult.email} sudah terdaftar sebagai anggota aktif di proyek ini.`
                                        : emailCheckResult.pending_invitation
                                          ? `Email ${emailCheckResult.email} sudah memiliki undangan berstatus Pending (${emailCheckResult.pending_invitation.requested_role_code}).`
                                          : emailCheckResult.user_exists
                                            ? `Akun ditemukan: ${emailCheckResult.existing_user?.nama}. Undangan akan dikirim lewat notifikasi aplikasi dan email.`
                                            : `Email ${emailCheckResult.email} belum terdaftar. Undangan tetap dikirim ke email dan akan otomatis tertaut saat penerima mendaftar.`}
                                </div>
                            )}
                        </form>
                    </PermissionGuard>

                    {/* Daftar Anggota Aktif */}
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-x-auto">
                        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                                Anggota Aktif Proyek ({members.length})
                            </h3>
                            <button
                                type="button"
                                onClick={() => { loadPmData(); refreshWorkspace(); }}
                                className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                                <span>Refresh</span>
                            </button>
                        </div>
                        <StableTableWrapper
                            limit={membersPagination.limit}
                            totalItems={membersPagination.total}
                            totalPages={membersPagination.totalPages}
                        >
                        <table className="simpro-table min-w-[780px] text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-4 py-3 w-[22%]">Nama</th>
                                    <th className="px-4 py-3 w-[28%]">Email</th>
                                    <th className="px-4 py-3 w-[20%]">Role Proyek</th>
                                    <th className="px-4 py-3 w-[16%]">Bergabung</th>
                                    <th className="px-4 py-3 w-[14%]">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {membersPagination.paginatedItems.map((m) => (
                                    <tr key={m.id}>
                                        <td className="px-4 py-3 font-medium text-white">{m.nama}</td>
                                        <td className="px-4 py-3">{m.email}</td>
                                        <td className="px-4 py-3">
                                            <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-blue-500/15 text-blue-300 border border-blue-500/30">
                                                {m.role_proyek}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">
                                            {m.created_at
                                                ? new Date(m.created_at).toLocaleDateString('id-ID')
                                                : '-'}
                                        </td>
                                        <td className="px-4 py-3">
                                            <PermissionGuard permission="member.invite" silent>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveMember(m.id, m.nama)}
                                                    title="Nonaktifkan anggota dari proyek"
                                                    aria-label={`Nonaktifkan anggota ${m.nama}`}
                                                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 cursor-pointer transition"
                                                >
                                                    <UserMinus className="w-3.5 h-3.5" />
                                                </button>
                                            </PermissionGuard>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        </StableTableWrapper>
                        <TablePagination {...membersPagination.paginationProps} />
                    </div>

                    {/* Status Undangan Proyek */}
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-x-auto">
                        <div className="px-4 py-3 border-b border-slate-800">
                            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                                Riwayat & Status Undangan Proyek ({invitations.length})
                            </h3>
                        </div>
                        <StableTableWrapper
                            limit={invitationsPagination.limit}
                            totalItems={invitationsPagination.total}
                            totalPages={invitationsPagination.totalPages}
                        >
                        <table className="simpro-table min-w-[780px] text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-4 py-3 w-[28%]">Penerima</th>
                                    <th className="px-4 py-3 w-[18%]">Role Ditawarkan</th>
                                    <th className="px-4 py-3 w-[22%]">Dikirim / Batas</th>
                                    <th className="px-4 py-3 w-[14%]">Status</th>
                                    <th className="px-4 py-3 w-[18%]">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {invitationsPagination.paginatedItems.map((inv) => {
                                    const stMeta = getInvitationStatusMeta(inv.status);
                                    const canResend = inv.status === 'Pending' || inv.status === 'Expired';
                                    const canCancel = inv.status === 'Pending';
                                    const isBusy = busyInviteId === inv.id;

                                    return (
                                        <tr key={inv.id}>
                                            <td className="px-4 py-3">
                                                <div className="font-medium text-white">
                                                    {inv.invited_user_nama || 'Belum Terdaftar'}
                                                </div>
                                                <div className="text-[11px] text-slate-400">
                                                    {inv.invited_email}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 font-medium text-blue-300">
                                                {inv.approved_role_code || inv.requested_role_code}
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <div>{formatDateId(inv.created_at)}</div>
                                                {inv.expires_at && (
                                                    <div className="text-[11px] text-slate-500">
                                                        Batas: {formatDateId(inv.expires_at)}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${stMeta.className}`}
                                                >
                                                    {inv.status === 'Accepted' ? (
                                                        <CheckCircle2 className="w-3 h-3" />
                                                    ) : inv.status === 'Rejected' || inv.status === 'Cancelled' ? (
                                                        <AlertCircle className="w-3 h-3" />
                                                    ) : (
                                                        <Clock className="w-3 h-3" />
                                                    )}
                                                    <span>{stMeta.label}</span>
                                                </span>
                                                {inv.rejection_reason && (
                                                    <div className="text-[11px] text-rose-300 mt-1">
                                                        Alasan: {inv.rejection_reason}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {canResend && (
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() =>
                                                                handleResendInvitation(inv.id, inv.invited_email)
                                                            }
                                                            title="Kirim ulang undangan"
                                                            aria-label={`Kirim ulang undangan ke ${inv.invited_email}`}
                                                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 cursor-pointer disabled:opacity-50 transition"
                                                        >
                                                            <Send className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    {canCancel && (
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() =>
                                                                handleCancelInvitation(inv.id, inv.invited_email)
                                                            }
                                                            title="Batalkan undangan"
                                                            aria-label={`Batalkan undangan untuk ${inv.invited_email}`}
                                                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 cursor-pointer disabled:opacity-50 transition"
                                                        >
                                                            <Ban className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    {!canResend && !canCancel && (
                                                        <span className="text-slate-500">-</span>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                                {invitations.length === 0 && (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-5 text-center text-slate-500">
                                            Belum ada undangan pada proyek ini.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                        </StableTableWrapper>
                        <TablePagination {...invitationsPagination.paginationProps} />
                    </div>
                </div>
            )}

            {/* SECTION 4: PROGRESS MONITORING */}
            {section === 'progress' && (
                <div className="space-y-4">
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-slate-300">
                            Menampilkan <strong>{filteredProgress.length}</strong> laporan progress lapangan.
                        </div>
                        <select
                            value={selectedBuildingId}
                            onChange={(e) => setSelectedBuildingId(e.target.value)}
                            className="bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                        >
                            <option value="ALL">Semua Bangunan / Zona</option>
                            {buildings.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.nama_bangunan}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <StableTableWrapper
                            limit={progressPagination.limit}
                            totalItems={progressPagination.total}
                            totalPages={progressPagination.totalPages}
                        >
                        <table className="simpro-table min-w-[900px] text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-4 py-3 w-[12%]">Tanggal</th>
                                    <th className="px-4 py-3 w-[16%]">Bangunan</th>
                                    <th className="px-4 py-3 w-[28%]">Uraian Pekerjaan</th>
                                    <th className="px-4 py-3 w-[10%]">Bobot</th>
                                    <th className="px-4 py-3 w-[10%]">Cuaca</th>
                                    <th className="px-4 py-3 w-[14%]">Pelapor</th>
                                    <th className="px-4 py-3 w-[10%]">Foto</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {progressPagination.paginatedItems.map((p) => {
                                    const firstWebp =
                                        Array.isArray(p.images) && p.images.length > 0
                                            ? p.images[0]
                                            : null;
                                    const isLegacyImg = String(p.dokumentasi || '').startsWith(
                                        'data:image'
                                    );
                                    return (
                                        <tr key={p.id}>
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                {String(p.tanggal_laporan || '').slice(0, 10)}
                                            </td>
                                            <td className="px-4 py-3 font-medium text-white">
                                                {p.nama_bangunan || '-'}
                                            </td>
                                            <td className="px-4 py-3">{p.uraian_pekerjaan}</td>
                                            <td className="px-4 py-3 font-bold text-emerald-400">
                                                {Number(p.bobot_realisasi || 0)}%
                                            </td>
                                            <td className="px-4 py-3">{p.cuaca || '-'}</td>
                                            <td className="px-4 py-3">{p.dibuat_oleh || '-'}</td>
                                            <td className="px-4 py-3">
                                                {firstWebp ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setLightboxImage(firstWebp)}
                                                        className="relative w-11 h-11 rounded-lg overflow-hidden border border-slate-700 cursor-pointer block"
                                                        title="Klik untuk perbesar foto"
                                                    >
                                                        <ProtectedReportImage
                                                            srcUrl={firstWebp.thumb_url}
                                                            alt={firstWebp.original_name || 'Foto'}
                                                            className="w-full h-full object-cover"
                                                        />
                                                        {p.images.length > 1 && (
                                                            <span className="absolute bottom-0 right-0 px-1 bg-black/80 text-[9px] text-white font-bold">
                                                                +{p.images.length - 1}
                                                            </span>
                                                        )}
                                                    </button>
                                                ) : isLegacyImg ? (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setLightboxImage({
                                                                legacyDataUrl: p.dokumentasi,
                                                                original_name:
                                                                    p.uraian_pekerjaan ||
                                                                    'Dokumentasi Legacy',
                                                            })
                                                        }
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-300 text-[11px] cursor-pointer"
                                                    >
                                                        <ImageIcon className="w-3.5 h-3.5" />
                                                        <span>Lihat</span>
                                                    </button>
                                                ) : (
                                                    <span className="text-slate-600">-</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                                {filteredProgress.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                                            Belum ada laporan progress pada filter ini.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                        </StableTableWrapper>
                        <TablePagination {...progressPagination.paginationProps} />
                    </div>
                </div>
            )}

            {/* SECTION 5: MOS MONITORING */}
            {section === 'mos' && (
                <div className="space-y-4">
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-slate-300">
                            Rekapitulasi Material On Site (MOS) — Total <strong>{mosSummary.length}</strong> jenis material.
                        </div>
                        <input
                            type="text"
                            value={mosSearch}
                            onChange={(e) => setMosSearch(e.target.value)}
                            placeholder="Cari kode / nama material..."
                            className="bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white min-w-[220px]"
                        />
                    </div>

                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <StableTableWrapper
                            limit={mosSummaryPagination.limit}
                            totalItems={mosSummaryPagination.total}
                            totalPages={mosSummaryPagination.totalPages}
                        >
                        <table className="simpro-table min-w-[780px] text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 w-[14%]">Kode</th>
                                    <th className="px-4 py-3 w-[34%]">Nama Material</th>
                                    <th className="px-4 py-3 w-[14%] text-right">Total Masuk</th>
                                    <th className="px-4 py-3 w-[14%] text-right">Total Terpakai</th>
                                    <th className="px-4 py-3 w-[14%] text-right">Sisa Stok</th>
                                    <th className="px-4 py-3 w-[10%] text-center">Satuan</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {mosSummaryPagination.paginatedItems.map((m) => (
                                    <tr key={m.key} className="hover:bg-slate-900/40 transition-colors">
                                        <td className="px-4 py-3 font-mono text-[11px] text-cyan-300/90">
                                            <div className="break-words">
                                                {m.kode_material || '-'}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 font-semibold text-white">
                                            <div className="break-words">
                                                {m.nama_material || '-'}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-right font-semibold text-sky-300 tabular-nums whitespace-nowrap">
                                            {Number(m.total_masuk || 0).toLocaleString('id-ID', {
                                                maximumFractionDigits: 2,
                                            })}
                                        </td>
                                        <td className="px-4 py-3 text-right text-amber-300 tabular-nums whitespace-nowrap">
                                            {Number(m.total_terpakai || 0).toLocaleString('id-ID', {
                                                maximumFractionDigits: 2,
                                            })}
                                        </td>
                                        <td className="px-4 py-3 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                            {Number(m.sisa || 0).toLocaleString('id-ID', {
                                                maximumFractionDigits: 2,
                                            })}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700/80 text-[11px] font-medium text-slate-200 whitespace-nowrap">
                                                {m.satuan || 'Unit'}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                                {filteredMosSummary.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                                            Belum ada data material MOS pada proyek ini.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                        </StableTableWrapper>
                        <TablePagination {...mosSummaryPagination.paginationProps} />
                    </div>
                </div>
            )}

            {/* SECTION 6: REPORT MANAGEMENT */}
            {section === 'reports' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-3">
                        <div className="flex items-center gap-2.5 text-white font-bold text-sm">
                            <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                            <span>Laporan Material On Site (MOS)</span>
                        </div>
                        <p className="text-xs text-slate-400">
                            Unduh rekonsiliasi stok material masuk, pemakaian, dan sisa stok lapangan dalam format Excel atau PDF resmi.
                        </p>
                        <div className="flex flex-wrap gap-2.5 pt-2">
                            <button
                                type="button"
                                onClick={() => handleExportMos('excel')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                            >
                                <Download className="w-4 h-4" />
                                <span>Export Excel (.xlsx)</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => handleExportMos('pdf')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                            >
                                <Download className="w-4 h-4" />
                                <span>Export PDF</span>
                            </button>
                        </div>
                    </div>

                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-3">
                        <div className="flex items-center gap-2.5 text-white font-bold text-sm">
                            <TrendingUp className="w-5 h-5 text-blue-400" />
                            <span>Laporan Progress Fisik Proyek</span>
                        </div>
                        <p className="text-xs text-slate-400">
                            Cetak ringkasan seluruh capaian bobot pekerjaan harian per bangunan dan catatan cuaca/kendala lapangan.
                        </p>
                        <div className="pt-2">
                            <button
                                type="button"
                                onClick={handleExportProgressPdf}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                            >
                                <Download className="w-4 h-4" />
                                <span>Unduh Rekap Progress (PDF)</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <ReportImageLightbox
                image={lightboxImage}
                onClose={() => setLightboxImage(null)}
            />

            <ConfirmActionModal
                open={confirmState.open}
                title={confirmState.title}
                message={confirmState.message}
                confirmLabel={confirmState.confirmLabel}
                tone={confirmState.tone}
                loading={confirmState.loading}
                onConfirm={() => confirmState.onConfirm?.()}
                onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
            />
        </div>
    );
}