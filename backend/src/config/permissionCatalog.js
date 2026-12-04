const db = require('./db');

const SYSTEM_ROLES = ['super_admin', 'user'];

const OFFICIAL_POSISI = [
  'project_manager',
  'admin_proyek',
  'qs',
  'logistik',
  'staff_proyek',
];

const POSISI_LABELS = {
  project_manager: 'Project Manager',
  admin_proyek: 'Admin Proyek',
  qs: 'QS (Quantity Surveyor)',
  logistik: 'Logistik',
  staff_proyek: 'Staff Proyek',
};

const PERMISSION_CATALOG = [
  { key: 'project.manage', label: 'Kelola Proyek (Tambah/Edit/Hapus)', group: 'Proyek' },
  { key: 'building.manage', label: 'Kelola Bangunan / Zona Site', group: 'Proyek' },
  { key: 'member.invite', label: 'Undang & Kelola Anggota Tim', group: 'Tim' },
  { key: 'progress.view', label: 'Lihat Laporan Progress Harian', group: 'Progress' },
  { key: 'progress.create', label: 'Input & Edit Progress Harian', group: 'Progress' },
  { key: 'progress.export', label: 'Unduh / Export Laporan Progress', group: 'Progress' },
  { key: 'mos.view', label: 'Lihat Data & Rekap MOS', group: 'Material (MOS)' },
  { key: 'mos.manage', label: 'Input & Edit Material On Site (MOS)', group: 'Material (MOS)' },
  { key: 'mos.export', label: 'Export Laporan MOS (Excel/PDF)', group: 'Material (MOS)' },
  { key: 'analytics.view', label: 'Akses Dashboard Analytics', group: 'Analytics' },
];

const SYSTEM_PROTECTED_ROLES = ['SuperAdmin', 'super_admin', 'Project Manager', 'project_manager'];

const DEFAULT_PROJECT_ROLES = [
  {
    role_name: 'SuperAdmin',
    posisi_code: 'super_admin',
    description: 'Administrator utama pengelola sistem, role, posisi, dan hak akses global.',
    is_system: true,
  },
  {
    role_name: 'Project Manager',
    posisi_code: 'project_manager',
    description: 'Pengelola utama proyek konstruksi, zona bangunan, tim, dan laporan.',
    is_system: true,
  },
  {
    role_name: 'Admin Proyek',
    posisi_code: 'admin_proyek',
    description: 'Pengelola administrasi proyek dan stok Material On Site (MOS).',
    is_system: false,
  },
  {
    role_name: 'Logistik',
    posisi_code: 'logistik',
    description: 'Pengelola penerimaan material, supplier, dan riwayat MOS.',
    is_system: false,
  },
  {
    role_name: 'QS (Quantity Surveyor)',
    posisi_code: 'qs',
    description: 'Pengelola input dan revisi progress fisik harian proyek.',
    is_system: false,
  },
  {
    role_name: 'Staff Proyek',
    posisi_code: 'staff_proyek',
    description: 'Anggota proyek dengan akses lihat dokumentasi, aktivitas, dan data proyek.',
    is_system: false,
  },
];

function normalizeSystemRole(rawRole = '') {
  const clean = String(rawRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (clean === 'superadmin' || clean === 'super_admin') {
    return 'super_admin';
  }
  if (clean === 'user') {
    return 'user';
  }
  return clean || '';
}

function normalizePosisi(rawPosisi = '') {
  if (rawPosisi === null || rawPosisi === undefined) return null;
  const clean = String(rawPosisi).trim().toLowerCase().replace(/\s+/g, ' ');
  if (!clean) return null;

  if (['pm', 'project manager', 'proyek manager', 'project_manager'].includes(clean)) {
    return 'project_manager';
  }
  if (['admin proyek', 'admin_proyek', 'admin'].includes(clean)) {
    return 'admin_proyek';
  }
  if (['qs', 'qs (quantity surveyor)', 'quantity surveyor'].includes(clean)) {
    return 'qs';
  }
  if (clean === 'logistik') {
    return 'logistik';
  }
  if (['staff proyek', 'staff_proyek', 'staff'].includes(clean)) {
    return 'staff_proyek';
  }
  if (['superadmin', 'super_admin', 'super admin'].includes(clean)) {
    return 'super_admin';
  }

  return clean.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || null;
}

function getPosisiDisplayLabel(posisiCode = '') {
  const norm = normalizePosisi(posisiCode);
  if (!norm) return 'Belum Ditentukan';
  return POSISI_LABELS[norm] || String(posisiCode);
}

function isSystemProtectedRole(roleName = '') {
  const norm = String(roleName || '').trim().toLowerCase();
  return SYSTEM_PROTECTED_ROLES.some((r) => r.toLowerCase() === norm);
}

function buildFallbackPermissionsForRole(roleOrPosisi = '') {
  const norm = normalizePosisi(roleOrPosisi) || String(roleOrPosisi || '').trim().toLowerCase();
  if (norm === 'super_admin' || norm === 'superadmin') {
    return Object.fromEntries(PERMISSION_CATALOG.map((p) => [p.key, true]));
  }
  const isPm = norm === 'project_manager';
  const isAdmin = norm === 'admin_proyek';
  const isQs = norm === 'qs';
  const isLog = norm === 'logistik';

  return {
    'project.manage': isPm,
    'building.manage': isPm,
    'member.invite': isPm,
    'progress.view': !isLog || isPm,
    'progress.create': isPm || isQs,
    'progress.export': isPm || isAdmin || isQs,
    'mos.view': !isQs || isPm,
    'mos.manage': isPm || isAdmin || isLog,
    'mos.export': isPm || isAdmin || isLog,
    'analytics.view': true,
  };
}

async function getPermissionsForRole(roleOrPosisi = '') {
  const cleanRole = String(roleOrPosisi || '').trim();
  const normPosisi = normalizePosisi(cleanRole);
  if (!cleanRole) {
    return {};
  }
  if (normPosisi === 'super_admin') {
    return buildFallbackPermissionsForRole('super_admin');
  }

  try {
    const candidates = Array.from(
      new Set([
        cleanRole,
        normPosisi,
        POSISI_LABELS[normPosisi],
      ].filter(Boolean))
    );

    const placeholders = candidates.map(() => 'LOWER(?)').join(', ');
    const [permRows] = await db.query(
      `SELECT rp.permission_key, rp.is_allowed
       FROM role_permissions rp
       LEFT JOIN project_roles pr ON LOWER(pr.role_name) = LOWER(rp.role_name)
       WHERE LOWER(rp.role_name) IN (${placeholders})
          OR LOWER(COALESCE(pr.posisi_code, '')) IN (${placeholders})`,
      [...candidates, ...candidates]
    );

    if (permRows.length > 0) {
      const result = Object.fromEntries(PERMISSION_CATALOG.map((p) => [p.key, false]));
      for (const row of permRows) {
        result[row.permission_key] = Number(row.is_allowed) === 1;
      }
      return result;
    }
  } catch (_) {
    // Fallback jika tabel role_permissions belum tersedia
  }

  return buildFallbackPermissionsForRole(normPosisi || cleanRole);
}

async function getActiveProjectRolesFromDb({ includeSuperAdmin = false } = {}) {
  try {
    const [rows] = await db.query(
      `SELECT id, role_name,
              COALESCE(NULLIF(posisi_code, ''), LOWER(REPLACE(TRIM(role_name), ' ', '_'))) AS posisi_code,
              description, is_active,
              COALESCE(is_system, 0) AS is_system
       FROM project_roles
       WHERE is_active = 1
       ORDER BY id ASC`
    );

    if (rows.length > 0) {
      return rows
        .map((r) => ({
          ...r,
          posisi_code: normalizePosisi(r.posisi_code || r.role_name),
        }))
        .filter((r) => includeSuperAdmin || r.posisi_code !== 'super_admin');
    }
  } catch (_) {
    // Fallback
  }

  return DEFAULT_PROJECT_ROLES.filter(
    (r) => includeSuperAdmin || r.posisi_code !== 'super_admin'
  );
}

async function isValidOfficialPosisi(posisiVal) {
  const norm = normalizePosisi(posisiVal);
  if (!norm || norm === 'super_admin') return { valid: false, posisi: null };
  if (OFFICIAL_POSISI.includes(norm)) {
    return { valid: true, posisi: norm };
  }

  const activeRoles = await getActiveProjectRolesFromDb({ includeSuperAdmin: false });
  const matched = activeRoles.find(
    (r) => normalizePosisi(r.posisi_code || r.role_name) === norm
  );
  if (matched) {
    return { valid: true, posisi: norm, roleName: matched.role_name };
  }
  return { valid: false, posisi: null };
}

module.exports = {
  SYSTEM_ROLES,
  OFFICIAL_POSISI,
  POSISI_LABELS,
  PERMISSION_CATALOG,
  SYSTEM_PROTECTED_ROLES,
  DEFAULT_PROJECT_ROLES,
  normalizeSystemRole,
  normalizePosisi,
  getPosisiDisplayLabel,
  isSystemProtectedRole,
  buildFallbackPermissionsForRole,
  getPermissionsForRole,
  getActiveProjectRolesFromDb,
  isValidOfficialPosisi,
};
