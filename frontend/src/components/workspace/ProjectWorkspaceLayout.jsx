import { useState, useEffect, useCallback } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { ProjectWorkspaceProvider } from '../../context/ProjectWorkspaceContext';
import ProjectAccessGuard from './ProjectAccessGuard';
import AppSidebar from '../AppSidebar';
import ProjectHeader from './ProjectHeader';
import MobileNavigation from './MobileNavigation';
import InvitationModal from '../InvitationModal';
import apiClient from '../../api/axiosClient';
import { useLogoutConfirmation } from '../../context/logoutConfirmContext';

export default function ProjectWorkspaceLayout({ currentUser }) {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [inviteModalOpen, setInviteModalOpen] = useState(false);
    const [pendingInvitations, setPendingInvitations] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const navigate = useNavigate();
    const requestLogout = useLogoutConfirmation();

    const loadWorkspaceNotifications = useCallback(async () => {
        try {
            const [invRes, notifRes] = await Promise.all([
                apiClient.get('/api/invitations/mine').catch(() => ({ data: { data: [] } })),
                apiClient.get('/api/invitations/notifications').catch(() => ({ data: { data: [] } })),
            ]);
            setPendingInvitations(invRes.data?.data || []);
            setNotifications(notifRes.data?.data || []);
        } catch {
            // Abaikan error minor
        }
    }, []);

    useEffect(() => {
        loadWorkspaceNotifications();
    }, [loadWorkspaceNotifications]);

    const handleLogout = () => {
        requestLogout();
    };

    const unreadCount = notifications.filter((n) => !n.is_read).length;
    const badgeCount = Math.max(pendingInvitations.length, unreadCount);

    return (
        <ProjectWorkspaceProvider currentUser={currentUser}>
            <ProjectAccessGuard>
                <div className="min-h-screen bg-[#070c16] text-slate-100 flex items-stretch text-left">
                    <AppSidebar
                        mode="workspace"
                        mobileOpen={mobileMenuOpen}
                        onCloseMobile={() => setMobileMenuOpen(false)}
                        onOpenNotifications={() => setInviteModalOpen(true)}
                        pendingCount={badgeCount}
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

                <InvitationModal
                    open={inviteModalOpen}
                    onClose={() => setInviteModalOpen(false)}
                    pendingInvitations={pendingInvitations}
                    notifications={notifications}
                    onRefresh={loadWorkspaceNotifications}
                    onAccepted={(res) => {
                        if (res?.project_id) {
                            setInviteModalOpen(false);
                            navigate(`/projects/${res.project_id}/overview`);
                        }
                    }}
                />
            </ProjectAccessGuard>
        </ProjectWorkspaceProvider>
    );
}
