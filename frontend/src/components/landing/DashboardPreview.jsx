import { useState } from 'react';
import {
    Activity,
    BarChart3,
    Building2,
    FileText,
    Package,
    Users,
} from 'lucide-react';

const PREVIEW_TABS = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'progress', label: 'Progress', icon: Activity },
    { id: 'mos', label: 'Material On Site', icon: Package },
];

const PROGRESS_ROWS = [
    { label: 'Struktur Utama', value: 84, color: 'bg-[#1677E8]' },
    { label: 'Arsitektur', value: 68, color: 'bg-[#2D8CFA]' },
    { label: 'MEP', value: 54, color: 'bg-[#1677E8]' },
    { label: 'Finishing', value: 42, color: 'bg-[#F0AD3D]' },
];

const MOS_ITEMS = [
    { name: 'Besi Beton D13', qty: '420 Btg', state: 'Aman' },
    { name: 'Semen Portland 50kg', qty: '185 Sak', state: 'Aman' },
    { name: 'Bata Ringan AAC', qty: '28 m³', state: 'Menipis' },
];

/**
 * Preview interaktif antarmuka Workspace SIMPRO.
 * Diberi label jelas sebagai ilustrasi UI agar tidak menampilkan data proyek privat.
 */
export default function DashboardPreview() {
    const [activeTab, setActiveTab] = useState('overview');

    return (
        <div className="rounded-[10px] bg-[#102338] border border-white/10 shadow-[0_18px_42px_rgba(0,0,0,0.45)] overflow-hidden">
            {/* Browser/Window Bar */}
            <div className="flex items-center justify-between px-4 py-2.5 bg-[#071321] border-b border-white/10">
                <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" aria-hidden="true" />
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" aria-hidden="true" />
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" aria-hidden="true" />
                    <span className="ml-2 text-[11px] font-medium text-[#AAB8C8] truncate">
                        Workspace Proyek — SIMPRO
                    </span>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#102338] border border-white/10 text-[#AAB8C8] shrink-0">
                    Ilustrasi UI
                </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12">
                {/* Sidebar Mini */}
                <div className="sm:col-span-4 bg-[#0B1A2A] border-b sm:border-b-0 sm:border-r border-white/10 p-3.5 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center gap-2 px-2 py-1.5 mb-3">
                            <div className="w-6 h-6 rounded-md bg-[#1677E8] flex items-center justify-center text-[#F5F7FA] shrink-0">
                                <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                                <div translate="no" className="text-xs font-bold text-[#F5F7FA] leading-none">
                                    SIMPRO
                                </div>
                                <div className="text-[10px] text-[#718196] mt-0.5 truncate">
                                    Project Workspace
                                </div>
                            </div>
                        </div>

                        <div
                            role="tablist"
                            aria-label="Preview Modul Workspace SIMPRO"
                            className="flex sm:flex-col gap-1 overflow-x-auto sm:overflow-visible"
                        >
                            {PREVIEW_TABS.map((tab) => {
                                const Icon = tab.icon;
                                const isSelected = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={isSelected}
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`flex items-center gap-2 px-2.5 py-2 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677E8] ${
                                            isSelected
                                                ? 'bg-[#102338] text-[#F5F7FA] border border-white/12'
                                                : 'text-[#AAB8C8] hover:text-[#F5F7FA] hover:bg-white/5 border border-transparent'
                                        }`}
                                    >
                                        <Icon
                                            aria-hidden="true"
                                            className={`w-3.5 h-3.5 shrink-0 ${
                                                tab.id === 'mos'
                                                    ? 'text-[#F0AD3D]'
                                                    : 'text-[#1677E8]'
                                            }`}
                                        />
                                        <span>{tab.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="hidden sm:block mt-3 pt-3 border-t border-white/10 space-y-1.5 px-2 text-[11px] text-[#718196]">
                            <div className="flex items-center gap-2">
                                <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Anggota &amp; Peran</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Export PDF &amp; Excel</span>
                            </div>
                        </div>
                    </div>

                    <div className="hidden sm:block mt-4 pt-3 border-t border-white/10 text-[10px] text-[#718196]">
                        Akses data aktual tersedia setelah login.
                    </div>
                </div>

                {/* Main Content Panel */}
                <div className="sm:col-span-8 p-4 sm:p-5 bg-[#071321] flex flex-col justify-between gap-4">
                    <div className="grid grid-cols-3 gap-2.5 simpro-tabular">
                        <div className="p-3 rounded-lg bg-[#102338] border border-white/10">
                            <div className="text-[10px] text-[#718196]">Progress Fisik</div>
                            <div className="text-base sm:text-lg font-bold text-[#F5F7FA] mt-0.5">
                                72%
                            </div>
                            <div className="text-[10px] text-[#2D8CFA]">Ilustrasi</div>
                        </div>
                        <div className="p-3 rounded-lg bg-[#102338] border border-white/10">
                            <div className="text-[10px] text-[#718196]">Item MOS</div>
                            <div className="text-base sm:text-lg font-bold text-[#F5F7FA] mt-0.5">
                                148
                            </div>
                            <div className="text-[10px] text-[#F0AD3D]">Ilustrasi</div>
                        </div>
                        <div className="p-3 rounded-lg bg-[#102338] border border-white/10">
                            <div className="text-[10px] text-[#718196]">Laporan Harian</div>
                            <div className="text-base sm:text-lg font-bold text-[#F5F7FA] mt-0.5">
                                12
                            </div>
                            <div className="text-[10px] text-[#AAB8C8]">Ilustrasi</div>
                        </div>
                    </div>

                    {activeTab === 'mos' ? (
                        <div className="rounded-lg bg-[#0B1A2A] border border-white/10 p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-[#F5F7FA]">
                                    Ringkasan Stok Material On Site
                                </span>
                                <span className="text-[10px] text-[#718196]">Contoh Data</span>
                            </div>
                            <div className="divide-y divide-white/10">
                                {MOS_ITEMS.map((item) => (
                                    <div
                                        key={item.name}
                                        className="flex items-center justify-between py-2 first:pt-0 last:pb-0 text-xs"
                                    >
                                        <span className="text-[#F5F7FA] font-medium">
                                            {item.name}
                                        </span>
                                        <div className="flex items-center gap-2.5 simpro-tabular">
                                            <span className="text-[#AAB8C8]">{item.qty}</span>
                                            <span
                                                className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                                                    item.state === 'Aman'
                                                        ? 'bg-[#1677E8]/15 text-[#2D8CFA]'
                                                        : 'bg-[#F0AD3D]/15 text-[#F0AD3D]'
                                                }`}
                                            >
                                                {item.state}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-lg bg-[#0B1A2A] border border-white/10 p-3.5 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-[#F5F7FA]">
                                    {activeTab === 'progress'
                                        ? 'Capaian Progres per Bidang Pekerjaan'
                                        : 'Visualisasi Progres & Material'}
                                </span>
                                <span className="text-[10px] text-[#718196]">Contoh Data</span>
                            </div>
                            <div className="space-y-2.5 simpro-tabular">
                                {PROGRESS_ROWS.map((row) => (
                                    <div key={row.label} className="space-y-1">
                                        <div className="flex items-center justify-between text-[11px]">
                                            <span className="text-[#AAB8C8]">{row.label}</span>
                                            <span className="font-semibold text-[#F5F7FA]">
                                                {row.value}%
                                            </span>
                                        </div>
                                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                                            <div
                                                className={`h-full rounded-full ${row.color}`}
                                                style={{ width: `${row.value}%` }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
