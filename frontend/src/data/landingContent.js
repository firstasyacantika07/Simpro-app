/**
 * Konfigurasi konten terstruktur Landing Page SIMPRO.
 * Konten publik (email, jam operasional, pengumuman) disinkronkan dari tabel
 * `site_contents` melalui GET /api/public/site-contents.
 */

export const NAV_ITEMS = [
    { id: 'beranda', label: 'Beranda' },
    { id: 'fitur', label: 'Fitur' },
    { id: 'solusi', label: 'Solusi' },
    { id: 'tentang', label: 'Tentang' },
    { id: 'kontak', label: 'Kontak' },
];

export const DEFAULT_CONTACT = {
    address: 'Lokasi Kantor — Diatur via Kelola Konten Web',
    phone: 'Layanan Admin SIMPRO',
    email: 'simproapp1@gmail.com',
    hours: 'Senin - Sabtu, 08.00 - 17.00 WIB',
    socials: [
        { name: 'Facebook', href: '#kontak' },
        { name: 'Instagram', href: '#kontak' },
        { name: 'LinkedIn', href: '#kontak' },
    ],
};

export const HERO_SUPPORTING_POINTS = [
    'Monitoring progres proyek',
    'Pengelolaan material',
    'Dokumentasi dan laporan',
];

export const HERO_METRICS_ILLUSTRATION = [
    {
        id: 'progress',
        label: 'Project Progress',
        value: '72%',
        detail: 'Ilustrasi capaian fisik',
        accent: 'blue',
        barPercent: 72,
    },
    {
        id: 'mos',
        label: 'Material On Site',
        value: '148',
        unit: 'Item',
        detail: 'Ilustrasi stok aktif',
        accent: 'amber',
    },
    {
        id: 'reports',
        label: 'Daily Reports',
        value: '12',
        unit: 'Laporan',
        detail: 'Ilustrasi rekap harian',
        accent: 'blue',
    },
];

export const FEATURE_STRIP_ITEMS = [
    {
        id: 'analytics',
        title: 'Dashboard Analytics',
        desc: 'Ringkasan progres & stok lintas bangunan',
        icon: 'BarChart3',
        accent: 'blue',
    },
    {
        id: 'monitoring',
        title: 'Project Monitoring',
        desc: 'Pemantauan pekerjaan lapangan terukur',
        icon: 'Activity',
        accent: 'blue',
    },
    {
        id: 'team',
        title: 'Team Management',
        desc: 'Pengaturan anggota & hak akses peran',
        icon: 'Users',
        accent: 'blue',
    },
    {
        id: 'mos',
        title: 'Material On Site',
        desc: 'Pencatatan material datang & pemakaian',
        icon: 'Package',
        accent: 'amber',
    },
    {
        id: 'reporting',
        title: 'Reporting & Documentation',
        desc: 'Bukti foto lapangan & export PDF/Excel',
        icon: 'FileText',
        accent: 'blue',
    },
];

export const ABOUT_POINTS = [
    'Monitoring progres pekerjaan',
    'Pengelolaan material dan logistik',
    'Dokumentasi proyek terstruktur',
    'Informasi proyek yang terintegrasi',
];

export const CORE_FEATURES = {
    featured: {
        id: 'daily-progress',
        eyebrow: 'MODUL INTI LAPANGAN',
        title: 'Daily Progress Monitoring',
        desc: 'Catat realisasi fisik harian per bangunan lengkap dengan kondisi cuaca, catatan evaluasi, riwayat revisi, serta unggahan foto dokumentasi WebP teroptimasi.',
        icon: 'TrendingUp',
        highlights: [
            { label: 'Pencatatan per Bangunan', value: 'Terstruktur' },
            { label: 'Riwayat Revisi QS', value: 'Teraudit' },
            { label: 'Optimasi Foto Lapangan', value: 'WebP' },
        ],
    },
    secondary: [
        {
            id: 'project-management',
            title: 'Project Management',
            desc: 'Kelola daftar proyek, struktur bangunan, jadwal pelaksanaan, dan informasi proyek secara terpusat.',
            icon: 'Building2',
        },
        {
            id: 'material-on-site',
            title: 'Material On Site',
            desc: 'Rekam transaksi material datang dari supplier, pemakaian lapangan, dan saldo stok proyek secara akurat.',
            icon: 'Boxes',
            accent: 'amber',
        },
    ],
    grid: [
        {
            id: 'team-role',
            title: 'Team & Role Management',
            desc: 'Undang anggota via email, kelola persetujuan akses, dan terapkan permission sesuai posisi kerja.',
            icon: 'UserPlus',
        },
        {
            id: 'documentation',
            title: 'Project Documentation',
            desc: 'Arsipkan dokumentasi foto progres harian secara rapi dan mudah ditelusuri kembali oleh tim proyek.',
            icon: 'Camera',
        },
        {
            id: 'reports-analytics',
            title: 'Reports & Analytics',
            desc: 'Sajikan grafik progres dan stok material serta unduh rekap laporan siap cetak dalam format PDF dan Excel.',
            icon: 'FileSpreadsheet',
        },
    ],
};

export const ROLE_ITEMS = [
    {
        key: 'super_admin',
        name: 'Super Admin',
        desc: 'Kelola sistem, pengguna, permission, dan konten website.',
        icon: 'Crown',
        tone: 'amber',
    },
    {
        key: 'project_manager',
        name: 'Project Manager',
        desc: 'Kelola proyek, bangunan, anggota, dan monitoring proyek.',
        icon: 'Briefcase',
        tone: 'blue',
    },
    {
        key: 'admin_proyek',
        name: 'Admin Proyek',
        desc: 'Mengelola operasional proyek dan material sesuai hak akses.',
        icon: 'ClipboardList',
        tone: 'blue',
    },
    {
        key: 'qs',
        name: 'QS (Quantity Surveyor)',
        desc: 'Mencatat dan merevisi laporan progress harian.',
        icon: 'HardHat',
        tone: 'blue',
    },
    {
        key: 'logistik',
        name: 'Logistik',
        desc: 'Mengelola material masuk dan transaksi MOS.',
        icon: 'Truck',
        tone: 'amber',
    },
    {
        key: 'staff_proyek',
        name: 'Staff Proyek',
        desc: 'Memantau informasi proyek dan aktivitas lapangan sesuai hak akses.',
        icon: 'Users',
        tone: 'blue',
    },
];

export const WORKFLOW_STEPS = [
    {
        step: '01',
        role: 'Project Manager',
        title: 'Kelola Proyek & Anggota',
        desc: 'Project Manager mengelola proyek, bangunan, dan mengundang anggota tim sesuai peran.',
    },
    {
        step: '02',
        role: 'Role & Permission',
        title: 'Akses Workspace Terkontrol',
        desc: 'Anggota proyek mengakses workspace sesuai role dan matriks permission yang aktif.',
    },
    {
        step: '03',
        role: 'Quantity Surveyor',
        title: 'Pencatatan Progress Harian',
        desc: 'QS mencatat realisasi progress harian beserta foto dokumentasi dan revisi pekerjaan.',
    },
    {
        step: '04',
        role: 'Logistik',
        title: 'Pencatatan Material Masuk',
        desc: 'Logistik mencatat material datang dari supplier dan pemakaian pada modul MOS.',
    },
    {
        step: '05',
        role: 'Sistem SIMPRO',
        title: 'Informasi & Laporan Terpadu',
        desc: 'Sistem menyajikan informasi proyek, dokumentasi, grafik, dan laporan PDF/Excel.',
    },
];

export function parseSupportContent(supportRow) {
    if (!supportRow) {
        return {
            ...DEFAULT_CONTACT,
            title: 'Kontak & Dukungan SIMPRO',
            subtitle: 'Hubungi administrator sistem untuk aktivasi akun atau informasi implementasi.',
        };
    }

    const body = String(supportRow.body || '');
    const emailMatch = body.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const hoursMatch = body.match(/Jam Operasional:\s*([^|]+)/i);
    const phoneMatch = body.match(/(?:Telp|Telepon|Phone|HP|WA):\s*([^|]+)/i);
    const addressMatch = body.match(/(?:Alamat|Address):\s*([^|]+)/i);

    return {
        ...DEFAULT_CONTACT,
        email: emailMatch ? emailMatch[0].trim() : DEFAULT_CONTACT.email,
        hours: hoursMatch ? hoursMatch[1].trim() : DEFAULT_CONTACT.hours,
        phone: phoneMatch ? phoneMatch[1].trim() : DEFAULT_CONTACT.phone,
        address: addressMatch ? addressMatch[1].trim() : DEFAULT_CONTACT.address,
        title: supportRow.title || 'Kontak & Dukungan SIMPRO',
        subtitle:
            supportRow.subtitle ||
            'Hubungi administrator sistem untuk aktivasi akun atau informasi implementasi.',
    };
}
