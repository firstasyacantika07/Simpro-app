import { useState } from 'react';
import {
    Bell,
    Building2,
    CheckCircle2,
    Clock,
    Mail,
    MapPin,
    UserCheck,
    X,
    XCircle,
} from 'lucide-react';
import apiClient, { getStoredUser, setAuthSession } from '../api/axiosClient';
import { useToast } from '../context/toastContext';
import RoleBadge from './workspace/RoleBadge';
import { normalizeWorkspaceRole } from '../context/ProjectWorkspaceContext';
import { formatDateId, formatDateTimeId } from '../utils/formatters';

export default function InvitationModal({
    open,
    onClose,
    pendingInvitations = [],
    notifications = [],
    onRefresh,
    onAccepted,
}) {
    const { showSuccess, showInfo, notifyApiError } = useToast();
    const [activeSubTab, setActiveSubTab] = useState('invitations');
    const [busyId, setBusyId] = useState(null);
    const [rejectReasonMap, setRejectReasonMap] = useState({});
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    if (!open) return null;

    const handleAccept = async (inv) => {
        setBusyId(inv.id);
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.post(`/api/invitations/${inv.id}/accept`);
            const nextToken = res.data?.accessToken || res.data?.token;
            if (res.data?.user || nextToken) {
                const current = getStoredUser() || {};
                setAuthSession({
                    ...(nextToken ? { accessToken: nextToken } : {}),
                    ...(res.data?.user
                        ? {
                              user: {
                                  ...current,
                                  ...res.data.user,
                              },
                          }
                        : {}),
                });
            }
            const msg = res.data?.message || `Anda bergabung ke proyek ${inv.nama_proyek}.`;
            setFeedback({
                type: 'success',
                text: msg,
            });
            showSuccess(msg);
            await onRefresh?.();
            onAccepted?.(res.data);
        } catch (err) {
            const msg = err?.response?.data?.message || 'Gagal menerima undangan proyek.';
            setFeedback({
                type: 'error',
                text: msg,
            });
            notifyApiError(err, msg);
        } finally {
            setBusyId(null);
        }
    };

    const handleReject = async (inv) => {
        setBusyId(inv.id);
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.post(`/api/invitations/${inv.id}/reject`, {
                reason: rejectReasonMap[inv.id] || '',
            });
            const msg = res.data?.message || 'Undangan proyek ditolak.';
            setFeedback({
                type: 'success',
                text: msg,
            });
            showInfo(msg);
            await onRefresh?.();
        } catch (err) {
            const msg = err?.response?.data?.message || 'Gagal menolak undangan proyek.';
            setFeedback({
                type: 'error',
                text: msg,
            });
            notifyApiError(err, msg);
        } finally {
            setBusyId(null);
        }
    };

    const handleMarkAllRead = async () => {
        try {
            await apiClient.patch('/api/invitations/notifications/read-all');
            await onRefresh?.();
        } catch {
            // Abaikan error minor
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#0e1626] border border-slate-700 rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl text-left">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                            <Mail className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-white">
                                Undangan Proyek & Notifikasi
                            </h2>
                            <p className="text-xs text-slate-400">
                                Konfirmasi undangan bergabung proyek atau lihat riwayat notifikasi Anda.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                        aria-label="Tutup modal undangan"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Sub-tabs */}
                <div className="px-6 pt-3 border-b border-slate-800 flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setActiveSubTab('invitations')}
                        className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer ${
                            activeSubTab === 'invitations'
                                ? 'border-blue-500 text-blue-400'
                                : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                    >
                        Undangan Pending ({pendingInvitations.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveSubTab('notifications')}
                        className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer ${
                            activeSubTab === 'notifications'
                                ? 'border-blue-500 text-blue-400'
                                : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                    >
                        Notifikasi ({notifications.length})
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 overflow-y-auto space-y-4 flex-1">
                    {feedback.type === 'error' && feedback.text && (
                        <div className="px-4 py-3 rounded-xl text-xs border bg-rose-500/10 border-rose-500/30 text-rose-300 flex items-center justify-between gap-2">
                            <span>{feedback.text}</span>
                            <button
                                type="button"
                                onClick={() => setFeedback({ type: '', text: '' })}
                                className="text-rose-200 hover:text-white cursor-pointer"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    )}

                    {activeSubTab === 'invitations' ? (
                        pendingInvitations.length === 0 ? (
                            <div className="py-10 text-center space-y-2">
                                <CheckCircle2 className="w-9 h-9 text-slate-600 mx-auto" />
                                <p className="text-sm font-medium text-slate-300">
                                    Tidak Ada Undangan Menunggu Konfirmasi
                                </p>
                                <p className="text-xs text-slate-500">
                                    Semua undangan proyek Anda sudah diproses atau belum ada undangan baru.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {pendingInvitations.map((inv) => {
                                    const isBusy = busyId === inv.id;
                                    const rKey = normalizeWorkspaceRole(inv.role_code);
                                    return (
                                        <div
                                            key={inv.id}
                                            className="bg-[#131c2e] border border-slate-700/80 rounded-2xl p-5 space-y-4"
                                        >
                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                                <div className="space-y-1">
                                                    <div className="flex items-center gap-2 text-white font-bold text-sm">
                                                        <Building2 className="w-4 h-4 text-blue-400 shrink-0" />
                                                        <span>{inv.nama_proyek}</span>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                                                        <MapPin className="w-3.5 h-3.5 text-slate-500" />
                                                        <span>{inv.lokasi || 'Lokasi belum diisi'}</span>
                                                    </div>
                                                </div>
                                                <RoleBadge roleCode={inv.role_code} roleKey={rKey} />
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-[#0b1220] border border-slate-800 rounded-xl p-3 text-xs">
                                                <div className="flex items-center gap-2 text-slate-300">
                                                    <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                                    <span>
                                                        Diundang oleh:{' '}
                                                        <strong className="text-white">
                                                            {inv.inviter_nama || 'Project Manager'}
                                                        </strong>
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2 text-slate-300">
                                                    <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                                    <span>
                                                        Berlaku hingga:{' '}
                                                        <strong className="text-white">
                                                            {formatDateId(inv.expires_at)}
                                                        </strong>
                                                    </span>
                                                </div>
                                            </div>

                                            <div>
                                                <input
                                                    type="text"
                                                    placeholder="Alasan penolakan (opsional jika menolak)"
                                                    value={rejectReasonMap[inv.id] || ''}
                                                    onChange={(e) =>
                                                        setRejectReasonMap((prev) => ({
                                                            ...prev,
                                                            [inv.id]: e.target.value,
                                                        }))
                                                    }
                                                    className="w-full bg-[#0b1220] border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 placeholder-slate-500"
                                                />
                                            </div>

                                            <div className="flex flex-wrap justify-end gap-2.5">
                                                <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() => handleReject(inv)}
                                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
                                                >
                                                    <XCircle className="w-4 h-4" />
                                                    <span>Reject</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() => handleAccept(inv)}
                                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                                                >
                                                    <CheckCircle2 className="w-4 h-4" />
                                                    <span>
                                                        {isBusy ? 'Memproses...' : 'Accept & Gabung Proyek'}
                                                    </span>
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )
                    ) : (
                        <div className="space-y-3">
                            {notifications.length > 0 && (
                                <div className="flex justify-end">
                                    <button
                                        type="button"
                                        onClick={handleMarkAllRead}
                                        className="text-xs text-blue-400 hover:text-blue-300 cursor-pointer"
                                    >
                                        Tandai semua sudah dibaca
                                    </button>
                                </div>
                            )}

                            {notifications.length === 0 ? (
                                <div className="py-10 text-center space-y-2">
                                    <Bell className="w-9 h-9 text-slate-600 mx-auto" />
                                    <p className="text-xs text-slate-500">
                                        Belum ada riwayat notifikasi.
                                    </p>
                                </div>
                            ) : (
                                notifications.map((n) => (
                                    <div
                                        key={n.id}
                                        className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                                            n.is_read
                                                ? 'bg-[#131c2e]/50 border-slate-800 text-slate-400'
                                                : 'bg-blue-500/10 border-blue-500/30 text-slate-200'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-semibold text-white">{n.title}</span>
                                            <span className="text-[11px] text-slate-500">
                                                {formatDateTimeId(n.created_at)}
                                            </span>
                                        </div>
                                        <p className="leading-relaxed">{n.message}</p>
                                    </div>
                                ))
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
