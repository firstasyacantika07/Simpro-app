import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Check,
    Edit3,
    Menu,
    Plus,
    RefreshCw,
    Save,
    Shield,
    Trash2,
    X,
    Search,
    Users,
    Building2,
    Package,
    TrendingUp,
    CheckSquare,
    Square,
    Globe,
} from 'lucide-react';
import {
    ResponsiveContainer,
    AreaChart,
    Area,
    BarChart,
    Bar,
    PieChart,
    Pie,
    Cell,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
} from 'recharts';
import SuperAdminSidebar from './SuperAdminSidebar';
import apiClient, { logoutRequest } from '../api/axiosClient';

const FALLBACK_ROLES = [
    'Project Manager',
    'Admin Proyek',
    'QS (Quantity Surveyor)',
    'Logistik',
    'Staff Proyek',
];

const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899'];

const TAB_LABELS = {
    overview: 'Dashboard Overview & System Analytics',
    invitations: 'Permintaan Undangan Anggota',
    users: 'User Management',
    roles: 'Role Management',
    permissions: 'Permission Management',
    content: 'Website Content Management',
    projects: 'Seluruh Proyek Sistem',
    mos: 'MOS Lintas Proyek',
    logs: 'System Analytics & Audit Log',
};

export default function SuperAdminPanel({ currentUser }) {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('overview');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    // Data state
    const [overview, setOverview] = useState({
        kpis: {
            total_users: 0,
            active_users: 0,
            inactive_users: 0,
            total_projects: 0,
            active_projects: 0,
            avg_progress: 0,
            total_mos_items: 0,
            total_mos_sisa: 0,
            total_progress_reports: 0,
        },
        role_distribution: [],
        growth_series: [],
        cross_project_mos: [],
    });
    const [invitations, setInvitations] = useState([]);
    const [users, setUsers] = useState([]);
    const [roles, setRoles] = useState([]);
    const [projects, setProjects] = useState([]);
    const [logs, setLogs] = useState([]);
    const [permData, setPermData] = useState({ catalog: [], roles: [], matrix: {} });
    const [contents, setContents] = useState([]);

    const [loading, setLoading] = useState(false);
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    // Filter state
    const [userSearch, setUserSearch] = useState('');
    const [userRoleFilter, setUserRoleFilter] = useState('ALL');
    const [mosProjectFilter, setMosProjectFilter] = useState('ALL');

    // Invitation review state
    const [roleOverrides, setRoleOverrides] = useState({});
    const [rejectReasons, setRejectReasons] = useState({});

    // Role CRUD state
    const [newRoleName, setNewRoleName] = useState('');
    const [newRoleDesc, setNewRoleDesc] = useState('');
    const [editingRoleId, setEditingRoleId] = useState(null);
    const [editRoleForm, setEditRoleForm] = useState({
        role_name: '',
        description: '',
        is_active: true,
    });

    // Permission saving state
    const [savingPermRole, setSavingPermRole] = useState('');

    // CMS editing state
    const [contentDrafts, setContentDrafts] = useState({});
    const [savingContentKey, setSavingContentKey] = useState('');

    const loadData = useCallback(async () => {
        setLoading(true);
        setFeedback({ type: '', text: '' });
        try {
            const [ovRes, invRes, usrRes, prjRes, logRes, rolesRes, permRes, cmsRes] =
                await Promise.all([
                    apiClient.get('/api/superadmin/overview').catch(() => ({ data: { data: null } })),
                    apiClient.get('/api/superadmin/invitations'),
                    apiClient.get('/api/superadmin/users'),
                    apiClient.get('/api/superadmin/projects'),
                    apiClient.get('/api/superadmin/activity-logs?limit=150'),
                    apiClient.get('/api/superadmin/roles').catch(() => ({ data: { data: [] } })),
                    apiClient
                        .get('/api/superadmin/permissions')
                        .catch(() => ({ data: { data: { catalog: [], roles: [], matrix: {} } } })),
                    apiClient.get('/api/superadmin/content').catch(() => ({ data: { data: [] } })),
                ]);

            if (ovRes.data?.data) setOverview(ovRes.data.data);
            setInvitations(invRes.data?.data || []);
            setUsers(usrRes.data?.data || []);
            setProjects(prjRes.data?.data || []);
            setLogs(logRes.data?.data || []);
            setRoles(rolesRes.data?.data || []);
            if (permRes.data?.data) setPermData(permRes.data.data);

            const cmsRows = cmsRes.data?.data || [];
            setContents(cmsRows);
            const drafts = {};
            cmsRows.forEach((item) => {
                drafts[item.content_key] = {
                    title: item.title || '',
                    subtitle: item.subtitle || '',
                    body: item.body || '',
                    cta_text: item.cta_text || '',
                };
            });
            setContentDrafts(drafts);
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal memuat data SuperAdmin.',
            });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleLogout = async () => {
        await logoutRequest();
        navigate('/login', { replace: true });
    };

    const roleOptions = useMemo(() => {
        const activeDbRoles = roles
            .filter((r) => r.is_active !== 0 && r.is_active !== false)
            .map((r) => r.role_name)
            .filter(Boolean);
        return activeDbRoles.length > 0 ? activeDbRoles : FALLBACK_ROLES;
    }, [roles]);

    const filteredUsers = useMemo(() => {
        const q = userSearch.trim().toLowerCase();
        return users.filter((u) => {
            const matchSearch =
                !q ||
                String(u.nama || '').toLowerCase().includes(q) ||
                String(u.email || '').toLowerCase().includes(q) ||
                String(u.posisi || '').toLowerCase().includes(q);
            const matchRole =
                userRoleFilter === 'ALL' ||
                (userRoleFilter === 'SuperAdmin' &&
                    String(u.role || '').toLowerCase() === 'superadmin') ||
                String(u.posisi || '').toLowerCase() === userRoleFilter.toLowerCase();
            return matchSearch && matchRole;
        });
    }, [users, userSearch, userRoleFilter]);

    const filteredCrossMos = useMemo(() => {
        const list = overview?.cross_project_mos || [];
        if (mosProjectFilter === 'ALL') return list;
        return list.filter((m) => String(m.proyek_id) === String(mosProjectFilter));
    }, [overview, mosProjectFilter]);

    const handleReview = async (invitationId, decision, defaultRole) => {
        setFeedback({ type: '', text: '' });
        const chosenRole = roleOverrides[invitationId] || defaultRole;
        const reason = rejectReasons[invitationId] || '';

        try {
            const res = await apiClient.post(`/api/superadmin/invitations/${invitationId}/review`, {
                decision,
                ...(decision === 'approve' ? { approved_role_code: chosenRole } : {}),
                ...(decision === 'reject' ? { rejection_reason: reason } : {}),
            });
            setFeedback({
                type: 'success',
                text: res.data?.message || 'Tinjauan undangan berhasil disimpan.',
            });
            await loadData();
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal memproses tinjauan undangan.',
            });
        }
    };

    const handleUserRoleChange = async (userId, nextRole, nextPosisi, nextActive) => {
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.patch(`/api/superadmin/users/${userId}/role`, {
                ...(nextRole !== undefined ? { role: nextRole } : {}),
                ...(nextPosisi !== undefined ? { posisi: nextPosisi } : {}),
                ...(nextActive !== undefined ? { is_active: nextActive } : {}),
            });
            setFeedback({
                type: 'success',
                text: res.data?.message || 'Role pengguna berhasil diperbarui.',
            });
            await loadData();
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal memperbarui role pengguna.',
            });
        }
    };

    const handleCreateRole = async (e) => {
        e.preventDefault();
        if (!newRoleName.trim()) return;
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.post('/api/superadmin/roles', {
                role_name: newRoleName.trim(),
                description: newRoleDesc.trim() || null,
            });
            setNewRoleName('');
            setNewRoleDesc('');
            setFeedback({
                type: 'success',
                text: res.data?.message || 'Role baru berhasil ditambahkan.',
            });
            await loadData();
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal menambah role.',
            });
        }
    };

    const startEditRole = (roleItem) => {
        setEditingRoleId(roleItem.id);
        setEditRoleForm({
            role_name: roleItem.role_name || '',
            description: roleItem.description || '',
            is_active: roleItem.is_active !== 0 && roleItem.is_active !== false,
        });
    };

    const cancelEditRole = () => {
        setEditingRoleId(null);
        setEditRoleForm({ role_name: '', description: '', is_active: true });
    };

    const handleSaveRole = async (roleId) => {
        if (!editRoleForm.role_name.trim()) return;
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.put(`/api/superadmin/roles/${roleId}`, {
                role_name: editRoleForm.role_name.trim(),
                description: editRoleForm.description.trim() || null,
                is_active: editRoleForm.is_active,
            });
            cancelEditRole();
            setFeedback({
                type: 'success',
                text: res.data?.message || 'Role berhasil diperbarui.',
            });
            await loadData();
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal memperbarui role.',
            });
        }
    };

    const handleDeleteRole = async (roleId, roleName) => {
        if (!confirm(`Hapus role "${roleName}"?`)) return;
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.delete(`/api/superadmin/roles/${roleId}`);
            if (editingRoleId === roleId) cancelEditRole();
            setFeedback({
                type: 'success',
                text: res.data?.message || `Role "${roleName}" berhasil dihapus.`,
            });
            await loadData();
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal menghapus role.',
            });
        }
    };

    const handleTogglePermission = (roleName, permKey) => {
        setPermData((prev) => {
            const currentRolePerms = prev.matrix?.[roleName] || {};
            return {
                ...prev,
                matrix: {
                    ...prev.matrix,
                    [roleName]: {
                        ...currentRolePerms,
                        [permKey]: !currentRolePerms[permKey],
                    },
                },
            };
        });
    };

    const handleSaveRolePermissions = async (roleName) => {
        setSavingPermRole(roleName);
        setFeedback({ type: '', text: '' });
        try {
            const permissions = permData.matrix?.[roleName] || {};
            const res = await apiClient.put(
                `/api/superadmin/permissions/${encodeURIComponent(roleName)}`,
                { permissions }
            );
            setFeedback({
                type: 'success',
                text: res.data?.message || `Permission ${roleName} tersimpan.`,
            });
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal menyimpan permission.',
            });
        } finally {
            setSavingPermRole('');
        }
    };

    const handleSaveWebsiteContent = async (contentKey) => {
        const draft = contentDrafts[contentKey];
        if (!draft?.title?.trim()) return;

        setSavingContentKey(contentKey);
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.put(
                `/api/superadmin/content/${encodeURIComponent(contentKey)}`,
                draft
            );
            setFeedback({
                type: 'success',
                text: res.data?.message || 'Konten website berhasil diperbarui.',
            });
            await loadData();
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal memperbarui konten website.',
            });
        } finally {
            setSavingContentKey('');
        }
    };

    const pendingInvitationsCount = invitations.filter(
        (i) => i.status === 'pending_approval'
    ).length;

    const kpis = overview?.kpis || {};

    return (
        <div className="min-h-screen bg-[#070c16] text-slate-100 flex items-stretch text-left">
            <SuperAdminSidebar
                currentUser={currentUser}
                activeTab={activeTab}
                onSelectTab={setActiveTab}
                onLogout={handleLogout}
                pendingCount={pendingInvitationsCount}
                mobileOpen={mobileMenuOpen}
                onCloseMobile={() => setMobileMenuOpen(false)}
            />

            <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen(true)}
                            className="lg:hidden p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
                            aria-label="Buka menu navigasi"
                        >
                            <Menu className="w-4 h-4" />
                        </button>
                        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300 shrink-0">
                            <Shield className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-400">
                                {TAB_LABELS[activeTab] || 'Dashboard'}
                            </div>
                            <h1 className="text-xl font-bold text-white truncate">
                                Control Center SuperAdmin
                            </h1>
                            <p className="text-xs text-slate-400">
                                Masuk sebagai {currentUser?.nama || 'SuperAdmin'} — otoritas penuh pengguna, role, permission, konten web, dan analitik sistem.
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={loadData}
                        disabled={loading}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer shrink-0"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                        <span>Muat Ulang</span>
                    </button>
                </div>

                {feedback.text && (
                    <div
                        className={`px-4 py-3 rounded-xl text-xs border ${feedback.type === 'error'
                                ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                            }`}
                    >
                        {feedback.text}
                    </div>
                )}

                {/* KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4 flex items-center justify-between">
                        <div>
                            <div className="text-xs text-slate-400">Total Pengguna</div>
                            <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                                {kpis.total_users ?? users.length}
                            </div>
                            <div className="text-[11px] text-emerald-400 mt-1">
                                {kpis.active_users ?? 0} aktif · {kpis.inactive_users ?? 0} nonaktif
                            </div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-400 flex items-center justify-center">
                            <Users className="w-5 h-5" />
                        </div>
                    </div>

                    <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4 flex items-center justify-between">
                        <div>
                            <div className="text-xs text-slate-400">Total Proyek</div>
                            <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                                {kpis.total_projects ?? projects.length}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1">
                                Rata-rata progres {kpis.avg_progress ?? 0}%
                            </div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                            <Building2 className="w-5 h-5" />
                        </div>
                    </div>

                    <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4 flex items-center justify-between">
                        <div>
                            <div className="text-xs text-slate-400">Sisa MOS Lintas Proyek</div>
                            <div className="text-2xl font-bold text-sky-300 mt-1 tabular-nums">
                                {kpis.total_mos_sisa ?? 0}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1">
                                {kpis.total_mos_items ?? 0} catatan material
                            </div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
                            <Package className="w-5 h-5" />
                        </div>
                    </div>

                    <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4 flex items-center justify-between">
                        <div>
                            <div className="text-xs text-slate-400">Laporan & Undangan</div>
                            <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">
                                {kpis.total_progress_reports ?? 0}
                            </div>
                            <div className="text-[11px] text-amber-400 mt-1">
                                {pendingInvitationsCount} undangan menunggu
                            </div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                            <TrendingUp className="w-5 h-5" />
                        </div>
                    </div>
                </div>

                {/* TAB 1: DASHBOARD OVERVIEW & SYSTEM ANALYTICS */}
                {activeTab === 'overview' && (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                            {/* Grafik Pertumbuhan Pengguna & Proyek */}
                            <div className="xl:col-span-7 bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                                <h2 className="text-sm font-semibold text-white mb-1">
                                    Pertumbuhan Pengguna & Proyek Bulanan
                                </h2>
                                <p className="text-xs text-slate-400 mb-4">
                                    Tren pendaftaran akun baru dan penambahan proyek pada sistem SIMPRO.
                                </p>
                                {(overview.growth_series || []).length === 0 ? (
                                    <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                                        Belum ada data historis bulanan yang tercatat.
                                    </div>
                                ) : (
                                    <div className="h-64 w-full">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <AreaChart data={overview.growth_series}>
                                                <defs>
                                                    <linearGradient id="colorUser" x1="0" y1="0" x2="0" y2="1">
                                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                                    </linearGradient>
                                                    <linearGradient id="colorProyek" x1="0" y1="0" x2="0" y2="1">
                                                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                                                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                                    </linearGradient>
                                                </defs>
                                                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                                                <XAxis dataKey="bulan" stroke="#94a3b8" fontSize={11} />
                                                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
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
                                                    dataKey="pengguna"
                                                    name="Pengguna Baru"
                                                    stroke="#3b82f6"
                                                    fillOpacity={1}
                                                    fill="url(#colorUser)"
                                                />
                                                <Area
                                                    type="monotone"
                                                    dataKey="proyek"
                                                    name="Proyek Baru"
                                                    stroke="#10b981"
                                                    fillOpacity={1}
                                                    fill="url(#colorProyek)"
                                                />
                                            </AreaChart>
                                        </ResponsiveContainer>
                                    </div>
                                )}
                            </div>

                            {/* Distribusi Pengguna Berdasarkan Role */}
                            <div className="xl:col-span-5 bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                                <h2 className="text-sm font-semibold text-white mb-1">
                                    Distribusi Pengguna Berdasarkan Role
                                </h2>
                                <p className="text-xs text-slate-400 mb-4">
                                    Komposisi seluruh akun berdasarkan posisi / peran sistem.
                                </p>
                                {(overview.role_distribution || []).length === 0 ? (
                                    <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                                        Belum ada data distribusi role.
                                    </div>
                                ) : (
                                    <div className="h-64 w-full">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <PieChart>
                                                <Pie
                                                    data={overview.role_distribution}
                                                    dataKey="value"
                                                    nameKey="name"
                                                    cx="50%"
                                                    cy="50%"
                                                    innerRadius={52}
                                                    outerRadius={82}
                                                    paddingAngle={3}
                                                >
                                                    {overview.role_distribution.map((entry, idx) => (
                                                        <Cell
                                                            key={entry.name}
                                                            fill={PIE_COLORS[idx % PIE_COLORS.length]}
                                                        />
                                                    ))}
                                                </Pie>
                                                <Tooltip
                                                    contentStyle={{
                                                        backgroundColor: '#0b1220',
                                                        borderColor: '#334155',
                                                        borderRadius: '12px',
                                                        fontSize: '12px',
                                                    }}
                                                />
                                                <Legend wrapperStyle={{ fontSize: '11px' }} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Progres Seluruh Proyek */}
                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h2 className="text-sm font-semibold text-white">
                                        Capaian Progres Seluruh Proyek (%)
                                    </h2>
                                    <p className="text-xs text-slate-400">
                                        Perbandingan realisasi progres terkini antar proyek aktif.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('projects')}
                                    className="text-xs text-blue-400 hover:text-blue-300 cursor-pointer"
                                >
                                    Lihat detail proyek
                                </button>
                            </div>
                            {projects.length === 0 ? (
                                <p className="text-xs text-slate-500 py-8 text-center">
                                    Belum ada proyek terdaftar.
                                </p>
                            ) : (
                                <div className="h-64 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart
                                            data={projects.map((p) => ({
                                                nama: p.nama_proyek,
                                                progres: Number(p.persentase_progres || 0),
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
                                                fill="#3b82f6"
                                                radius={[6, 6, 0, 0]}
                                            />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* TAB 2: PERMINTAAN UNDANGAN */}
                {activeTab === 'invitations' && (
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-3 py-3">Proyek</th>
                                    <th className="px-3 py-3">PM Pengundang</th>
                                    <th className="px-3 py-3">Email Calon Anggota</th>
                                    <th className="px-3 py-3">Role Diminta / Final</th>
                                    <th className="px-3 py-3">Tanggal</th>
                                    <th className="px-3 py-3">Status</th>
                                    <th className="px-3 py-3">Aksi SuperAdmin</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {invitations.map((inv) => {
                                    const selectedRole =
                                        roleOverrides[inv.id] ??
                                        inv.approved_role_code ??
                                        inv.requested_role_code;
                                    const isPending = inv.status === 'pending_approval';
                                    const inviteRoleChoices = Array.from(
                                        new Set([...(selectedRole ? [selectedRole] : []), ...roleOptions])
                                    );
                                    return (
                                        <tr key={inv.id} className="hover:bg-slate-900/40">
                                            <td className="px-3 py-3 font-medium text-white">
                                                {inv.nama_proyek}
                                            </td>
                                            <td className="px-3 py-3">{inv.invited_by_nama || '-'}</td>
                                            <td className="px-3 py-3 break-all">{inv.invited_email}</td>
                                            <td className="px-3 py-3 space-y-1">
                                                <div>
                                                    Diminta:{' '}
                                                    <span className="text-slate-200">
                                                        {inv.requested_role_code}
                                                    </span>
                                                </div>
                                                {isPending ? (
                                                    <div className="flex items-center gap-1">
                                                        <Edit3 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                                                        <select
                                                            value={selectedRole}
                                                            onChange={(e) =>
                                                                setRoleOverrides((prev) => ({
                                                                    ...prev,
                                                                    [inv.id]: e.target.value,
                                                                }))
                                                            }
                                                            className="bg-[#131c2e] border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                                                        >
                                                            {inviteRoleChoices.map((r) => (
                                                                <option key={r} value={r}>
                                                                    {r}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                ) : (
                                                    <div>
                                                        Final:{' '}
                                                        <strong className="text-emerald-300">
                                                            {inv.approved_role_code || '-'}
                                                        </strong>
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 whitespace-nowrap">
                                                {inv.created_at
                                                    ? new Date(inv.created_at).toLocaleDateString('id-ID')
                                                    : '-'}
                                            </td>
                                            <td className="px-3 py-3">
                                                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-200 whitespace-nowrap">
                                                    {inv.status}
                                                </span>
                                                {inv.rejection_reason && (
                                                    <div className="text-[11px] text-rose-300 mt-1">
                                                        Alasan: {inv.rejection_reason}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-3 py-3">
                                                {isPending ? (
                                                    <div className="space-y-1.5 min-w-[175px]">
                                                        <div className="flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleReview(
                                                                        inv.id,
                                                                        'approve',
                                                                        inv.requested_role_code
                                                                    )
                                                                }
                                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium cursor-pointer"
                                                            >
                                                                <Check className="w-3.5 h-3.5" />
                                                                <span>Setujui</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleReview(
                                                                        inv.id,
                                                                        'reject',
                                                                        inv.requested_role_code
                                                                    )
                                                                }
                                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium cursor-pointer"
                                                            >
                                                                <X className="w-3.5 h-3.5" />
                                                                <span>Tolak</span>
                                                            </button>
                                                        </div>
                                                        <input
                                                            type="text"
                                                            placeholder="Alasan tolak (opsional)"
                                                            value={rejectReasons[inv.id] || ''}
                                                            onChange={(e) =>
                                                                setRejectReasons((prev) => ({
                                                                    ...prev,
                                                                    [inv.id]: e.target.value,
                                                                }))
                                                            }
                                                            className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-200"
                                                        />
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-500">Selesai ditinjau</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                                {invitations.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                                            Belum ada permintaan undangan.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* TAB 3: USER MANAGEMENT */}
                {activeTab === 'users' && (
                    <div className="space-y-4">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="relative flex-1 min-w-[220px]">
                                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={userSearch}
                                    onChange={(e) => setUserSearch(e.target.value)}
                                    placeholder="Cari nama, email, atau posisi pengguna..."
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl pl-10 pr-3.5 py-2 text-xs text-white"
                                />
                            </div>
                            <select
                                value={userRoleFilter}
                                onChange={(e) => setUserRoleFilter(e.target.value)}
                                className="bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                            >
                                <option value="ALL">Semua Role ({users.length})</option>
                                <option value="SuperAdmin">SuperAdmin</option>
                                {roleOptions.map((r) => (
                                    <option key={r} value={r}>
                                        {r}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-x-auto">
                            <table className="w-full text-left text-xs text-slate-300">
                                <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                    <tr>
                                        <th className="px-3 py-3">Nama</th>
                                        <th className="px-3 py-3">Email</th>
                                        <th className="px-3 py-3">Role Sistem</th>
                                        <th className="px-3 py-3">Posisi Default</th>
                                        <th className="px-3 py-3">Proyek Aktif</th>
                                        <th className="px-3 py-3">Status Akun</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {filteredUsers.map((u) => {
                                        const userRoleChoices = Array.from(
                                            new Set([...(u.posisi ? [u.posisi] : []), ...roleOptions])
                                        );
                                        return (
                                            <tr key={u.id}>
                                                <td className="px-3 py-3 font-medium text-white">{u.nama}</td>
                                                <td className="px-3 py-3 break-all">{u.email}</td>
                                                <td className="px-3 py-3">
                                                    <select
                                                        value={u.role || 'user'}
                                                        onChange={(e) =>
                                                            handleUserRoleChange(
                                                                u.id,
                                                                e.target.value,
                                                                undefined,
                                                                undefined
                                                            )
                                                        }
                                                        className="bg-[#131c2e] border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                                                    >
                                                        <option value="user">user</option>
                                                        <option value="SuperAdmin">SuperAdmin</option>
                                                    </select>
                                                </td>
                                                <td className="px-3 py-3">
                                                    <select
                                                        value={u.posisi || roleOptions[0] || 'Project Manager'}
                                                        onChange={(e) =>
                                                            handleUserRoleChange(
                                                                u.id,
                                                                undefined,
                                                                e.target.value,
                                                                undefined
                                                            )
                                                        }
                                                        className="bg-[#131c2e] border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                                                    >
                                                        {userRoleChoices.map((r) => (
                                                            <option key={r} value={r}>
                                                                {r}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </td>
                                                <td className="px-3 py-3">
                                                    {(u.memberships || []).length > 0
                                                        ? u.memberships
                                                            .map((m) => `${m.nama_proyek} (${m.role_code})`)
                                                            .join(', ')
                                                        : '-'}
                                                </td>
                                                <td className="px-3 py-3">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleUserRoleChange(
                                                                u.id,
                                                                undefined,
                                                                undefined,
                                                                !u.is_active
                                                            )
                                                        }
                                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${u.is_active
                                                                ? 'bg-emerald-500/15 text-emerald-300'
                                                                : 'bg-rose-500/15 text-rose-300'
                                                            }`}
                                                    >
                                                        {u.is_active ? 'Aktif' : 'Nonaktif'}
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* TAB 4: ROLE MANAGEMENT */}
                {activeTab === 'roles' && (
                    <div className="space-y-4">
                        <form
                            onSubmit={handleCreateRole}
                            className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-end"
                        >
                            <div>
                                <label className="block text-[11px] text-slate-400 mb-1">
                                    Nama Role Baru
                                </label>
                                <input
                                    type="text"
                                    value={newRoleName}
                                    onChange={(e) => setNewRoleName(e.target.value)}
                                    placeholder="Contoh: Site Engineer"
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] text-slate-400 mb-1">
                                    Deskripsi Tugas (Opsional)
                                </label>
                                <input
                                    type="text"
                                    value={newRoleDesc}
                                    onChange={(e) => setNewRoleDesc(e.target.value)}
                                    placeholder="Ringkasan tanggung jawab role"
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                />
                            </div>
                            <button
                                type="submit"
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                                <span>Tambah Role</span>
                            </button>
                        </form>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-x-auto">
                            <table className="w-full text-left text-xs text-slate-300">
                                <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                    <tr>
                                        <th className="px-3 py-3">Nama Role</th>
                                        <th className="px-3 py-3">Deskripsi</th>
                                        <th className="px-3 py-3">Status</th>
                                        <th className="px-3 py-3">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {roles.map((r) => {
                                        const isEditing = editingRoleId === r.id;
                                        const isActive = r.is_active !== 0 && r.is_active !== false;
                                        return (
                                            <tr key={r.id}>
                                                <td className="px-3 py-3 font-medium text-white">
                                                    {isEditing ? (
                                                        <input
                                                            type="text"
                                                            value={editRoleForm.role_name}
                                                            onChange={(e) =>
                                                                setEditRoleForm((prev) => ({
                                                                    ...prev,
                                                                    role_name: e.target.value,
                                                                }))
                                                            }
                                                            className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                                                        />
                                                    ) : (
                                                        r.role_name
                                                    )}
                                                </td>
                                                <td className="px-3 py-3">
                                                    {isEditing ? (
                                                        <input
                                                            type="text"
                                                            value={editRoleForm.description}
                                                            onChange={(e) =>
                                                                setEditRoleForm((prev) => ({
                                                                    ...prev,
                                                                    description: e.target.value,
                                                                }))
                                                            }
                                                            className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                                                        />
                                                    ) : (
                                                        r.description || '-'
                                                    )}
                                                </td>
                                                <td className="px-3 py-3">
                                                    {isEditing ? (
                                                        <label className="inline-flex items-center gap-1.5 text-xs">
                                                            <input
                                                                type="checkbox"
                                                                checked={editRoleForm.is_active}
                                                                onChange={(e) =>
                                                                    setEditRoleForm((prev) => ({
                                                                        ...prev,
                                                                        is_active: e.target.checked,
                                                                    }))
                                                                }
                                                            />
                                                            <span>Aktif</span>
                                                        </label>
                                                    ) : (
                                                        <span
                                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${isActive
                                                                    ? 'bg-emerald-500/15 text-emerald-300'
                                                                    : 'bg-rose-500/15 text-rose-300'
                                                                }`}
                                                        >
                                                            {isActive ? 'Aktif' : 'Nonaktif'}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-3">
                                                    {isEditing ? (
                                                        <div className="flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleSaveRole(r.id)}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium cursor-pointer"
                                                            >
                                                                <Save className="w-3.5 h-3.5" />
                                                                <span>Simpan</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={cancelEditRole}
                                                                className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 cursor-pointer"
                                                            >
                                                                Batal
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div className="flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => startEditRole(r)}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 font-medium cursor-pointer"
                                                            >
                                                                <Edit3 className="w-3.5 h-3.5" />
                                                                <span>Edit</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleDeleteRole(r.id, r.role_name)
                                                                }
                                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 font-medium cursor-pointer"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                                <span>Hapus</span>
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {roles.length === 0 && (
                                        <tr>
                                            <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                                                Belum ada data role di database.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* TAB 5: PERMISSION MANAGEMENT */}
                {activeTab === 'permissions' && (
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4 overflow-x-auto">
                        <div>
                            <h2 className="text-sm font-semibold text-white">
                                Matriks Hak Akses (Role & Permission Management)
                            </h2>
                            <p className="text-xs text-slate-400">
                                Atur izin operasional setiap role proyek. SuperAdmin selalu memiliki seluruh hak akses tingkat sistem.
                            </p>
                        </div>

                        <table className="w-full text-left text-xs text-slate-300 border-collapse">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-3 py-3">Modul / Hak Akses</th>
                                    {(permData.roles || []).map((roleName) => (
                                        <th key={roleName} className="px-3 py-3 text-center">
                                            {roleName}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {(permData.catalog || []).map((perm) => (
                                    <tr key={perm.key} className="hover:bg-slate-900/40">
                                        <td className="px-3 py-3">
                                            <div className="font-medium text-white">{perm.label}</div>
                                            <div className="text-[11px] font-mono text-slate-500">
                                                {perm.group} · {perm.key}
                                            </div>
                                        </td>
                                        {(permData.roles || []).map((roleName) => {
                                            const checked = Boolean(
                                                permData.matrix?.[roleName]?.[perm.key]
                                            );
                                            return (
                                                <td key={roleName} className="px-3 py-3 text-center">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleTogglePermission(roleName, perm.key)
                                                        }
                                                        className={`inline-flex items-center justify-center p-1.5 rounded-lg transition cursor-pointer ${checked
                                                                ? 'text-emerald-400 bg-emerald-500/15'
                                                                : 'text-slate-500 bg-slate-800/60 hover:text-slate-300'
                                                            }`}
                                                        aria-label={`${roleName} - ${perm.label}`}
                                                    >
                                                        {checked ? (
                                                            <CheckSquare className="w-4 h-4" />
                                                        ) : (
                                                            <Square className="w-4 h-4" />
                                                        )}
                                                    </button>
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="bg-[#131c2e]/70">
                                    <td className="px-3 py-3 text-xs text-slate-400">
                                        Simpan perubahan per kolom role
                                    </td>
                                    {(permData.roles || []).map((roleName) => (
                                        <td key={roleName} className="px-3 py-3 text-center">
                                            <button
                                                type="button"
                                                disabled={savingPermRole === roleName}
                                                onClick={() => handleSaveRolePermissions(roleName)}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                                            >
                                                <Save className="w-3.5 h-3.5" />
                                                <span>
                                                    {savingPermRole === roleName ? 'Menyimpan...' : 'Simpan'}
                                                </span>
                                            </button>
                                        </td>
                                    ))}
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                )}

                {/* TAB 6: WEBSITE CONTENT MANAGEMENT */}
                {activeTab === 'content' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        {contents.length === 0 ? (
                            <div className="lg:col-span-2 bg-[#0e1626] border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">
                                Tabel site_contents belum memiliki data. Jalankan migrasi 03_superadmin_rbac_cms.sql terlebih dahulu.
                            </div>
                        ) : (
                            contents.map((item) => {
                                const draft = contentDrafts[item.content_key] || {};
                                return (
                                    <div
                                        key={item.content_key}
                                        className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-3"
                                    >
                                        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                                            <div className="flex items-center gap-2">
                                                <Globe className="w-4 h-4 text-blue-400" />
                                                <span className="text-sm font-semibold text-white">
                                                    {item.section_label}
                                                </span>
                                            </div>
                                            <span className="text-[11px] font-mono text-slate-500">
                                                #{item.content_key}
                                            </span>
                                        </div>

                                        <div>
                                            <label className="block text-[11px] text-slate-400 mb-1">
                                                Judul Utama *
                                            </label>
                                            <input
                                                type="text"
                                                value={draft.title || ''}
                                                onChange={(e) =>
                                                    setContentDrafts((prev) => ({
                                                        ...prev,
                                                        [item.content_key]: {
                                                            ...prev[item.content_key],
                                                            title: e.target.value,
                                                        },
                                                    }))
                                                }
                                                className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-[11px] text-slate-400 mb-1">
                                                Subjudul
                                            </label>
                                            <input
                                                type="text"
                                                value={draft.subtitle || ''}
                                                onChange={(e) =>
                                                    setContentDrafts((prev) => ({
                                                        ...prev,
                                                        [item.content_key]: {
                                                            ...prev[item.content_key],
                                                            subtitle: e.target.value,
                                                        },
                                                    }))
                                                }
                                                className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-[11px] text-slate-400 mb-1">
                                                Isi Konten / Deskripsi
                                            </label>
                                            <textarea
                                                rows={3}
                                                value={draft.body || ''}
                                                onChange={(e) =>
                                                    setContentDrafts((prev) => ({
                                                        ...prev,
                                                        [item.content_key]: {
                                                            ...prev[item.content_key],
                                                            body: e.target.value,
                                                        },
                                                    }))
                                                }
                                                className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                            />
                                        </div>

                                        <div className="flex items-center justify-between pt-1">
                                            <span className="text-[11px] text-slate-500">
                                                {item.updated_by_nama
                                                    ? `Diperbarui oleh ${item.updated_by_nama}`
                                                    : 'Konten default sistem'}
                                            </span>
                                            <button
                                                type="button"
                                                disabled={savingContentKey === item.content_key}
                                                onClick={() =>
                                                    handleSaveWebsiteContent(item.content_key)
                                                }
                                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                                            >
                                                <Save className="w-3.5 h-3.5" />
                                                <span>
                                                    {savingContentKey === item.content_key
                                                        ? 'Menyimpan...'
                                                        : 'Simpan Konten'}
                                                </span>
                                            </button>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}

                {/* TAB 7: SELURUH PROYEK */}
                {activeTab === 'projects' && (
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-3 py-3">Nama Proyek</th>
                                    <th className="px-3 py-3">Lokasi</th>
                                    <th className="px-3 py-3">Status</th>
                                    <th className="px-3 py-3">Progres</th>
                                    <th className="px-3 py-3">Bangunan</th>
                                    <th className="px-3 py-3">Anggota Aktif</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {projects.map((p) => (
                                    <tr key={p.id}>
                                        <td className="px-3 py-3 font-medium text-white">{p.nama_proyek}</td>
                                        <td className="px-3 py-3">{p.lokasi || '-'}</td>
                                        <td className="px-3 py-3">{p.status || '-'}</td>
                                        <td className="px-3 py-3 text-emerald-400 font-semibold">
                                            {Number(p.persentase_progres || 0)}%
                                        </td>
                                        <td className="px-3 py-3">{p.total_bangunan ?? 0}</td>
                                        <td className="px-3 py-3">{p.total_anggota ?? 0}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* TAB 8: MOS LINTAS PROYEK */}
                {activeTab === 'mos' && (
                    <div className="space-y-4">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="text-xs text-slate-300">
                                Monitoring stok Material On Site (MOS) di seluruh proyek terdaftar.
                            </div>
                            <select
                                value={mosProjectFilter}
                                onChange={(e) => setMosProjectFilter(e.target.value)}
                                className="bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                            >
                                <option value="ALL">Semua Proyek</option>
                                {projects.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.nama_proyek}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-x-auto">
                            <table className="w-full text-left text-xs text-slate-300">
                                <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                    <tr>
                                        <th className="px-3 py-3">Proyek</th>
                                        <th className="px-3 py-3">Kode</th>
                                        <th className="px-3 py-3">Nama Material</th>
                                        <th className="px-3 py-3">Masuk</th>
                                        <th className="px-3 py-3">Terpakai</th>
                                        <th className="px-3 py-3">Sisa</th>
                                        <th className="px-3 py-3">Satuan</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {filteredCrossMos.map((m) => {
                                        const masuk = Number(m.jumlah_masuk || 0);
                                        const terpakai = Number(m.jumlah_terpakai || 0);
                                        const sisa = Number((masuk - terpakai).toFixed(2));
                                        return (
                                            <tr key={m.id}>
                                                <td className="px-3 py-3 font-medium text-white">
                                                    {m.nama_proyek || `Proyek #${m.proyek_id}`}
                                                </td>
                                                <td className="px-3 py-3 font-mono text-[11px] text-slate-400">
                                                    {m.kode_material || '-'}
                                                </td>
                                                <td className="px-3 py-3">{m.nama_material}</td>
                                                <td className="px-3 py-3 text-blue-400 tabular-nums">
                                                    {masuk}
                                                </td>
                                                <td className="px-3 py-3 text-amber-300 tabular-nums">
                                                    {terpakai}
                                                </td>
                                                <td className="px-3 py-3 text-emerald-400 font-semibold tabular-nums">
                                                    {sisa}
                                                </td>
                                                <td className="px-3 py-3">{m.satuan || '-'}</td>
                                            </tr>
                                        );
                                    })}
                                    {filteredCrossMos.length === 0 && (
                                        <tr>
                                            <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                                                Belum ada data MOS pada filter proyek ini.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* TAB 9: SYSTEM ANALYTICS & AUDIT LOG */}
                {activeTab === 'logs' && (
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-3 py-3">Waktu</th>
                                    <th className="px-3 py-3">Aktor</th>
                                    <th className="px-3 py-3">Aksi</th>
                                    <th className="px-3 py-3">Proyek</th>
                                    <th className="px-3 py-3">Detail</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {logs.map((l) => (
                                    <tr key={l.id}>
                                        <td className="px-3 py-3 whitespace-nowrap">
                                            {l.created_at
                                                ? new Date(l.created_at).toLocaleString('id-ID')
                                                : '-'}
                                        </td>
                                        <td className="px-3 py-3">
                                            {l.actor_nama || l.actor_email || 'Sistem'}
                                        </td>
                                        <td className="px-3 py-3 font-mono text-[11px] text-blue-300">
                                            {l.action}
                                        </td>
                                        <td className="px-3 py-3">{l.nama_proyek || '-'}</td>
                                        <td className="px-3 py-3 font-mono text-[11px] text-slate-400">
                                            {typeof l.details === 'string'
                                                ? l.details
                                                : JSON.stringify(l.details || {})}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}