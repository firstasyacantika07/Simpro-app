import { Navigate } from 'react-router-dom';
import { useProjectWorkspace } from '../../context/ProjectWorkspaceContext';
import ProjectManagerPages from './ProjectManagerPages';
import AdminProyekPages from './AdminProyekPages';
import QsWorkspacePages from './QsWorkspacePages';
import LogistikWorkspacePages from './LogistikWorkspacePages';

function normalizeWorkspaceRole(role) {
    const raw = String(role || '').trim().toLowerCase();
    if (!raw) return 'staff_proyek';
    if (raw.includes('super')) return 'superadmin';
    if (raw === 'pm' || raw.includes('project manager') || raw.includes('proyek manager')) {
        return 'pm';
    }
    if (raw === 'admin_proyek' || raw.includes('admin proyek') || raw === 'admin') {
        return 'admin_proyek';
    }
    if (raw === 'qs' || raw.includes('quantity')) return 'qs';
    if (raw.includes('logistik')) return 'logistik';
    if (raw.includes('staff')) return 'staff_proyek';
    return raw.replace(/\s+/g, '_');
}

function normalizeQsSection(rawSection = 'overview') {
    const key = String(rawSection || 'overview').trim().toLowerCase();
    if (
        key === 'reports' ||
        key === 'history' ||
        key === 'report-history' ||
        key === 'progress-history'
    ) {
        return 'history';
    }
    if (key === 'input' || key === 'progress-input' || key === 'daily-progress') {
        return 'input';
    }
    if (
        key === 'project-info' ||
        key === 'project-access' ||
        key === 'info' ||
        key === 'info-proyek'
    ) {
        return 'project-info';
    }
    return 'overview';
}

export default function WorkspaceOverviewRouter({ section = 'overview' }) {
    const workspace = useProjectWorkspace();

    if (workspace?.loading) {
        return (
            <div className="min-h-[240px] flex items-center justify-center text-xs text-slate-400">
                Memuat workspace proyek...
            </div>
        );
    }

    const rawRole =
        workspace?.roleKey ||
        workspace?.projectRole ||
        workspace?.roleCode ||
        workspace?.role;
    const roleKey = normalizeWorkspaceRole(rawRole);

    if (roleKey === 'logistik') {
        if (section === 'mos') {
            return <LogistikWorkspacePages section="material-in" />;
        }
        if (section === 'reports') {
            return <LogistikWorkspacePages section="mos-recap" />;
        }
        return <LogistikWorkspacePages section={section || 'overview'} />;
    }

    if (roleKey === 'qs') {
        return <QsWorkspacePages section={normalizeQsSection(section)} />;
    }

    if (roleKey === 'staff_proyek') {
        return <Navigate to="../documentation" replace />;
    }

    if (roleKey === 'admin_proyek') {
        return <AdminProyekPages section={section} />;
    }

    return <ProjectManagerPages section={section} />;
}