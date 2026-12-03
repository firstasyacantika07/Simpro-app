import { Lock } from 'lucide-react';
import { useProjectWorkspace } from '../../context/ProjectWorkspaceContext';

export default function PermissionGuard({
    permission,
    allowedRoles = [],
    fallback = null,
    silent = false,
    children,
}) {
    const { hasPermission, roleKey, isSuperAdmin } = useProjectWorkspace();

    if (isSuperAdmin) {
        return children;
    }

    const permAllowed = permission ? hasPermission(permission) : true;
    const roleAllowed =
        allowedRoles.length === 0 ? true : allowedRoles.includes(roleKey);

    if (permAllowed && roleAllowed) {
        return children;
    }

    if (silent) {
        return null;
    }

    if (fallback) {
        return fallback;
    }

    return (
        <div className="bg-[#0e1626] border border-amber-500/30 rounded-2xl p-6 text-center space-y-2">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-white">
                Fitur Tidak Tersedia untuk Role Anda
            </h3>
            <p className="text-xs text-slate-400">
                Hak akses <span className="font-mono text-amber-300">{permission || roleKey}</span> tidak diaktifkan pada peran Anda saat ini.
            </p>
        </div>
    );
}