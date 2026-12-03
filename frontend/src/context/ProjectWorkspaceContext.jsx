import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import apiClient from '../api/axiosClient';

const ProjectWorkspaceContext = createContext(null);

export function normalizeWorkspaceRole(roleCode = '') {
    const r = String(roleCode || '').trim().toLowerCase();
    if (r === 'superadmin') return 'superadmin';
    if (r === 'pm' || r.includes('project manager') || r.includes('proyek manager')) return 'pm';
    if (r.includes('admin proyek') || r === 'admin') return 'admin_proyek';
    if (r.includes('qs') || r.includes('quantity surveyor')) return 'qs';
    if (r.includes('logistik')) return 'logistik';
    return 'staff_proyek';
}

export function getWorkspaceNavItems(roleKey, permissions = {}) {
    const base = [
        { id: 'overview', path: 'overview', label: 'Dashboard Overview', icon: 'LayoutDashboard' },
    ];

    if (roleKey === 'superadmin' || roleKey === 'pm') {
        return [
            ...base,
            { id: 'project-info', path: 'project-info', label: 'Manajemen Proyek & Zona', icon: 'Building2' },
            { id: 'members', path: 'members', label: 'Anggota & Undangan', icon: 'Users' },
            { id: 'progress', path: 'progress', label: 'Monitoring Progress', icon: 'TrendingUp' },
            { id: 'mos', path: 'mos', label: 'Monitoring MOS', icon: 'Package' },
            { id: 'reports', path: 'reports', label: 'Pusat Laporan', icon: 'FileSpreadsheet' },
        ];
    }

    if (roleKey === 'admin_proyek') {
        return [
            ...base,
            { id: 'project-info', path: 'project-info', label: 'Informasi Proyek', icon: 'Building2' },
            { id: 'mos', path: 'mos', label: 'MOS Management', icon: 'Package' },
            { id: 'reports', path: 'reports', label: 'Material Report', icon: 'FileSpreadsheet' },
        ];
    }

    if (roleKey === 'qs') {
        return [
            ...base,
            { id: 'progress-input', path: 'progress-input', label: 'Input Progress Harian', icon: 'ClipboardCheck' },
            { id: 'progress-history', path: 'progress-history', label: 'Riwayat & Revisi', icon: 'History' },
            { id: 'project-info', path: 'project-info', label: 'Informasi Proyek', icon: 'Building2' },
        ];
    }

    if (roleKey === 'logistik') {
        return [
            ...base,
            { id: 'material-in', path: 'material-in', label: 'Material Masuk (Multi-Item)', icon: 'Truck' },
            { id: 'mos-history', path: 'mos-history', label: 'Riwayat & Rekap MOS', icon: 'Package' },
            { id: 'project-info', path: 'project-info', label: 'Informasi Proyek', icon: 'Building2' },
        ];
    }

    // Default: Staff Proyek (Read-Only Workspace)
    const staffItems = [
        ...base,
        { id: 'project-info', path: 'project-info', label: 'Informasi & Bangunan', icon: 'Building2' },
        { id: 'documentation', path: 'documentation', label: 'Dokumentasi Proyek', icon: 'Image' },
        { id: 'activities', path: 'activities', label: 'Aktivitas Proyek', icon: 'Activity' },
    ];

    if (permissions['mos.view']) {
        staffItems.push({ id: 'mos-readonly', path: 'mos-readonly', label: 'Data MOS (Read-Only)', icon: 'Package' });
    }

    return staffItems;
}

export function ProjectWorkspaceProvider({ children, currentUser }) {
    const { projectId } = useParams();
    const [workspace, setWorkspace] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const fetchWorkspace = useCallback(async () => {
        if (!projectId) return;
        setLoading(true);
        setError(null);
        try {
            const res = await apiClient.get(`/api/proyek/${projectId}/workspace`);
            setWorkspace(res.data?.data || null);
        } catch (err) {
            setError({
                status: err?.response?.status || 500,
                message:
                    err?.response?.data?.message ||
                    'Anda tidak memiliki akses atau proyek tidak ditemukan.',
            });
            setWorkspace(null);
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        fetchWorkspace();
    }, [fetchWorkspace]);

    const value = useMemo(() => {
        const roleCode = workspace?.role_code || currentUser?.posisi || 'Staff Proyek';
        const roleKey = normalizeWorkspaceRole(
            workspace?.is_superadmin ? 'SuperAdmin' : roleCode
        );
        const permissions = workspace?.permissions || {};

        const hasPermission = (permKey) => {
            if (workspace?.is_superadmin || roleKey === 'superadmin') return true;
            if (!permKey) return true;
            return Boolean(permissions[permKey]);
        };

        const navItems = getWorkspaceNavItems(roleKey, permissions);

        return {
            projectId: Number(projectId),
            project: workspace?.project || null,
            buildings: workspace?.buildings || [],
            roleCode,
            roleKey,
            isSuperAdmin: Boolean(workspace?.is_superadmin),
            permissions,
            hasPermission,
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