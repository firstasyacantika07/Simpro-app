export function formatDateTimeId(value) {
    if (!value) return '-';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

export function formatDateId(value) {
    if (!value) return '-';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

export function formatNumberId(value, decimals = 2) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '0';
    return n.toLocaleString('id-ID', {
        minimumFractionDigits: 0,
        maximumFractionDigits: decimals,
    });
}

const INVITATION_STATUS_META = {
    Pending: {
        label: 'Menunggu Konfirmasi',
        className: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    },
    Accepted: {
        label: 'Diterima',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    },
    Rejected: {
        label: 'Ditolak',
        className: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    },
    Expired: {
        label: 'Kedaluwarsa',
        className: 'bg-slate-600/20 text-slate-300 border-slate-500/30',
    },
    Cancelled: {
        label: 'Dibatalkan',
        className: 'bg-slate-700/30 text-slate-400 border-slate-600/30',
    },
    // Kompatibilitas data lama
    pending_approval: {
        label: 'Menunggu Persetujuan',
        className: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    },
    approved: {
        label: 'Disetujui',
        className: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    },
    active: {
        label: 'Aktif',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    },
    rejected: {
        label: 'Ditolak',
        className: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    },
};

export function getInvitationStatusMeta(status) {
    return (
        INVITATION_STATUS_META[status] || {
            label: status || '-',
            className: 'bg-slate-800 text-slate-300 border-slate-700',
        }
    );
}

const ACTION_LABELS = {
    USER_LOGIN: { label: 'Login Pengguna', tone: 'bg-blue-500/15 text-blue-300' },
    USER_REGISTERED: { label: 'Registrasi Akun Baru', tone: 'bg-emerald-500/15 text-emerald-300' },
    USER_REGISTERED_VIA_INVITATION: { label: 'Registrasi via Undangan', tone: 'bg-emerald-500/15 text-emerald-300' },
    USER_CREATED: { label: 'Akun Pengguna Dibuat', tone: 'bg-emerald-500/15 text-emerald-300' },
    USER_UPDATED: { label: 'Data Pengguna Diperbarui', tone: 'bg-amber-500/15 text-amber-300' },
    USER_ROLE_UPDATED: { label: 'Perubahan Role Pengguna', tone: 'bg-purple-500/15 text-purple-300' },
    USER_SOFT_DELETED: { label: 'Akun Diarsipkan (Soft Delete)', tone: 'bg-rose-500/15 text-rose-300' },
    USER_DELETED: { label: 'Akun Dihapus Permanen', tone: 'bg-rose-500/15 text-rose-300' },
    PROJECT_CREATED: { label: 'Proyek Baru Dibuat', tone: 'bg-emerald-500/15 text-emerald-300' },
    PROJECT_ROLE_CREATED: { label: 'Role Baru Ditambahkan', tone: 'bg-blue-500/15 text-blue-300' },
    PROJECT_ROLE_UPDATED: { label: 'Role Diperbarui', tone: 'bg-amber-500/15 text-amber-300' },
    PROJECT_ROLE_DELETED: { label: 'Role Dihapus', tone: 'bg-rose-500/15 text-rose-300' },
    ROLE_PERMISSIONS_UPDATED: { label: 'Permission Role Disimpan', tone: 'bg-indigo-500/15 text-indigo-300' },
    INVITATION_SENT: { label: 'Undangan Dikirim', tone: 'bg-sky-500/15 text-sky-300' },
    INVITATION_REQUEST_CREATED: { label: 'Undangan Dibuat', tone: 'bg-sky-500/15 text-sky-300' },
    INVITATION_ACCEPTED: { label: 'Undangan Diterima', tone: 'bg-emerald-500/15 text-emerald-300' },
    INVITATION_REJECTED: { label: 'Undangan Ditolak', tone: 'bg-rose-500/15 text-rose-300' },
    INVITATION_CANCELLED: { label: 'Undangan Dibatalkan', tone: 'bg-slate-700/40 text-slate-300' },
    INVITATION_CANCELLED_BY_ADMIN: { label: 'Undangan Dibatalkan Admin', tone: 'bg-rose-500/15 text-rose-300' },
    INVITATION_RESENT: { label: 'Undangan Dikirim Ulang', tone: 'bg-amber-500/15 text-amber-300' },
    MOS_INCOMING_BATCH_CREATED: { label: 'Penerimaan Material (MOS)', tone: 'bg-cyan-500/15 text-cyan-300' },
    WEBSITE_CONTENT_UPDATED: { label: 'Konten Website Diperbarui', tone: 'bg-indigo-500/15 text-indigo-300' },
};

export function getActivityActionMeta(action) {
    return (
        ACTION_LABELS[action] || {
            label: String(action || 'Aktivitas')
                .replace(/_/g, ' ')
                .toLowerCase()
                .replace(/\b\w/g, (c) => c.toUpperCase()),
            tone: 'bg-slate-800 text-slate-300',
        }
    );
}

const DETAIL_FIELD_LABELS = {
    nama: 'Nama Lengkap',
    email: 'Email',
    invited_email: 'Email Undangan',
    role: 'Role Sistem',
    posisi: 'Posisi / Role',
    relations_total: 'Total Relasi Data',
    role_code: 'Role Proyek',
    requested_role_code: 'Role Ditawarkan',
    approved_role_code: 'Role Ditetapkan',
    role_name: 'Nama Role',
    previous_role_name: 'Role Sebelumnya',
    description: 'Deskripsi',
    is_active: 'Status Aktif',
    nama_proyek: 'Nama Proyek',
    lokasi: 'Lokasi',
    items_count: 'Jumlah Item',
    no_surat_jalan: 'No. Surat Jalan',
    supplier: 'Supplier',
    user_exists: 'Akun Sudah Terdaftar',
    email_sent: 'Email Terkirim',
    updated_count: 'Jumlah Izin Diubah',
    rejection_reason: 'Alasan Penolakan',
    pending_invitations_linked: 'Undangan Tertaut',
    content_key: 'Bagian Konten',
    title: 'Judul',
};

function formatDetailValue(key, val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'boolean') {
        if (key === 'is_active') return val ? 'Aktif' : 'Nonaktif';
        return val ? 'Ya' : 'Tidak';
    }
    if (typeof val === 'number') {
        return formatNumberId(val);
    }
    if (Array.isArray(val)) {
        return val.length > 0 ? val.join(', ') : null;
    }
    if (typeof val === 'object') {
        return Object.entries(val)
            .map(([k, v]) => `${k}: ${String(v)}`)
            .join(', ');
    }
    return String(val);
}

export function parseActivityDetailsToItems(rawDetails) {
    let obj = rawDetails;
    if (typeof rawDetails === 'string') {
        const trimmed = rawDetails.trim();
        if (!trimmed || trimmed === '{}') return [];
        try {
            obj = JSON.parse(trimmed);
        } catch {
            return [{ label: 'Keterangan', value: trimmed }];
        }
    }

    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
        return [];
    }

    const items = [];
    for (const [key, rawVal] of Object.entries(obj)) {
        const formatted = formatDetailValue(key, rawVal);
        if (formatted === null) continue;
        const label =
            DETAIL_FIELD_LABELS[key] ||
            key
                .replace(/_/g, ' ')
                .replace(/\b\w/g, (c) => c.toUpperCase());
        items.push({ key, label, value: formatted });
    }
    return items;
}
