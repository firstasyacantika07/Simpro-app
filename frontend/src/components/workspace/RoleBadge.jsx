const ROLE_STYLES = {
    superadmin: {
        label: 'Super Admin',
        className: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    },
    pm: {
        label: 'Project Manager',
        className: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    },
    admin_proyek: {
        label: 'Admin Proyek',
        className: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    },
    qs: {
        label: 'QS',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    },
    logistik: {
        label: 'Logistik',
        className: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    },
    staff_proyek: {
        label: 'Staff Proyek',
        className: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    },
};

function normalizeRoleKey(role) {
    const raw = String(role || '').trim().toLowerCase();
    if (!raw) return 'staff_proyek';
    if (raw.includes('super')) return 'superadmin';
    if (raw === 'pm' || raw.includes('project manager') || raw.includes('proyek manager')) {
        return 'pm';
    }
    if (raw.includes('admin')) return 'admin_proyek';
    if (raw === 'qs' || raw.includes('quantity')) return 'qs';
    if (raw.includes('logistik')) return 'logistik';
    if (raw.includes('staff')) return 'staff_proyek';
    return raw.replace(/\s+/g, '_');
}

export default function RoleBadge({ role, className = '' }) {
    const key = normalizeRoleKey(role);
    const meta = ROLE_STYLES[key] || {
        label: String(role || 'Anggota Proyek'),
        className: 'bg-slate-700/40 text-slate-200 border-slate-600/50',
    };

    return (
        <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${meta.className} ${className}`.trim()}
        >
            {meta.label}
        </span>
    );
}