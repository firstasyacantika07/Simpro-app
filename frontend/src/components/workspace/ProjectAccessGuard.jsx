import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, Loader2 } from 'lucide-react';
import { useProjectWorkspace } from '../../context/ProjectWorkspaceContext';

export default function ProjectAccessGuard({ children }) {
    const { loading, error, project } = useProjectWorkspace();

    if (loading) {
        return (
            <div className="min-h-screen bg-[#070c16] text-slate-200 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                <p className="text-xs text-slate-400">Memverifikasi hak akses proyek...</p>
            </div>
        );
    }

    if (error || !project) {
        return (
            <div className="min-h-screen bg-[#070c16] text-slate-100 flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-[#0e1626] border border-rose-500/30 rounded-2xl p-6 text-center space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center mx-auto">
                        <ShieldAlert className="w-6 h-6" />
                    </div>
                    <h1 className="text-lg font-bold text-white">Akses Proyek Ditolak</h1>
                    <p className="text-xs text-slate-400 leading-relaxed">
                        {error?.message ||
                            'Anda tidak terdaftar sebagai anggota aktif pada proyek ini.'}
                    </p>
                    <Link
                        to="/portal"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Kembali ke Portal Proyek</span>
                    </Link>
                </div>
            </div>
        );
    }

    return children;
}