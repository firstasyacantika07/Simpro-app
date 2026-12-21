import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams } from 'react-router-dom';
import apiClient from '../api/axiosClient';

import { normalizePosisiKey, isSuperAdminUser } from '../utils/roleRouting';

const ProjectWorkspaceContext = createContext(null);

export function normalizeWorkspaceRole(roleCode = '') {
    const key = normalizePosisiKey(roleCode);
    if (!key) return 'staff_proyek';
    if (key === 'super_admin') return 'superadmin';
    if (key === 'project_manager') return 'pm';
    return key;
}

export function getWorkspaceNavGroups(roleKey, permissions = {}, roleCode = '') {
    const overviewItem = {
        id: 'overview',
        path: 'overview',
        label: 'Dashboard Overview',
        icon: 'LayoutDashboard',
    };

    if (roleKey === 'superadmin' || roleKey === 'pm') {
        return [
            {
                groupLabel: 'Ringkasan Proyek',
                items: [
                    overviewItem,
                    { id: 'project-info', path: 'project-info', label: 'Manajemen Proyek & Zona', icon: 'Building2' },
                ],
            },
            {
                groupLabel: 'Tim & Operasional',
                items: [
                    { id: 'members', path: 'members', label: 'Anggota & Undangan', icon: 'Users' },
                    { id: 'progress', path: 'progress', label: 'Monitoring Progress', icon: 'TrendingUp' },
                    { id: 'mos', path: 'mos', label: 'Monitoring MOS', icon: 'Package' },
                ],
            },
            {
                groupLabel: 'Pelaporan',
                items: [
                    { id: 'reports', path: 'reports', label: 'Pusat Laporan', icon: 'FileSpreadsheet' },
                ],
            },
        ];
    }

    if (roleKey === 'admin_proyek' || roleKey === 'logistik') {
        return [
            {
                groupLabel: 'Proyek',
                items: [
                    overviewItem,
                    { id: 'project-info', path: 'project-info', label: 'Informasi Proyek', icon: 'Building2' },
                ],
            },
            {
                groupLabel: 'Material & MOS',
                items: [
                    { id: 'mos', path: 'mos', label: 'MOS Management', icon: 'Package' },
                    { id: 'reports', path: 'reports', label: 'Material Report', icon: 'FileSpreadsheet' },
                    { id: 'mos-history', path: 'mos-history', label: 'Riwayat & Rekap MOS', icon: 'History' },
                ],
            },
        ];
    }

    if (roleKey === 'qs') {
        return [
            {
                groupLabel: 'Monitoring Lapangan',
                items: [
                    overviewItem,
                    { id: 'progress-input', path: 'progress-input', label: 'Input Progress Harian', icon: 'ClipboardCheck' },
                    { id: 'progress-history', path: 'progress-history', label: 'Riwayat & Revisi', icon: 'History' },
                ],
            },
            {
                groupLabel: 'Referensi Proyek',
                items: [
                    { id: 'project-info', path: 'project-info', label: 'Informasi Proyek', icon: 'Building2' },
                ],
            },
        ];
    }

    if (roleKey === 'staff_proyek') {
        const refItems = [
            { id: 'project-info', path: 'project-info', label: 'Informasi & Bangunan', icon: 'Building2' },
            { id: 'documentation', path: 'documentation', label: 'Dokumentasi Proyek', icon: 'Image' },
            { id: 'activities', path: 'activities', label: 'Aktivitas Proyek', icon: 'Activity' },
        ];
        if (permissions['mos.view']) {
            refItems.push({
                id: 'mos-readonly',
                path: 'mos-readonly',
                label: 'Data MOS (Read-Only)',
                icon: 'Package',
            });
        }
        return [
            { groupLabel: 'Ringkasan', items: [overviewItem] },
            { groupLabel: 'Informasi & Lapangan', items: refItems },
        ];
    }

    // Role kustom hasil konfigurasi SuperAdmin: bangun menu secara dinamis berdasarkan permission DB
    const groups = [
        {
            groupLabel: `Workspace (${roleCode || 'Kustom'})`,
            items: [
                overviewItem,
                { id: 'project-info', path: 'project-info', label: 'Informasi Proyek', icon: 'Building2' },
            ],
        },
    ];

    const opsItems = [];
    if (permissions['member.invite']) {
        opsItems.push({ id: 'members', path: 'members', label: 'Anggota & Undangan', icon: 'Users' });
    }
    if (permissions['progress.create']) {
        opsItems.push({ id: 'progress-input', path: 'progress-input', label: 'Input Progress Harian', icon: 'ClipboardCheck' });
        opsItems.push({ id: 'progress-history', path: 'progress-history', label: 'Riwayat & Revisi', icon: 'History' });
    } else if (permissions['progress.view']) {
        opsItems.push({ id: 'documentation', path: 'documentation', label: 'Dokumentasi Proyek', icon: 'Image' });
        opsItems.push({ id: 'activities', path: 'activities', label: 'Aktivitas Proyek', icon: 'Activity' });
    }
    if (permissions['mos.manage']) {
        opsItems.push({ id: 'mos', path: 'mos', label: 'MOS Management', icon: 'Package' });
    } else if (permissions['mos.view']) {
        opsItems.push({ id: 'mos-readonly', path: 'mos-readonly', label: 'Data MOS (Read-Only)', icon: 'Package' });
    }
    if (permissions['mos.export'] || permissions['progress.export']) {
        opsItems.push({ id: 'reports', path: 'reports', label: 'Pusat Laporan', icon: 'FileSpreadsheet' });
    }

    if (opsItems.length > 0) {
        groups.push({ groupLabel: 'Fitur Sesuai Hak Akses', items: opsItems });
    }

    return groups;
}

export function getWorkspaceNavItems(roleKey, permissions = {}, roleCode = '') {
    return getWorkspaceNavGroups(roleKey, permissions, roleCode).flatMap((g) => g.items);
}

export function ProjectWorkspaceProvider({ children, currentUser, overrideProjectId = null }) {
    const { projectId: routeProjectId } = useParams();
    const projectId = overrideProjectId ?? routeProjectId;
    const [workspace, setWorkspace] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const loadedProjectIdRef = useRef(null);

    const fetchWorkspace = useCallback(
        async (signal) => {
            if (!projectId) {
                setLoading(false);
                return;
            }
            const isSameProject = String(loadedProjectIdRef.current) === String(projectId);
            if (!isSameProject) {
                setLoading(true);
            }
            setError(null);
            try {
                const res = await apiClient.get(
                    `/api/proyek/${projectId}/workspace`,
                    signal ? { signal } : undefined
                );
                if (signal?.aborted) return;
                loadedProjectIdRef.current = projectId;
                setWorkspace(res.data?.data || null);
            } catch (err) {
                if (signal?.aborted || err?.code === 'ERR_CANCELED') return;
                setError({
                    status: err?.response?.status || 500,
                    message:
                        err?.response?.data?.message ||
                        'Anda tidak memiliki akses atau proyek tidak ditemukan.',
                });
                setWorkspace(null);
                loadedProjectIdRef.current = null;
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [projectId]
    );

    useEffect(() => {
        const controller = new AbortController();
        fetchWorkspace(controller.signal);
        return () => controller.abort();
    }, [fetchWorkspace]);

    const value = useMemo(() => {
        const isSuper = Boolean(workspace?.is_superadmin) || isSuperAdminUser(currentUser);
        const posisi = isSuper
            ? null
            : normalizePosisiKey(workspace?.posisi || workspace?.role_code || currentUser?.posisi) ||
              'staff_proyek';
        const roleCode = isSuper
            ? 'Super Admin'
            : workspace?.role_code || currentUser?.posisi_label || posisi || 'Staff Proyek';
        const roleKey = normalizeWorkspaceRole(isSuper ? 'super_admin' : posisi || roleCode);
        const permissions = workspace?.permissions || {};

        const hasPermission = (permKey) => {
            if (isSuper || roleKey === 'superadmin') return true;
            if (!permKey) return true;
            return Boolean(permissions[permKey]);
        };

        const navGroups = getWorkspaceNavGroups(roleKey, permissions, roleCode);
        const navItems = navGroups.flatMap((g) => g.items);

        return {
            projectId: projectId ? Number(projectId) : null,
            project: workspace?.project || null,
            buildings: workspace?.buildings || [],
            members: workspace?.members || [],
            activitySummary: workspace?.activity_summary || null,
            role: isSuper ? 'super_admin' : 'user',
            posisi,
            roleCode,
            roleKey,
            isSuperAdmin: isSuper,
            permissions,
            hasPermission,
            navGroups,
            navItems,
            loading,
            error,
            refreshWorkspace: fetchWorkspace,
            currentUser,
        };
    }, [workspace, projectId, loading, error, fetchWorkspace, currentUser]);

    return (
        <ProjectWorkspaceContext.Provider value={value}>
            {children}
        </ProjectWorkspaceContext.Provider>
    );
}

export function useProjectWorkspace() {
    const ctx = useContext(ProjectWorkspaceContext);
    if (!ctx) {
        throw new Error('useProjectWorkspace harus digunakan di dalam ProjectWorkspaceProvider.');
    }
    return ctx;
}
