import { useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { ProjectWorkspaceProvider } from '../../context/ProjectWorkspaceContext';
import ProjectAccessGuard from './ProjectAccessGuard';
import DynamicSidebar from './DynamicSidebar';
import ProjectHeader from './ProjectHeader';
import MobileNavigation from './MobileNavigation';
import { logoutRequest } from '../../api/axiosClient';

export default function ProjectWorkspaceLayout({ currentUser }) {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const navigate = useNavigate();

    const handleLogout = async () => {
        await logoutRequest();
        navigate('/login', { replace: true });
    };

    return (
        <ProjectWorkspaceProvider currentUser={currentUser}>
            <ProjectAccessGuard>
                <div className="min-h-screen bg-[#070c16] text-slate-100 flex items-stretch text-left">
                    <DynamicSidebar
                        mobileOpen={mobileMenuOpen}
                        onCloseMobile={() => setMobileMenuOpen(false)}
                        onLogout={handleLogout}
                    />

                    <div className="flex-1 min-w-0 flex flex-col pb-16 lg:pb-0">
                        <ProjectHeader onOpenMobileMenu={() => setMobileMenuOpen(true)} />
                        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
                            <Outlet />
                        </main>
                    </div>

                    <MobileNavigation />
                </div>
            </ProjectAccessGuard>
        </ProjectWorkspaceProvider>
    );
}