import { NavLink } from 'react-router-dom';
import {
    LayoutDashboard,
    Building2,
    Users,
    TrendingUp,
    Package,
    FileSpreadsheet,
    ClipboardCheck,
    History,
    Truck,
    Image,
    Activity,
} from 'lucide-react';
import { useProjectWorkspace } from '../../context/ProjectWorkspaceContext';

const ICON_MAP = {
    LayoutDashboard,
    Building2,
    Users,
    TrendingUp,
    Package,
    FileSpreadsheet,
    ClipboardCheck,
    History,
    Truck,
    Image,
    Activity,
};

export default function MobileNavigation() {
    const { projectId, navItems } = useProjectWorkspace();
    const bottomItems = navItems.slice(0, 4);

    return (
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-[#0a101d]/95 backdrop-blur border-t border-slate-800 px-2 py-1.5">
            <div className="grid grid-cols-4 gap-1">
                {bottomItems.map((item) => {
                    const Icon = ICON_MAP[item.icon] || LayoutDashboard;
                    return (
                        <NavLink
                            key={item.id}
                            to={`/projects/${projectId}/${item.path}`}
                            className={({ isActive }) =>
                                `flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-medium transition ${isActive
                                    ? 'text-blue-400 bg-blue-600/15'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`
                            }
                        >
                            <Icon className="w-4 h-4 mb-0.5" />
                            <span className="truncate max-w-full">{item.label}</span>
                        </NavLink>
                    );
                })}
            </div>
        </nav>
    );
}