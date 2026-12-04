export const SYSTEM_ROLES = ['super_admin', 'user'];

export const OFFICIAL_POSISI_LIST = [
    'project_manager',
    'admin_proyek',
    'qs',
    'logistik',
    'staff_proyek',
];

export const POSISI_LABELS = {
    project_manager: 'Project Manager',
    admin_proyek: 'Admin Proyek',
    qs: 'QS (Quantity Surveyor)',
    logistik: 'Logistik',
    staff_proyek: 'Staff Proyek',
};

export function normalizeSystemRole(rawRole = '') {
    const clean = String(rawRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (clean === 'superadmin' || clean === 'super_admin') return 'super_admin';
    if (clean === 'user') return 'user';
    return clean;
}

export function normalizePosisiKey(rawPosisi = '') {
    if (rawPosisi === null || rawPosisi === undefined) return null;
    const clean = String(rawPosisi).trim().toLowerCase().replace(/\s+/g, ' ');
    if (!clean) return null;

    if (['pm', 'project manager', 'proyek manager', 'project_manager'].includes(clean)) {
        return 'project_manager';
    }
    if (['admin proyek', 'admin_proyek', 'admin'].includes(clean)) {
        return 'admin_proyek';
    }
    if (['qs', 'qs (quantity surveyor)', 'quantity surveyor'].includes(clean)) {
        return 'qs';
    }
    if (clean === 'logistik') {
        return 'logistik';
    }
    if (['staff proyek', 'staff_proyek', 'staff'].includes(clean)) {
        return 'staff_proyek';
    }
    if (['superadmin', 'super_admin', 'super admin'].includes(clean)) {
        return 'super_admin';
    }

    return clean.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || null;
}

export function isSuperAdminUser(user) {
    return normalizeSystemRole(user?.role) === 'super_admin';
}

export function isRecognizedRole(user) {
    return SYSTEM_ROLES.includes(normalizeSystemRole(user?.role));
}

export function getPositionDashboardPath(rawPosisi) {
    switch (normalizePosisiKey(rawPosisi)) {
        case 'project_manager':
            return '/project-manager/dashboard';
        case 'admin_proyek':
            return '/admin-proyek/dashboard';
        case 'qs':
            return '/qs/dashboard';
        case 'logistik':
            return '/logistik/dashboard';
        case 'staff_proyek':
            return '/staff-proyek/dashboard';
        default:
            return '/waiting-invitation';
    }
}

export function resolvePostLoginPath(user) {
    if (!user) return '/login';
    const role = normalizeSystemRole(user.role);

    if (role === 'super_admin') {
        return '/super-admin/dashboard';
    }

    if (role === 'user') {
        const posisi = normalizePosisiKey(user.posisi);
        switch (posisi) {
            case 'project_manager':
                return '/project-manager/dashboard';
            case 'admin_proyek':
                return '/admin-proyek/dashboard';
            case 'qs':
                return '/qs/dashboard';
            case 'logistik':
                return '/logistik/dashboard';
            case 'staff_proyek':
                return '/staff-proyek/dashboard';
            default:
                if (posisi && user?.active_project_id) {
                    return `/projects/${user.active_project_id}/overview`;
                }
                return '/waiting-invitation';
        }
    }

    return '/unauthorized';
}

export function resolveActiveRoleLabel(user) {
    if (!user) return 'Pengguna';
    const role = normalizeSystemRole(user.role);
    if (role === 'super_admin') return 'Super Admin';
    if (role !== 'user') return 'Role Tidak Dikenali';

    const posisi = normalizePosisiKey(user.posisi);
    if (!posisi) return 'Menunggu Undangan';
    return POSISI_LABELS[posisi] || user.posisi_label || user.posisi;
}

export function getSuperAdminNavGroups(pendingCount = 0) {
    return [
        {
            groupLabel: 'Pusat Kontrol',
            items: [
                { id: 'overview', label: 'Dashboard Overview', icon: 'LayoutDashboard' },
                {
                    id: 'invitations',
                    label: 'Status Undangan',
                    icon: 'MailCheck',
                    badge: pendingCount > 0 ? pendingCount : null,
                },
                { id: 'portal-link', to: '/portal', label: 'Portal Proyek', icon: 'Building2' },
            ],
        },
        {
            groupLabel: 'Manajemen Akses',
            items: [
                { id: 'users', label: 'User, Role & Posisi', icon: 'Users' },
                { id: 'roles', label: 'Konfigurasi Posisi', icon: 'ShieldCheck' },
                { id: 'permissions', label: 'Permission Matrix', icon: 'KeyRound' },
            ],
        },
        {
            groupLabel: 'Sistem & Monitoring',
            items: [
                { id: 'content', label: 'Website Content', icon: 'Globe' },
                { id: 'projects', label: 'Seluruh Proyek', icon: 'Building2' },
                { id: 'mos', label: 'MOS Lintas Proyek', icon: 'Package' },
                { id: 'logs', label: 'System Analytics & Log', icon: 'Activity' },
            ],
        },
    ];
}

export function getGlobalPortalNavGroups({
    user,
    projects = [],
    pendingCount = 0,
}) {
    const role = normalizeSystemRole(user?.role);
    const posisi = role === 'user' ? normalizePosisiKey(user?.posisi) : null;
    const globalItems = [];

    if (role === 'super_admin') {
        globalItems.push({
            id: 'superadmin',
            to: '/super-admin/dashboard',
            label: 'Dashboard Super Admin',
            icon: 'ShieldCheck',
        });
        globalItems.push({
            id: 'portal',
            to: '/portal',
            label: 'Portal Proyek',
            icon: 'LayoutDashboard',
        });
    } else {
        if (posisi) {
            globalItems.push({
                id: 'position-dashboard',
                to: getPositionDashboardPath(posisi),
                label: `Dashboard ${POSISI_LABELS[posisi] || posisi}`,
                icon: 'LayoutDashboard',
            });
        } else {
            globalItems.push({
                id: 'waiting',
                to: '/waiting-invitation',
                label: 'Menunggu Undangan',
                icon: 'Clock',
            });
        }

        globalItems.push({
            id: 'portal',
            to: '/portal',
            label: 'Portal Proyek',
            icon: 'Building2',
        });

        globalItems.push({
            id: 'notifications',
            action: 'notifications',
            label: 'Undangan & Notifikasi',
            icon: 'Bell',
            badge: pendingCount > 0 ? pendingCount : null,
        });
    }

    const groups = [
        {
            groupLabel: role === 'super_admin' ? 'Navigasi Super Admin' : 'Navigasi Pengguna',
            items: globalItems,
        },
    ];

    if (projects.length > 0) {
        groups.push({
            groupLabel: 'Proyek Aktif Anda',
            items: projects.slice(0, 8).map((p) => ({
                id: `project-${p.id}`,
                to: `/projects/${p.id}/overview`,
                label: p.nama_proyek,
                sublabel:
                    role === 'super_admin'
                        ? 'Super Admin'
                        : POSISI_LABELS[normalizePosisiKey(p.role_di_proyek)] || p.role_di_proyek || '',
                icon: 'Building2',
            })),
        });
    }

    return groups;
}
