import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
    Edit3,
    Menu,
    Plus,
    RefreshCw,
    Save,
    Shield,
    Trash2,
    Search,
    Users,
    Building2,
    Package,
    TrendingUp,
    CheckSquare,
    Square,
    Globe,
    Lock,
    Ban,
    UserPlus,
    AlertTriangle,
    UserPen,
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
import AppSidebar from './AppSidebar';
import UserFormModal from './UserFormModal';
import ConfirmActionModal from './ConfirmActionModal';
import { useLogoutConfirmation } from '../context/logoutConfirmContext';
import { useProfileModal } from '../context/profileModalContext';
import { useToast } from '../context/toastContext';
import apiClient from '../api/axiosClient';
import {
    formatDateId,
    formatDateTimeId,
    formatNumberId,
    getInvitationStatusMeta,
    getActivityActionMeta,
    parseActivityDetailsToItems,
} from '../utils/formatters';
import {
    OFFICIAL_POSISI_LIST,
    POSISI_LABELS,
    normalizeSystemRole,
    normalizePosisiKey,
} from '../utils/roleRouting';
import TablePagination from './TablePagination';
import StableTableWrapper from './StableTableWrapper';
import useTablePagination from '../hooks/useTablePagination';

const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899'];

const TAB_LABELS = {
    overview: 'Dashboard Overview & System Analytics',
    invitations: 'Monitoring Undangan Proyek',
    users: 'User Management',
    roles: 'Role Management',
    permissions: 'Permission Management',
    content: 'Website Content Management',
    projects: 'Seluruh Proyek Sistem',
    mos: 'MOS Lintas Proyek',
    logs: 'System Analytics & Audit Log',
};

export default function SuperAdminPanel({ currentUser }) {
    const requestLogout = useLogoutConfirmation();
    const { openProfileModal } = useProfileModal();
    const { showSuccess, showWarning, notifyApiError } = useToast();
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

    // Filter & Pagination state for User Management
    const [userSearch, setUserSearch] = useState('');
    const [userRoleFilter, setUserRoleFilter] = useState('ALL');
    const [userPosisiFilter, setUserPosisiFilter] = useState('ALL');
    const [userStatusFilter, setUserStatusFilter] = useState('ALL');
    const [userPage, setUserPage] = useState(1);
    const [userLimit, setUserLimit] = useState(10);
    const [userPagination, setUserPagination] = useState({
        total: 0,
        page: 1,
        limit: 10,
        total_pages: 1,
    });
    const [usersLoading, setUsersLoading] = useState(false);

    // User Create / Edit Modal state
    const [userModalOpen, setUserModalOpen] = useState(false);
    const [userModalMode, setUserModalMode] = useState('create');
    const [editingUserId, setEditingUserId] = useState(null);
    const [userForm, setUserForm] = useState({
        nama: '',
        email: '',
        role: 'user',
        posisi: '',
        is_active: true,
    });
    const [userModalError, setUserModalError] = useState('');
    const [userModalFieldError, setUserModalFieldError] = useState(null);
    const [userSaving, setUserSaving] = useState(false);

    // User Delete Confirmation Modal state
    const [deleteUserTarget, setDeleteUserTarget] = useState(null);
    const [deleteUserRelations, setDeleteUserRelations] = useState(null);
    const [loadingRelations, setLoadingRelations] = useState(false);
    const [deletingUser, setDeletingUser] = useState(false);

    const [mosProjectFilter, setMosProjectFilter] = useState('ALL');

    // Server-side pagination state untuk Log Aktivitas
    const [logPage, setLogPage] = useState(1);
    const [logLimit, setLogLimit] = useState(10);
    const [logPagination, setLogPagination] = useState({
        total: 0,
        currentPage: 1,
        totalPages: 1,
        limit: 10,
    });
    const skipInitialLogsEffectRef = useRef(true);

    // Invitation filter/cancel state
    const [invitationStatusFilter, setInvitationStatusFilter] = useState('ALL');

    // User project-role assignment modal state
    const [assignModalUser, setAssignModalUser] = useState(null);
    const [assignProjectId, setAssignProjectId] = useState('');
    const [assignRoleCode, setAssignRoleCode] = useState('');

    // Role CRUD state
    const [newRoleName, setNewRoleName] = useState('');
    const [newRoleDesc, setNewRoleDesc] = useState('');
    const [newRolePerms, setNewRolePerms] = useState({});
    const [showNewRolePerms, setShowNewRolePerms] = useState(false);
    const [editingRoleId, setEditingRoleId] = useState(null);
    const [editRoleForm, setEditRoleForm] = useState({
        role_name: '',
        description: '',
        is_active: true,
        is_system: false,
        permissions: {},
    });

    // Permission saving state
    const [savingPermRole, setSavingPermRole] = useState('');

    // CMS editing state
    const [contentDrafts, setContentDrafts] = useState({});
    const [confirmState, setConfirmState] = useState({
        open: false,
        title: '',
        message: '',
        confirmLabel: 'Ya, Lanjutkan',
        tone: 'danger',
        loading: false,
        onConfirm: null,
    });
    const [savingContentKey, setSavingContentKey] = useState('');
    const skipInitialUsersDebounceRef = useRef(true);

    const loadUsers = useCallback(async (signal) => {
        setUsersLoading(true);
        try {
            const params = new URLSearchParams();
            if (userSearch.trim()) params.set('search', userSearch.trim());
            if (userRoleFilter !== 'ALL') params.set('role', userRoleFilter);
            if (userPosisiFilter !== 'ALL') params.set('posisi', userPosisiFilter);
            if (userStatusFilter !== 'ALL') params.set('status', userStatusFilter);
            params.set('page', String(userPage));
            params.set('limit', String(userLimit));

            const usrRes = await apiClient.get(
                `/api/superadmin/users?${params.toString()}`,
                signal ? { signal } : undefined
            );
            if (signal?.aborted) return;
            setUsers(usrRes.data?.data || []);
            if (usrRes.data?.pagination) {
                setUserPagination(usrRes.data.pagination);
            }
        } catch (err) {
            if (signal?.aborted || err?.code === 'ERR_CANCELED') return;
            const msg = err?.response?.data?.message || 'Gagal memuat daftar pengguna.';
            setFeedback({
                type: 'error',
                text: msg,
            });
            notifyApiError(err, msg, { replaceKey: 'superadmin-users-load' });
        } finally {
            if (!signal?.aborted) {
                setUsersLoading(false);
            }
        }
    }, [userSearch, userRoleFilter, userPosisiFilter, userStatusFilter, userPage, userLimit, notifyApiError]);

    const loadData = useCallback(async (signal) => {
        setLoading(true);
        setFeedback({ type: '', text: '' });
        const reqConfig = signal ? { signal } : undefined;
        try {
            const [ovRes, invRes, prjRes, logRes, rolesRes, permRes, cmsRes] =
                await Promise.all([
                    apiClient.get('/api/superadmin/overview', reqConfig).catch(() => ({ data: { data: null } })),
                    apiClient.get('/api/superadmin/invitations', reqConfig),
                    apiClient.get('/api/superadmin/projects', reqConfig),
                    apiClient.get('/api/superadmin/activity-logs?page=1&limit=10', reqConfig),
                    apiClient.get('/api/superadmin/roles', reqConfig).catch(() => ({ data: { data: [] } })),
                    apiClient
                        .get('/api/superadmin/permissions', reqConfig)
                        .catch(() => ({ data: { data: { catalog: [], roles: [], matrix: {} } } })),
                    apiClient.get('/api/superadmin/content', reqConfig).catch(() => ({ data: { data: [] } })),
                ]);
            if (signal?.aborted) return;

            if (ovRes.data?.data) setOverview(ovRes.data.data);
            setInvitations(invRes.data?.data || []);
            setProjects(prjRes.data?.data || []);
            const fetchedLogs = logRes.data?.data || [];
            setLogs(fetchedLogs);
            setLogPage(Number(logRes.data?.currentPage || 1));
            setLogPagination({
                total: Number(logRes.data?.total ?? fetchedLogs.length),
                currentPage: Number(logRes.data?.currentPage || 1),
                totalPages: Number(logRes.data?.totalPages || 1),
                limit: Number(logRes.data?.limit || 10),
            });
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
            await loadUsers(signal);
        } catch (err) {
            if (signal?.aborted || err?.code === 'ERR_CANCELED') return;
            const msg = err?.response?.data?.message || 'Gagal memuat data SuperAdmin.';
            setFeedback({
                type: 'error',
                text: msg,
            });
            notifyApiError(err, msg, { replaceKey: 'superadmin-load' });
        } finally {
            if (!signal?.aborted) {
                setLoading(false);
            }
        }
    }, [loadUsers, notifyApiError]);

    useEffect(() => {
        const controller = new AbortController();
        loadData(controller.signal);
        return () => controller.abort();
    }, [loadData]);

    useEffect(() => {
        if (skipInitialUsersDebounceRef.current) {
            skipInitialUsersDebounceRef.current = false;
            return undefined;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => {
            loadUsers(controller.signal);
        }, 250);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [loadUsers]);

    useEffect(() => {
        if (skipInitialLogsEffectRef.current) {
            skipInitialLogsEffectRef.current = false;
            return undefined;
        }
        const controller = new AbortController();
        apiClient
            .get(`/api/superadmin/activity-logs?page=${logPage}&limit=${logLimit}`, {
                signal: controller.signal,
            })
            .then((res) => {
                if (controller.signal.aborted) return;
                const fetched = res.data?.data || [];
                setLogs(fetched);
                setLogPagination({
                    total: Number(res.data?.total ?? fetched.length),
                    currentPage: Number(res.data?.currentPage || logPage),
                    totalPages: Number(res.data?.totalPages || 1),
                    limit: Number(res.data?.limit || logLimit),
                });
            })
            .catch(() => {});
        return () => controller.abort();
    }, [logPage, logLimit]);

    const handleLogout = () => {
        requestLogout();
    };

    const filteredInvitations = useMemo(() => {
        if (invitationStatusFilter === 'ALL') return invitations;
        return invitations.filter((i) => i.status === invitationStatusFilter);
    }, [invitations, invitationStatusFilter]);

    const posisiSelectOptions = useMemo(() => {
        const map = new Map();
        OFFICIAL_POSISI_LIST.forEach((code) => {
            map.set(code, POSISI_LABELS[code] || code);
        });
        roles
            .filter(
                (r) =>
                    r.is_active !== 0 &&
                    r.is_active !== false &&
                    normalizePosisiKey(r.posisi_code || r.role_name) !== 'super_admin'
            )
            .forEach((r) => {
                const code = normalizePosisiKey(r.posisi_code || r.role_name);
                if (code && !map.has(code)) {
                    map.set(code, r.role_name);
                }
            });
        return Array.from(map.entries()).map(([code, label]) => ({ code, label }));
    }, [roles]);

    const openCreateUserModal = () => {
        setUserModalMode('create');
        setEditingUserId(null);
        setUserForm({
            nama: '',
            email: '',
            role: 'user',
            posisi: '',
            is_active: true,
        });
        setUserModalError('');
        setUserModalFieldError(null);
        setUserModalOpen(true);
    };

    const openEditUserModal = (u) => {
        const sysRole = normalizeSystemRole(u.role) === 'super_admin' ? 'super_admin' : 'user';
        setUserModalMode('edit');
        setEditingUserId(u.id);
        setUserForm({
            nama: u.nama || '',
            email: u.email || '',
            role: sysRole,
            posisi: sysRole === 'super_admin' ? '' : normalizePosisiKey(u.posisi) || '',
            is_active: Boolean(u.is_active),
        });
        setUserModalError('');
        setUserModalFieldError(null);
        setUserModalOpen(true);
    };

    const handleUserModalSubmit = async (formPayload) => {
        setUserModalError('');
        setUserModalFieldError(null);
        setUserSaving(true);
        try {
            const payload = {
                nama: formPayload.nama,
                email: formPayload.email,
                role: formPayload.role,
                posisi: formPayload.role === 'super_admin' ? null : formPayload.posisi || null,
                is_active: Boolean(formPayload.is_active),
            };
            if (userModalMode === 'create' || (formPayload.password && formPayload.password.trim() !== '')) {
                payload.password = formPayload.password;
            }

            let res;
            if (userModalMode === 'create') {
                res = await apiClient.post('/api/superadmin/users', payload);
            } else {
                res = await apiClient.put(`/api/superadmin/users/${editingUserId}`, payload);
            }

            setUserModalOpen(false);
            const okMsg = res.data?.message || 'Data pengguna berhasil disimpan.';
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg);
            await loadData();
        } catch (err) {
            const msg = err?.response?.data?.message || 'Gagal menyimpan data pengguna.';
            const field = err?.response?.data?.field || null;
            setUserModalError(msg);
            setUserModalFieldError(field ? { field, message: msg } : null);
            notifyApiError(err, msg);
        } finally {
            setUserSaving(false);
        }
    };

    const openDeleteUserModal = async (u) => {
        setDeleteUserTarget(u);
        setDeleteUserRelations(null);
        setLoadingRelations(true);
        try {
            const res = await apiClient.get(`/api/superadmin/users/${u.id}/relations`);
            setDeleteUserRelations(res.data?.data || null);
        } catch (err) {
            setDeleteUserRelations({
                relations: { projects: 0, invitations: 0, reports: 0, activities: 0, total: 0 },
                recommended_mode: 'soft_delete',
                error: err?.response?.data?.message || 'Gagal memuat detail relasi.',
            });
        } finally {
            setLoadingRelations(false);
        }
    };

    const handleConfirmDeleteUser = async () => {
        if (!deleteUserTarget) return;
        setDeletingUser(true);
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.delete(`/api/superadmin/users/${deleteUserTarget.id}`);
            setDeleteUserTarget(null);
            setDeleteUserRelations(null);
            const okMsg = res.data?.message || 'Akun pengguna berhasil diproses.';
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg);
            await loadData();
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Gagal menghapus akun pengguna.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
            setDeleteUserTarget(null);
        } finally {
            setDeletingUser(false);
        }
    };

    const filteredCrossMos = useMemo(() => {
        const list = overview?.cross_project_mos || [];
        if (mosProjectFilter === 'ALL') return list;
        return list.filter((m) => String(m.proyek_id) === String(mosProjectFilter));
    }, [overview, mosProjectFilter]);

    const invPagination = useTablePagination(filteredInvitations, {
        resetKey: invitationStatusFilter,
    });
    const rolesPagination = useTablePagination(roles);
    const permPagination = useTablePagination(permData.catalog || []);
    const projectsPagination = useTablePagination(projects);
    const crossMosPagination = useTablePagination(filteredCrossMos, {
        resetKey: mosProjectFilter,
    });

    const handleCancelInvitationByAdmin = (invitation) => {
        setConfirmState({
            open: true,
            title: 'Konfirmasi Batalkan Undangan',
            message: `Batalkan undangan untuk ${invitation.invited_email} pada proyek "${invitation.nama_proyek}"?`,
            confirmLabel: 'Ya, Batalkan Undangan',
            tone: 'warning',
            loading: false,
            onConfirm: async () => {
                setConfirmState((prev) => ({ ...prev, loading: true }));
                setFeedback({ type: '', text: '' });
                try {
                    const res = await apiClient.post(
                        `/api/superadmin/invitations/${invitation.id}/review`,
                        {
                            decision: 'cancel',
                            rejection_reason: 'Dibatalkan oleh SuperAdmin',
                        }
                    );
                    const okMsg = res.data?.message || 'Undangan berhasil dibatalkan.';
                    setFeedback({
                        type: 'success',
                        text: okMsg,
                    });
                    showSuccess(okMsg);
                    await loadData();
                } catch (err) {
                    const errMsg = err?.response?.data?.message || 'Gagal membatalkan undangan.';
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

    const handleUserRoleChange = async (userId, nextRole, nextPosisi, nextActive, projectId = null) => {
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.patch(`/api/superadmin/users/${userId}/role`, {
                ...(nextRole !== undefined ? { role: nextRole } : {}),
                ...(nextPosisi !== undefined ? { posisi: nextPosisi } : {}),
                ...(nextActive !== undefined ? { is_active: nextActive } : {}),
                ...(projectId ? { project_id: Number(projectId) } : {}),
            });
            const updated = res.data?.data;
            const detailText = updated
                ? ` (${updated.role}${updated.role === 'user' ? ` · ${updated.posisi_label || updated.posisi || 'Belum Ditentukan'}` : ''})`
                : '';
            const okMsg = `${res.data?.message || 'Role dan posisi pengguna berhasil diperbarui.'}${detailText}`;
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg);
            await loadData();
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Gagal memperbarui role pengguna.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        }
    };

    const handleAssignProjectRoleSubmit = async (e) => {
        e.preventDefault();
        if (!assignModalUser || !assignProjectId || !assignRoleCode) return;
        await handleUserRoleChange(
            assignModalUser.id,
            undefined,
            assignRoleCode,
            undefined,
            assignProjectId
        );
        setAssignModalUser(null);
        setAssignProjectId('');
        setAssignRoleCode('');
    };

    const handleCreateRole = async (e) => {
        e.preventDefault();
        if (!newRoleName.trim()) {
            showWarning('Nama role wajib diisi.');
            return;
        }
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.post('/api/superadmin/roles', {
                role_name: newRoleName.trim(),
                description: newRoleDesc.trim() || null,
                ...(Object.keys(newRolePerms).length > 0 ? { permissions: newRolePerms } : {}),
            });
            setNewRoleName('');
            setNewRoleDesc('');
            setNewRolePerms({});
            setShowNewRolePerms(false);
            const okMsg = res.data?.message || 'Role baru berhasil ditambahkan.';
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg);
            await loadData();
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Gagal menambah role.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        }
    };

    const startEditRole = (roleItem) => {
        setEditingRoleId(roleItem.id);
        setEditRoleForm({
            role_name: roleItem.role_name || '',
            description: roleItem.description || '',
            is_active: roleItem.is_active !== 0 && roleItem.is_active !== false,
            is_system: Boolean(roleItem.is_system),
            permissions: roleItem.permissions || permData.matrix?.[roleItem.role_name] || {},
        });
    };

    const cancelEditRole = () => {
        setEditingRoleId(null);
        setEditRoleForm({
            role_name: '',
            description: '',
            is_active: true,
            is_system: false,
            permissions: {},
        });
    };

    const handleSaveRole = async (roleId) => {
        if (!editRoleForm.role_name.trim()) {
            showWarning('Nama role tidak boleh kosong.');
            return;
        }
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.put(`/api/superadmin/roles/${roleId}`, {
                role_name: editRoleForm.role_name.trim(),
                description: editRoleForm.description.trim() || null,
                is_active: editRoleForm.is_active,
                permissions: editRoleForm.permissions,
            });
            cancelEditRole();
            const okMsg = res.data?.message || 'Role berhasil diperbarui.';
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg);
            await loadData();
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Gagal memperbarui role.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        }
    };

    const handleDeleteRole = (roleId, roleName) => {
        setConfirmState({
            open: true,
            title: 'Konfirmasi Hapus Role',
            message: `Hapus role "${roleName}" dari sistem SIMPRO? Tindakan ini tidak dapat dibatalkan.`,
            confirmLabel: 'Ya, Hapus Role',
            tone: 'danger',
            loading: false,
            onConfirm: async () => {
                setConfirmState((prev) => ({ ...prev, loading: true }));
                setFeedback({ type: '', text: '' });
                try {
                    const res = await apiClient.delete(`/api/superadmin/roles/${roleId}`);
                    if (editingRoleId === roleId) cancelEditRole();
                    const okMsg = res.data?.message || `Role "${roleName}" berhasil dihapus.`;
                    setFeedback({
                        type: 'success',
                        text: okMsg,
                    });
                    showSuccess(okMsg);
                    await loadData();
                } catch (err) {
                    const errMsg = err?.response?.data?.message || 'Gagal menghapus role.';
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
            const okMsg = res.data?.message || `Permission ${roleName} tersimpan.`;
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg);
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Gagal menyimpan permission.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        } finally {
            setSavingPermRole('');
        }
    };

    const handleSaveWebsiteContent = async (contentKey) => {
        const draft = contentDrafts[contentKey];
        if (!draft?.title?.trim()) {
            showWarning('Judul konten website wajib diisi.');
            return;
        }

        setSavingContentKey(contentKey);
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.put(
                `/api/superadmin/content/${encodeURIComponent(contentKey)}`,
                draft
            );
            const okMsg = res.data?.message || 'Konten website berhasil diperbarui.';
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg);
            await loadData();
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Gagal memperbarui konten website.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        } finally {
            setSavingContentKey('');
        }
    };

    const pendingInvitationsCount = invitations.filter(
        (i) => i.status === 'Pending' || i.status === 'pending_approval'
    ).length;

    const kpis = overview?.kpis || {};

    return (
        <div className="min-h-screen bg-[#070c16] text-slate-100 flex items-stretch text-left">
            <AppSidebar
                mode="superadmin"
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

                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={openProfileModal}
                            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer"
                        >
                            <UserPen className="w-3.5 h-3.5 text-blue-400" />
                            <span>Profil Saya</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => loadData()}
                            disabled={loading}
                            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer shrink-0"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                            <span>Muat Ulang</span>
                        </button>
                    </div>
                </div>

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
                                {formatNumberId(kpis.total_mos_sisa ?? 0)}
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

                {/* TAB 2: MONITORING UNDANGAN PROYEK */}
                {activeTab === 'invitations' && (
                    <div className="space-y-4">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="text-xs text-slate-300">
                                Pemantauan seluruh undangan proyek yang dikirim oleh Project Manager ke anggota tim.
                            </div>
                            <select
                                value={invitationStatusFilter}
                                onChange={(e) => setInvitationStatusFilter(e.target.value)}
                                className="bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                            >
                                <option value="ALL">Semua Status ({invitations.length})</option>
                                <option value="Pending">Menunggu Konfirmasi (Pending)</option>
                                <option value="Accepted">Diterima (Accepted)</option>
                                <option value="Rejected">Ditolak (Rejected)</option>
                                <option value="Expired">Kedaluwarsa (Expired)</option>
                                <option value="Cancelled">Dibatalkan (Cancelled)</option>
                            </select>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                            <StableTableWrapper
                                limit={invPagination.limit}
                                totalItems={invPagination.total}
                                totalPages={invPagination.totalPages}
                            >
                                <table className="simpro-table min-w-[920px] text-left text-xs text-slate-300">
                                    <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                        <tr>
                                            <th className="px-3 py-3 w-[16%]">Proyek</th>
                                            <th className="px-3 py-3 w-[14%]">Pengundang</th>
                                            <th className="px-3 py-3 w-[20%]">Penerima Undangan</th>
                                            <th className="px-3 py-3 w-[13%]">Role Ditawarkan</th>
                                            <th className="px-3 py-3 w-[16%]">Waktu & Masa Berlaku</th>
                                            <th className="px-3 py-3 w-[10%]">Status</th>
                                            <th className="px-3 py-3 w-[11%]">Aksi</th>
                                        </tr>
                                    </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {invPagination.paginatedItems.map((inv) => {
                                        const stMeta = getInvitationStatusMeta(inv.status);
                                        const isPending = inv.status === 'Pending' || inv.status === 'pending_approval';
                                        return (
                                            <tr key={inv.id} className="hover:bg-slate-900/40">
                                                <td className="px-3 py-3">
                                                    <div className="font-medium text-white">{inv.nama_proyek}</div>
                                                    <div className="text-[11px] text-slate-500">{inv.lokasi || '-'}</div>
                                                </td>
                                                <td className="px-3 py-3">{inv.invited_by_nama || '-'}</td>
                                                <td className="px-3 py-3">
                                                    <div className="font-medium text-slate-200">
                                                        {inv.invited_user_nama || 'Belum Terdaftar'}
                                                    </div>
                                                    <div className="text-[11px] text-slate-400 break-all">
                                                        {inv.invited_email}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3 font-medium text-blue-300">
                                                    {inv.approved_role_code || inv.requested_role_code}
                                                </td>
                                                <td className="px-3 py-3 whitespace-nowrap space-y-0.5">
                                                    <div>Dikirim: {formatDateId(inv.created_at)}</div>
                                                    {inv.expires_at && (
                                                        <div className="text-[11px] text-slate-500">
                                                            Batas: {formatDateId(inv.expires_at)}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-3">
                                                    <span
                                                        className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${stMeta.className}`}
                                                    >
                                                        {stMeta.label}
                                                    </span>
                                                    {inv.rejection_reason && (
                                                        <div className="text-[11px] text-rose-300 mt-1">
                                                            Alasan: {inv.rejection_reason}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-3">
                                                    {isPending ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleCancelInvitationByAdmin(inv)}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 font-medium cursor-pointer"
                                                        >
                                                            <Ban className="w-3.5 h-3.5" />
                                                            <span>Batalkan</span>
                                                        </button>
                                                    ) : (
                                                        <span className="text-slate-500">Selesai</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {filteredInvitations.length === 0 && (
                                        <tr>
                                            <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                                                Tidak ada data undangan pada filter ini.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                            </StableTableWrapper>
                            <TablePagination {...invPagination.paginationProps} />
                        </div>
                    </div>
                )}

                {/* TAB 3: USER MANAGEMENT (FULL CRUD) */}
                {activeTab === 'users' && (
                    <div className="space-y-4">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-sm font-semibold text-white">
                                        Manajemen Akun Pengguna
                                    </h2>
                                    <p className="text-xs text-slate-400">
                                        Kelola pembuatan akun baru, pembaruan data, role, posisi pekerjaan, status aktif, dan penghapusan aman.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={openCreateUserModal}
                                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition cursor-pointer shrink-0"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>Tambah Pengguna</span>
                                </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-2.5 items-center">
                                <div className="relative xl:col-span-5">
                                    <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        value={userSearch}
                                        onChange={(e) => {
                                            setUserSearch(e.target.value);
                                            setUserPage(1);
                                        }}
                                        placeholder="Cari nama atau email pengguna..."
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl pl-10 pr-3.5 py-2 text-xs text-white"
                                    />
                                </div>
                                <select
                                    value={userRoleFilter}
                                    onChange={(e) => {
                                        setUserRoleFilter(e.target.value);
                                        setUserPage(1);
                                    }}
                                    className="xl:col-span-2 bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                >
                                    <option value="ALL">Semua Role</option>
                                    <option value="super_admin">super_admin</option>
                                    <option value="user">user</option>
                                </select>
                                <select
                                    value={userPosisiFilter}
                                    onChange={(e) => {
                                        setUserPosisiFilter(e.target.value);
                                        setUserPage(1);
                                    }}
                                    className="xl:col-span-3 bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                >
                                    <option value="ALL">Semua Posisi</option>
                                    <option value="unassigned">Belum Ditentukan</option>
                                    {posisiSelectOptions.map((opt) => (
                                        <option key={opt.code} value={opt.code}>
                                            {opt.label} ({opt.code})
                                        </option>
                                    ))}
                                </select>
                                <select
                                    value={userStatusFilter}
                                    onChange={(e) => {
                                        setUserStatusFilter(e.target.value);
                                        setUserPage(1);
                                    }}
                                    className="xl:col-span-2 bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                >
                                    <option value="ALL">Semua Status</option>
                                    <option value="active">Aktif</option>
                                    <option value="inactive">Nonaktif</option>
                                </select>
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                            <StableTableWrapper
                                limit={userLimit}
                                totalItems={userPagination.total || users.length}
                                totalPages={userPagination.total_pages || 1}
                            >
                                <table className="simpro-table min-w-[1060px] text-left text-xs text-slate-300">
                                    <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                        <tr>
                                            <th className="px-4 py-3 w-[19%]">Nama</th>
                                            <th className="px-3 py-3 w-[22%]">Email</th>
                                            <th className="px-3 py-3 w-[11%]">Role</th>
                                            <th className="px-3 py-3 w-[15%]">Posisi Pekerjaan</th>
                                            <th className="px-3 py-3 w-[17%]">Proyek Aktif</th>
                                            <th className="px-3 py-3 w-[8%] text-center">Status</th>
                                            <th className="px-4 py-3 w-[8%] text-right">Aksi</th>
                                        </tr>
                                    </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {usersLoading && users.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                                                Memuat daftar pengguna...
                                            </td>
                                        </tr>
                                    ) : users.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                                                Tidak ada akun pengguna yang sesuai dengan filter.
                                            </td>
                                        </tr>
                                    ) : (
                                        users.map((u) => {
                                            const sysRole =
                                                normalizeSystemRole(u.role) === 'super_admin'
                                                    ? 'super_admin'
                                                    : 'user';
                                            const userPos = normalizePosisiKey(u.posisi) || '';
                                            const isSelf = Number(u.id) === Number(currentUser?.id);
                                            const initials = String(u.nama || 'U')
                                                .trim()
                                                .split(/\s+/)
                                                .slice(0, 2)
                                                .map((part) => part[0]?.toUpperCase() || '')
                                                .join('');
                                            const memberships = Array.isArray(u.memberships)
                                                ? u.memberships
                                                : [];
                                            const membershipTooltip = memberships
                                                .map((m) => `${m.nama_proyek} (${m.role_code})`)
                                                .join(', ');
                                            return (
                                                <tr key={u.id} className="hover:bg-slate-900/45 transition-colors">
                                                    <td className="px-4 py-2.5 font-medium text-white">
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <div
                                                                aria-hidden="true"
                                                                className="w-7 h-7 rounded-full bg-blue-600/20 border border-blue-500/35 text-blue-300 text-[11px] font-bold flex items-center justify-center shrink-0"
                                                            >
                                                                {initials || 'U'}
                                                            </div>
                                                            <div className="min-w-0 flex-1">
                                                                <div className="text-xs font-semibold text-white break-words">
                                                                    {u.nama}
                                                                </div>
                                                                {isSelf && (
                                                                    <span className="inline-block text-[10px] text-amber-400 font-semibold leading-tight">
                                                                        Akun Anda
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-slate-300">
                                                        <div className="break-all">
                                                            {u.email}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <select
                                                            aria-label={`Role ${u.nama}`}
                                                            value={sysRole}
                                                            onChange={(e) =>
                                                                handleUserRoleChange(
                                                                    u.id,
                                                                    e.target.value,
                                                                    e.target.value === 'super_admin' ? null : undefined,
                                                                    undefined
                                                                )
                                                            }
                                                            className="w-full h-7 bg-[#131c2e] border border-slate-700 rounded-lg px-2 text-xs text-white focus:border-blue-500 outline-none"
                                                        >
                                                            <option value="user">user</option>
                                                            <option value="super_admin">super_admin</option>
                                                        </select>
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        {sysRole === 'super_admin' ? (
                                                            <span
                                                                className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-800/70 border border-slate-700/70 text-[11px] text-slate-400 break-words"
                                                            >
                                                                Akses Sistem
                                                            </span>
                                                        ) : (
                                                            <select
                                                                aria-label={`Posisi ${u.nama}`}
                                                                value={userPos}
                                                                onChange={(e) =>
                                                                    handleUserRoleChange(
                                                                        u.id,
                                                                        undefined,
                                                                        e.target.value === '' ? null : e.target.value,
                                                                        undefined
                                                                    )
                                                                }
                                                                className="w-full h-7 bg-[#131c2e] border border-slate-700 rounded-lg px-2 text-xs text-white focus:border-blue-500 outline-none"
                                                            >
                                                                <option value="">Belum Ditentukan</option>
                                                                {posisiSelectOptions.map((opt) => (
                                                                    <option key={opt.code} value={opt.code}>
                                                                        {opt.label}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                                            {memberships.length > 0 ? (
                                                                memberships.map((m, mIdx) => (
                                                                    <span
                                                                        key={`${u.id}-proj-${m.project_id || mIdx}`}
                                                                        className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-800/90 border border-slate-700 text-[11px] text-slate-200 break-words"
                                                                    >
                                                                        {m.nama_proyek}
                                                                    </span>
                                                                ))
                                                            ) : (
                                                                <span className="text-[11px] text-slate-500">
                                                                    Belum ada
                                                                </span>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setAssignModalUser(u);
                                                                    setAssignProjectId(projects[0]?.id ? String(projects[0].id) : '');
                                                                    setAssignRoleCode(normalizePosisiKey(u.posisi) || 'staff_proyek');
                                                                }}
                                                                className="ml-auto inline-flex items-center justify-center w-7 h-7 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 cursor-pointer shrink-0 transition-colors"
                                                                title="Tetapkan proyek dan role pengguna"
                                                                aria-label={`Tetapkan proyek untuk ${u.nama}`}
                                                            >
                                                                <UserPlus className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-center">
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
                                                            className={`inline-flex items-center justify-center min-w-[72px] h-6 px-2.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${u.is_active
                                                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/25'
                                                                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/25 hover:bg-rose-500/25'
                                                                }`}
                                                        >
                                                            {u.is_active ? 'Aktif' : 'Nonaktif'}
                                                        </button>
                                                    </td>
                                                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                                        <div className="inline-flex items-center justify-end gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditUserModal(u)}
                                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700/80 text-slate-200 cursor-pointer transition-colors"
                                                                title="Edit data pengguna"
                                                                aria-label={`Edit pengguna ${u.nama}`}
                                                            >
                                                                <Edit3 className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={isSelf}
                                                                onClick={() => openDeleteUserModal(u)}
                                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-rose-600/15 hover:bg-rose-600/30 border border-rose-500/30 text-rose-300 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                                                title={isSelf ? 'Tidak dapat menghapus akun sendiri' : 'Hapus akun pengguna'}
                                                                aria-label={isSelf ? 'Tidak dapat menghapus akun sendiri' : `Hapus pengguna ${u.nama}`}
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                            </StableTableWrapper>

                            <TablePagination
                                currentPage={userPagination.page || userPage}
                                totalPages={userPagination.total_pages || 1}
                                totalItems={userPagination.total || 0}
                                limit={userLimit}
                                onPageChange={(nextPage) => setUserPage(nextPage)}
                                onLimitChange={(nextLimit) => {
                                    setUserLimit(nextLimit);
                                    setUserPage(1);
                                }}
                            />
                        </div>
                    </div>
                )}

                {/* TAB 4: ROLE MANAGEMENT */}
                {activeTab === 'roles' && (
                    <div className="space-y-4">
                        <form
                            onSubmit={handleCreateRole}
                            className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 space-y-3"
                        >
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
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
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setShowNewRolePerms((v) => !v)}
                                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
                                    >
                                        {showNewRolePerms ? 'Tutup Izin' : 'Atur Izin Awal'}
                                    </button>
                                    <button
                                        type="submit"
                                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition cursor-pointer"
                                    >
                                        <Plus className="w-4 h-4" />
                                        <span>Tambah Role</span>
                                    </button>
                                </div>
                            </div>

                            {showNewRolePerms && (permData.catalog || []).length > 0 && (
                                <div className="pt-3 border-t border-slate-800/80">
                                    <div className="text-[11px] font-semibold text-slate-300 mb-2">
                                        Konfigurasi Hak Akses Awal Role Baru:
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                        {permData.catalog.map((perm) => {
                                            const checked = Boolean(newRolePerms[perm.key]);
                                            return (
                                                <label
                                                    key={perm.key}
                                                    className="flex items-center gap-2 bg-[#131c2e] border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 cursor-pointer hover:border-blue-500/40"
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={(e) =>
                                                            setNewRolePerms((prev) => ({
                                                                ...prev,
                                                                [perm.key]: e.target.checked,
                                                            }))
                                                        }
                                                    />
                                                    <span>{perm.label}</span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </form>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                            <StableTableWrapper
                                limit={rolesPagination.limit}
                                totalItems={rolesPagination.total}
                                totalPages={rolesPagination.totalPages}
                            >
                                <table className="simpro-table min-w-[900px] text-left text-xs text-slate-300">
                                    <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                        <tr>
                                            <th className="px-4 py-3 w-[23%]">Nama Role / Posisi</th>
                                            <th className="px-3 py-3 w-[32%]">Deskripsi</th>
                                            <th className="px-3 py-3 w-[16%]">Relasi Aktif</th>
                                            <th className="px-3 py-3 w-[11%] text-center">Status</th>
                                            <th className="px-4 py-3 w-[18%] text-right">Aksi</th>
                                        </tr>
                                    </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {rolesPagination.paginatedItems.map((r) => {
                                        const isEditing = editingRoleId === r.id;
                                        const isActive = r.is_active !== 0 && r.is_active !== false;
                                        const isProtected = Boolean(r.is_system);
                                        const inUseCount =
                                            Number(r.active_members_count || 0) +
                                            Number(r.users_count || 0);

                                        return (
                                            <tr key={r.id} className="hover:bg-slate-900/45 transition-colors">
                                                <td className="px-4 py-2.5 font-medium text-white">
                                                    {isEditing && !isProtected ? (
                                                        <input
                                                            type="text"
                                                            value={editRoleForm.role_name}
                                                            onChange={(e) =>
                                                                setEditRoleForm((prev) => ({
                                                                    ...prev,
                                                                    role_name: e.target.value,
                                                                }))
                                                            }
                                                            className="w-full h-7 bg-[#131c2e] border border-slate-700 rounded-lg px-2 text-xs text-white focus:border-blue-500 outline-none"
                                                        />
                                                    ) : (
                                                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                                                            <span className="font-semibold text-white break-words">
                                                                {r.role_name}
                                                            </span>
                                                            {isProtected && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                                                                    <Lock className="w-2.5 h-2.5" />
                                                                    <span>Inti</span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 text-slate-300">
                                                    {isEditing ? (
                                                        <div className="space-y-2">
                                                            <input
                                                                type="text"
                                                                value={editRoleForm.description}
                                                                onChange={(e) =>
                                                                    setEditRoleForm((prev) => ({
                                                                        ...prev,
                                                                        description: e.target.value,
                                                                    }))
                                                                }
                                                                className="w-full h-7 bg-[#131c2e] border border-slate-700 rounded-lg px-2 text-xs text-white focus:border-blue-500 outline-none"
                                                            />
                                                            {r.role_name.toLowerCase() !== 'superadmin' &&
                                                                (permData.catalog || []).length > 0 && (
                                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                                                                        {permData.catalog.map((perm) => (
                                                                            <label
                                                                                key={perm.key}
                                                                                className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer"
                                                                            >
                                                                                <input
                                                                                    type="checkbox"
                                                                                    checked={Boolean(
                                                                                        editRoleForm.permissions?.[perm.key]
                                                                                    )}
                                                                                    onChange={(e) =>
                                                                                        setEditRoleForm((prev) => ({
                                                                                            ...prev,
                                                                                            permissions: {
                                                                                                ...(prev.permissions || {}),
                                                                                                [perm.key]: e.target.checked,
                                                                                            },
                                                                                        }))
                                                                                    }
                                                                                />
                                                                                <span className="break-words">{perm.label}</span>
                                                                            </label>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                        </div>
                                                    ) : (
                                                        <div className="text-slate-300 break-words">
                                                            {r.description || '-'}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 whitespace-nowrap text-[11px] text-slate-400">
                                                    <span className="text-slate-200 font-semibold">
                                                        {Number(r.active_members_count || 0)}
                                                    </span>{' '}
                                                    anggota ·{' '}
                                                    <span className="text-slate-200 font-semibold">
                                                        {Number(r.users_count || 0)}
                                                    </span>{' '}
                                                    akun
                                                </td>
                                                <td className="px-3 py-2.5 text-center">
                                                    {isEditing && !isProtected ? (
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
                                                            className={`inline-flex items-center justify-center min-w-[72px] h-6 px-2.5 rounded-md text-[11px] font-semibold ${isActive
                                                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                                                                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/25'
                                                                }`}
                                                        >
                                                            {isActive ? 'Aktif' : 'Nonaktif'}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                                    {isEditing ? (
                                                        <div className="inline-flex items-center justify-end gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleSaveRole(r.id)}
                                                                title="Simpan perubahan role"
                                                                aria-label={`Simpan perubahan role ${r.role_name}`}
                                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer transition-colors"
                                                            >
                                                                <Save className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={cancelEditRole}
                                                                title="Batalkan edit role"
                                                                aria-label={`Batalkan edit role ${r.role_name}`}
                                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 cursor-pointer transition-colors"
                                                            >
                                                                <XCircle className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div className="inline-flex items-center justify-end gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => startEditRole(r)}
                                                                title="Edit role"
                                                                aria-label={`Edit role ${r.role_name}`}
                                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 cursor-pointer transition-colors"
                                                            >
                                                                <Edit3 className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={isProtected || inUseCount > 0}
                                                                title={
                                                                    isProtected
                                                                        ? 'Role inti sistem tidak dapat dihapus'
                                                                        : inUseCount > 0
                                                                          ? 'Role masih dipakai oleh anggota/pengguna aktif'
                                                                          : 'Hapus role'
                                                                }
                                                                aria-label={`Hapus role ${r.role_name}`}
                                                                onClick={() =>
                                                                    handleDeleteRole(r.id, r.role_name)
                                                                }
                                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 disabled:opacity-40 disabled:cursor-not-allowed border border-rose-500/40 text-rose-300 cursor-pointer transition-colors"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {roles.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                                                Belum ada data role di database.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                            </StableTableWrapper>
                            <TablePagination {...rolesPagination.paginationProps} />
                        </div>
                    </div>
                )}

                {/* TAB 5: PERMISSION MANAGEMENT */}
                {activeTab === 'permissions' && (
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <div className="p-5 border-b border-slate-800">
                            <h2 className="text-sm font-semibold text-white">
                                Matriks Hak Akses (Role & Permission Management)
                            </h2>
                            <p className="text-xs text-slate-400 mt-1">
                                Atur izin operasional setiap role proyek. SuperAdmin selalu memiliki seluruh hak akses tingkat sistem.
                            </p>
                        </div>

                        <StableTableWrapper
                            limit={permPagination.limit}
                            totalItems={permPagination.total}
                            totalPages={permPagination.totalPages}
                        >
                        <table className="simpro-table min-w-[900px] text-left text-xs text-slate-300 border-collapse">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 w-[28%]">Modul / Hak Akses</th>
                                    {(permData.roles || []).map((roleName) => (
                                        <th key={roleName} className="px-3 py-3 text-center">
                                            {roleName}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {(permPagination.paginatedItems || []).map((perm) => (
                                    <tr key={perm.key} className="hover:bg-slate-900/45 transition-colors">
                                        <td className="px-4 py-2.5">
                                            <div className="font-medium text-white break-words">
                                                {perm.label}
                                            </div>
                                            <div className="text-[11px] font-mono text-slate-500 break-words">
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
                        </StableTableWrapper>
                        <TablePagination {...permPagination.paginationProps} />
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
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <StableTableWrapper
                            limit={projectsPagination.limit}
                            totalItems={projectsPagination.total}
                            totalPages={projectsPagination.totalPages}
                        >
                        <table className="simpro-table min-w-[820px] text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-3 py-3 w-[26%]">Nama Proyek</th>
                                    <th className="px-3 py-3 w-[22%]">Lokasi</th>
                                    <th className="px-3 py-3 w-[14%]">Status</th>
                                    <th className="px-3 py-3 w-[14%]">Progres</th>
                                    <th className="px-3 py-3 w-[12%]">Bangunan</th>
                                    <th className="px-3 py-3 w-[12%]">Anggota Aktif</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {projectsPagination.paginatedItems.map((p) => (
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
                        </StableTableWrapper>
                        <TablePagination {...projectsPagination.paginationProps} />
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
                                {projectsPagination.paginatedItems.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.nama_proyek}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                            <StableTableWrapper
                                limit={crossMosPagination.limit}
                                totalItems={crossMosPagination.total}
                                totalPages={crossMosPagination.totalPages}
                            >
                                <table className="simpro-table min-w-[840px] text-left text-xs text-slate-300">
                                    <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                        <tr>
                                            <th className="px-3 py-3 w-[20%]">Proyek</th>
                                            <th className="px-3 py-3 w-[12%]">Kode</th>
                                            <th className="px-3 py-3 w-[26%]">Nama Material</th>
                                            <th className="px-3 py-3 w-[11%]">Masuk</th>
                                            <th className="px-3 py-3 w-[11%]">Terpakai</th>
                                            <th className="px-3 py-3 w-[11%]">Sisa</th>
                                            <th className="px-3 py-3 w-[9%]">Satuan</th>
                                        </tr>
                                    </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {crossMosPagination.paginatedItems.map((m) => {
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
                            </StableTableWrapper>
                            <TablePagination {...crossMosPagination.paginationProps} />
                        </div>
                    </div>
                )}

                {/* TAB 9: SYSTEM ANALYTICS & AUDIT LOG */}
                {activeTab === 'logs' && (
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <StableTableWrapper
                            limit={logLimit}
                            totalItems={logPagination.total || logs.length}
                            totalPages={logPagination.totalPages || 1}
                        >
                        <table className="simpro-table min-w-[900px] text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-3 py-3 w-[16%]">Waktu</th>
                                    <th className="px-3 py-3 w-[18%]">Aktor</th>
                                    <th className="px-3 py-3 w-[18%]">Aktivitas</th>
                                    <th className="px-3 py-3 w-[16%]">Proyek</th>
                                    <th className="px-3 py-3 w-[32%]">Informasi Detail</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {logs.map((l) => {
                                    const actionMeta = getActivityActionMeta(l.action);
                                    const detailItems = parseActivityDetailsToItems(l.details);
                                    return (
                                        <tr key={l.id} className="hover:bg-slate-900/40 align-top">
                                            <td className="px-3 py-3 whitespace-nowrap text-slate-400">
                                                {formatDateTimeId(l.created_at)}
                                            </td>
                                            <td className="px-3 py-3">
                                                <div className="font-medium text-white">
                                                    {l.actor_nama || 'Sistem'}
                                                </div>
                                                {l.actor_email && (
                                                    <div className="text-[11px] text-slate-400">
                                                        {l.actor_email}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-3 py-3">
                                                <span
                                                    className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${actionMeta.tone}`}
                                                >
                                                    {actionMeta.label}
                                                </span>
                                            </td>
                                            <td className="px-3 py-3">
                                                {l.nama_proyek || <span className="text-slate-500">Global Sistem</span>}
                                            </td>
                                            <td className="px-3 py-3">
                                                {detailItems.length === 0 ? (
                                                    <span className="text-slate-500">Tidak ada detail tambahan</span>
                                                ) : (
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {detailItems.map((item) => (
                                                            <div
                                                                key={`${l.id}-${item.key || item.label}`}
                                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#131c2e] border border-slate-800 text-[11px]"
                                                            >
                                                                <span className="text-slate-400">
                                                                    {item.label}:
                                                                </span>
                                                                <span className="text-slate-100 font-medium">
                                                                    {item.value}
                                                                </span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                                {logs.length === 0 && (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                                            Belum ada catatan aktivitas sistem.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                        </StableTableWrapper>
                        <TablePagination
                            currentPage={logPagination.currentPage || logPage}
                            totalPages={logPagination.totalPages || 1}
                            totalItems={logPagination.total || logs.length}
                            limit={logLimit}
                            onPageChange={(nextPage) => setLogPage(nextPage)}
                            onLimitChange={(nextLimit) => {
                                setLogLimit(nextLimit);
                                setLogPage(1);
                            }}
                        />
                    </div>
                )}

                {/* MODAL CREATE / EDIT USER */}
                {userModalOpen && (
                    <UserFormModal
                        key={`${userModalMode}-${editingUserId || 'new'}`}
                        open={userModalOpen}
                        mode={userModalMode}
                        initialForm={userForm}
                        editingUserId={editingUserId}
                        existingUsers={users}
                        posisiOptions={posisiSelectOptions}
                        saving={userSaving}
                        serverError={userModalError}
                        serverFieldError={userModalFieldError}
                        onClearServerError={() => {
                            setUserModalError('');
                            setUserModalFieldError(null);
                        }}
                        onClose={() => setUserModalOpen(false)}
                        onSubmit={handleUserModalSubmit}
                    />
                )}

                {/* MODAL KONFIRMASI HAPUS PENGGUNA */}
                {deleteUserTarget && (
                    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
                        <div className="bg-[#0e1626] border border-slate-700 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl">
                            <div className="flex items-start gap-3">
                                <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-300 shrink-0">
                                    <AlertTriangle className="w-5 h-5" />
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-base font-bold text-white">
                                        Konfirmasi Hapus Pengguna
                                    </h2>
                                    <p className="text-xs text-slate-400 mt-1">
                                        Anda akan menghapus akun <strong className="text-white">{deleteUserTarget.nama}</strong> ({deleteUserTarget.email}).
                                    </p>
                                </div>
                            </div>

                            {loadingRelations ? (
                                <div className="px-4 py-3 rounded-xl bg-[#131c2e] border border-slate-800 text-xs text-slate-400">
                                    Memeriksa keterkaitan data proyek, undangan, laporan, dan aktivitas...
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <div className="grid grid-cols-2 gap-2 bg-[#131c2e] border border-slate-800 rounded-xl p-3 text-xs">
                                        <div className="text-slate-400">
                                            Relasi Proyek: <strong className="text-white">{deleteUserRelations?.relations?.projects ?? 0}</strong>
                                        </div>
                                        <div className="text-slate-400">
                                            Undangan: <strong className="text-white">{deleteUserRelations?.relations?.invitations ?? 0}</strong>
                                        </div>
                                        <div className="text-slate-400">
                                            Laporan Progres: <strong className="text-white">{deleteUserRelations?.relations?.reports ?? 0}</strong>
                                        </div>
                                        <div className="text-slate-400">
                                            Log Aktivitas: <strong className="text-white">{deleteUserRelations?.relations?.activities ?? 0}</strong>
                                        </div>
                                    </div>

                                    {(deleteUserRelations?.relations?.total ?? 0) > 0 ? (
                                        <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs">
                                            Pengguna memiliki <strong>{deleteUserRelations.relations.total}</strong> riwayat relasi data. Sistem akan menjalankan <strong>Soft Delete</strong> (menonaktifkan akun, menginvalidasi token, dan menjaga integritas riwayat proyek/laporan).
                                        </div>
                                    ) : (
                                        <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs">
                                            Tidak ditemukan relasi data proyek, undangan, laporan, maupun aktivitas. Akun ini akan <strong>dihapus permanen</strong>.
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="flex justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    disabled={deletingUser}
                                    onClick={() => {
                                        setDeleteUserTarget(null);
                                        setDeleteUserRelations(null);
                                    }}
                                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    disabled={loadingRelations || deletingUser}
                                    onClick={handleConfirmDeleteUser}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>
                                        {deletingUser
                                            ? 'Memproses...'
                                            : (deleteUserRelations?.relations?.total ?? 0) > 0
                                              ? 'Ya, Arsipkan (Soft Delete)'
                                              : 'Ya, Hapus Permanen'}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* MODAL TETAPKAN PROYEK & ROLE PENGGUNA */}
                {assignModalUser && (
                    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
                        <form
                            onSubmit={handleAssignProjectRoleSubmit}
                            className="bg-[#0e1626] border border-slate-700 rounded-2xl p-6 max-w-md w-full space-y-4"
                        >
                            <div>
                                <h2 className="text-base font-bold text-white">
                                    Atur Proyek & Role Pengguna
                                </h2>
                                <p className="text-xs text-slate-400 mt-0.5">
                                    Tetapkan peran aktif untuk <strong className="text-white">{assignModalUser.nama}</strong> ({assignModalUser.email}).
                                </p>
                            </div>
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Pilih Proyek *</label>
                                <select
                                    required
                                    value={assignProjectId}
                                    onChange={(e) => setAssignProjectId(e.target.value)}
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                                >
                                    <option value="">-- Pilih Proyek --</option>
                                    {projectsPagination.paginatedItems.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.nama_proyek}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Pilih Role *</label>
                                <select
                                    required
                                    value={assignRoleCode}
                                    onChange={(e) => setAssignRoleCode(e.target.value)}
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                                >
                                    {posisiSelectOptions.map((opt) => (
                                        <option key={opt.code} value={opt.code}>
                                            {opt.label} ({opt.code})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setAssignModalUser(null)}
                                    className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-300 cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                                >
                                    Simpan Penetapan
                                </button>
                            </div>
                        </form>
                    </div>
                )}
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
        </div>
    );
}