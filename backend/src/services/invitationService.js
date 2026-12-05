const crypto = require('crypto');
const nodemailer = require('nodemailer');
const db = require('../config/db');
const { normalizeRole, isSuperAdminRole } = require('../middleware/authMiddleware');
const {
    getActiveProjectRolesFromDb,
    isSystemProtectedRole,
    normalizePosisi,
} = require('../config/permissionCatalog');

const ALLOWED_PROJECT_ROLES = [
    'Project Manager',
    'Admin Proyek',
    'Staff Proyek',
    'Logistik',
    'QS (Quantity Surveyor)',
];

async function getActiveProjectRoles() {
    const rows = await getActiveProjectRolesFromDb({ includeSuperAdmin: false });
    if (Array.isArray(rows) && rows.length > 0) {
        return rows.map((r) => String(r.role_name || '').trim()).filter(Boolean);
    }
    return ALLOWED_PROJECT_ROLES;
}

function resolveCanonicalRole(roleVal = '', allowedList = ALLOWED_PROJECT_ROLES) {
    const clean = String(roleVal || '').trim();
    if (!clean) return '';
    const norm = normalizeRole(clean);
    const matched = allowedList.find((r) => normalizeRole(r) === norm);
    return matched || clean;
}

async function resolveCanonicalRoleFromDb(roleVal = '') {
    const allowedList = await getActiveProjectRoles();
    return {
        canonicalRole: resolveCanonicalRole(roleVal, allowedList),
        allowedList,
    };
}

function isPmRole(roleVal = '') {
    return normalizePosisi(roleVal) === 'project_manager';
}

function createMailTransporter() {
    const host = process.env.SMTP_HOST?.trim();
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.replace(/\s+/g, '');

    if (!host || !user || !pass) {
        return null;
    }

    const port = Number(process.env.SMTP_PORT) || 587;
    return nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
    });
}

async function logActivity(connOrDb, payload) {
    try {
        await connOrDb.query(
            `INSERT INTO activity_logs
        (actor_user_id, actor_role, action, entity_type, entity_id, project_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                payload.actorUserId || null,
                payload.actorRole || null,
                payload.action,
                payload.entityType || null,
                payload.entityId ? String(payload.entityId) : null,
                payload.projectId || null,
                payload.details ? JSON.stringify(payload.details) : null,
                payload.ipAddress || null,
            ]
        );
    } catch (err) {
        console.warn('[ACTIVITY LOG WARN]:', err.message);
    }
}

async function expireStaleInvitations(connOrDb = db) {
    try {
        await connOrDb.query(
            `UPDATE project_invitations
             SET status = 'Expired'
             WHERE status = 'Pending'
               AND expires_at IS NOT NULL
               AND expires_at <= NOW()`
        );
    } catch (_) {
        // Abaikan jika kolom belum siap
    }
}

async function assertPmOwnsProject(user, projectId) {
    const [projRows] = await db.query(
        'SELECT id, nama_proyek, lokasi FROM proyek WHERE id = ? LIMIT 1',
        [Number(projectId)]
    );
    if (!projRows.length) {
        const err = new Error('Proyek tidak ditemukan.');
        err.status = 404;
        throw err;
    }

    if (isSuperAdminRole(user?.role)) {
        return { project: projRows[0], inviterProjectRole: 'SuperAdmin' };
    }

    const [pmRows] = await db.query(
        `SELECT id, role_code FROM project_members
         WHERE project_id = ? AND user_id = ? AND status = 'active' LIMIT 1`,
        [Number(projectId), user.id]
    );
    const [legacyRows] = await db.query(
        `SELECT id, role_proyek AS role_code FROM proyek_anggota
         WHERE proyek_id = ? AND (user_id = ? OR LOWER(email) = LOWER(?))
           AND status IN ('active', 'accepted') LIMIT 1`,
        [Number(projectId), user.id, user.email || '']
    );

    const membership = pmRows?.[0] || legacyRows?.[0] || null;
    if (!membership) {
        const err = new Error('Anda tidak terdaftar sebagai anggota aktif pada proyek ini.');
        err.status = 403;
        throw err;
    }

    const roleInProject = membership.role_code || user?.posisi || '';
    if (!isPmRole(roleInProject)) {
        const err = new Error('Hanya Project Manager proyek terkait yang berwenang mengelola undangan.');
        err.status = 403;
        throw err;
    }

    return { project: projRows[0], inviterProjectRole: roleInProject };
}

function assertRoleWithinInviterAuthority(inviterUser, inviterProjectRole, targetRoleCode) {
    const targetNorm = normalizePosisi(targetRoleCode) || normalizeRole(targetRoleCode);
    if (targetNorm === 'super_admin' || targetNorm === 'superadmin') {
        const err = new Error('Tidak diperbolehkan mengundang pengguna dengan role super_admin.');
        err.status = 403;
        throw err;
    }

    if (isSuperAdminRole(inviterUser?.role)) {
        return;
    }

    // Pengundang non-PM tidak boleh memberi role Project Manager
    if (!isPmRole(inviterProjectRole) && isPmRole(targetRoleCode)) {
        const err = new Error('Anda tidak memiliki kewenangan memberikan role Project Manager.');
        err.status = 403;
        throw err;
    }
}

async function createInvitationNotification(connOrDb, {
    userId,
    invitationId,
    project,
    inviterName,
    roleCode,
    expiresAt,
}) {
    if (!userId) return;
    try {
        await connOrDb.query(
            `INSERT INTO notifications
              (user_id, type, title, message, entity_type, entity_id, project_id, payload, is_read)
             VALUES (?, 'project_invitation', ?, ?, 'project_invitations', ?, ?, ?, 0)`,
            [
                userId,
                `Undangan Proyek: ${project.nama_proyek}`,
                `${inviterName || 'Project Manager'} mengundang Anda bergabung ke proyek ${project.nama_proyek} sebagai ${roleCode}.`,
                String(invitationId),
                project.id,
                JSON.stringify({
                    invitation_id: invitationId,
                    project_id: project.id,
                    nama_proyek: project.nama_proyek,
                    lokasi: project.lokasi || '-',
                    inviter_nama: inviterName || 'Project Manager',
                    role_code: roleCode,
                    expires_at: expiresAt,
                }),
            ]
        );
    } catch (err) {
        console.warn('[NOTIFICATION INSERT WARN]:', err.message);
    }
}

async function sendDirectInvitationEmail({ invitedEmail, project, inviterName, finalRole, token }) {
    const transporter = createMailTransporter();
    if (!transporter) {
        return {
            emailSent: false,
            emailError: 'Konfigurasi SMTP belum lengkap di environment.',
        };
    }

    const appUrl = String(process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
    const registerUrl = `${appUrl}/register?token=${encodeURIComponent(token)}&email=${encodeURIComponent(invitedEmail)}`;
    const loginUrl = `${appUrl}/login?invite_token=${encodeURIComponent(token)}`;

    const info = await transporter.sendMail({
        from: `"SIMPRO" <${process.env.SMTP_USER.trim()}>`,
        to: invitedEmail,
        subject: `Undangan Bergabung Proyek SIMPRO: ${project.nama_proyek}`,
        html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.7; color: #1e293b; max-width: 600px; margin: 0 auto; padding: 24px;">
        <h2 style="color: #0f172a; margin-bottom: 16px;">Undangan Bergabung ke Proyek SIMPRO</h2>
        <p>Halo,</p>
        <p>
          <strong>${inviterName || 'Project Manager'}</strong> mengundang Anda untuk bergabung ke tim proyek pada
          <strong>SIMPRO (Sistem Informasi Monitoring Proyek)</strong>:
        </p>
        <div style="background-color: #f8fafc; padding: 16px 20px; border-radius: 8px; border: 1px solid #e2e8f0; margin: 20px 0;">
          <p style="margin: 6px 0;"><strong>Nama Proyek:</strong> ${project.nama_proyek}</p>
          <p style="margin: 6px 0;"><strong>Lokasi:</strong> ${project.lokasi || '-'}</p>
          <p style="margin: 6px 0;"><strong>Project Manager Pengundang:</strong> ${inviterName || '-'}</p>
          <p style="margin: 6px 0;"><strong>Role Ditawarkan:</strong> ${finalRole}</p>
          <p style="margin: 6px 0;"><strong>Status Undangan:</strong> Pending (daftar/login menggunakan email ${invitedEmail})</p>
        </div>
        <p>Silakan buka aplikasi SIMPRO untuk menerima atau menolak undangan ini:</p>
        <p style="margin: 22px 0;">
          <a href="${loginUrl}"
             style="display: inline-block; padding: 11px 20px; background-color: #2563eb; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: bold; margin-right: 10px;">
            Buka Aplikasi SIMPRO (Login)
          </a>
          <a href="${registerUrl}"
             style="display: inline-block; padding: 11px 20px; background-color: #0f172a; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: bold;">
            Daftar Akun Baru
          </a>
        </p>
        <p style="font-size: 13px; color: #475569;">
          Undangan berlaku selama 7 hari dan hanya berlaku untuk alamat email <strong>${invitedEmail}</strong>.
        </p>
        <p style="margin-top: 24px;">Hormat kami,<br><strong>Tim SIMPRO</strong></p>
      </div>
    `,
    });

    return { emailSent: true, messageId: info.messageId };
}

async function checkInviteEmailStatus(projectId, rawEmail) {
    const email = String(rawEmail || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
        const err = new Error('Format email tidak valid.');
        err.status = 400;
        throw err;
    }

    await expireStaleInvitations(db);

    const [userRows] = await db.query(
        `SELECT id, nama, email, role, posisi, is_active
         FROM users
         WHERE LOWER(email) = LOWER(?) AND deleted_at IS NULL
         LIMIT 1`,
        [email]
    );
    const existingUser = userRows?.[0] || null;

    let alreadyMember = false;
    if (existingUser) {
        const [memberRows] = await db.query(
            `SELECT id, role_code FROM project_members
             WHERE project_id = ? AND user_id = ? AND status = 'active' LIMIT 1`,
            [Number(projectId), existingUser.id]
        );
        const [legacyMemberRows] = await db.query(
            `SELECT id FROM proyek_anggota
             WHERE proyek_id = ? AND (user_id = ? OR LOWER(email) = LOWER(?))
               AND status IN ('active', 'accepted') LIMIT 1`,
            [Number(projectId), existingUser.id, email]
        );
        alreadyMember = memberRows.length > 0 || legacyMemberRows.length > 0;
    }

    const [pendingRows] = await db.query(
        `SELECT id, status, requested_role_code, expires_at
         FROM project_invitations
         WHERE project_id = ? AND LOWER(invited_email) = LOWER(?) AND status = 'Pending'
         LIMIT 1`,
        [Number(projectId), email]
    );

    return {
        email,
        user_exists: Boolean(existingUser),
        existing_user: existingUser
            ? {
                  id: existingUser.id,
                  nama: existingUser.nama,
                  email: existingUser.email,
                  role: existingUser.role,
                  is_active: Number(existingUser.is_active) !== 0,
              }
            : null,
        already_member: alreadyMember,
        pending_invitation: pendingRows?.[0] || null,
    };
}

async function createInvitationRequest({ user, projectId, invitedEmail, requestedRole, ipAddress }) {
    const email = String(invitedEmail || '').trim().toLowerCase();
    const { canonicalRole: roleCode, allowedList } = await resolveCanonicalRoleFromDb(requestedRole);
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!projectId || !email || !emailRegex.test(email)) {
        const err = new Error('Proyek dan email calon anggota yang valid wajib diisi.');
        err.status = 400;
        throw err;
    }

    if (email === String(user?.email || '').trim().toLowerCase()) {
        const err = new Error('Anda tidak dapat mengundang email Anda sendiri.');
        err.status = 400;
        throw err;
    }

    const allowedSet = new Set(allowedList.map((r) => normalizeRole(r)));
    if (!roleCode || !allowedSet.has(normalizeRole(roleCode))) {
        const err = new Error('Role yang diminta tidak valid atau sudah dinonaktifkan.');
        err.status = 400;
        throw err;
    }

    await expireStaleInvitations(db);

    const { project, inviterProjectRole } = await assertPmOwnsProject(user, projectId);
    assertRoleWithinInviterAuthority(user, inviterProjectRole, roleCode);

    const emailCheck = await checkInviteEmailStatus(projectId, email);
    if (emailCheck.existing_user && !emailCheck.existing_user.is_active) {
        const err = new Error(`Akun pengguna ${email} sedang nonaktif dan tidak dapat diundang.`);
        err.status = 400;
        throw err;
    }
    if (
        emailCheck.existing_user &&
        ['superadmin', 'super_admin'].includes(normalizeRole(emailCheck.existing_user.role).replace(/\s+/g, '_'))
    ) {
        const err = new Error('Akun Super Admin tidak dapat diundang sebagai anggota proyek.');
        err.status = 400;
        throw err;
    }
    if (emailCheck.already_member) {
        const err = new Error(`Pengguna ${email} sudah menjadi anggota aktif pada proyek ini.`);
        err.status = 409;
        throw err;
    }
    if (emailCheck.pending_invitation) {
        const err = new Error(`Sudah terdapat undangan berstatus "Pending" untuk ${email} pada proyek ini.`);
        err.status = 409;
        throw err;
    }

    const inviteToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const invitedUserId = emailCheck.existing_user?.id || null;

    const [result] = await db.query(
        `INSERT INTO project_invitations
          (project_id, invited_email, invited_user_id, requested_role_code, approved_role_code,
           invited_by, invite_token, expires_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`,
        [
            Number(projectId),
            email,
            invitedUserId,
            roleCode,
            roleCode,
            user.id,
            inviteToken,
            expiresAt,
        ]
    );

    const invitationId = result.insertId;

    if (invitedUserId) {
        await createInvitationNotification(db, {
            userId: invitedUserId,
            invitationId,
            project,
            inviterName: user.nama,
            roleCode,
            expiresAt,
        });
    }

    let emailResult = { emailSent: false, emailError: null };
    try {
        emailResult = await sendDirectInvitationEmail({
            invitedEmail: email,
            project,
            inviterName: user.nama,
            finalRole: roleCode,
            token: inviteToken,
        });
    } catch (mailErr) {
        emailResult = { emailSent: false, emailError: mailErr.message };
        console.error('[INVITATION EMAIL ERROR]:', mailErr);
    }

    await logActivity(db, {
        actorUserId: user.id,
        actorRole: inviterProjectRole || user.role || user.posisi,
        action: 'INVITATION_SENT',
        entityType: 'project_invitations',
        entityId: invitationId,
        projectId: Number(projectId),
        details: {
            invited_email: email,
            role_code: roleCode,
            user_exists: emailCheck.user_exists,
            email_sent: emailResult.emailSent,
        },
        ipAddress,
    });

    return {
        id: invitationId,
        project_id: Number(projectId),
        nama_proyek: project.nama_proyek,
        invited_email: email,
        user_exists: emailCheck.user_exists,
        requested_role_code: roleCode,
        approved_role_code: roleCode,
        invited_by: user.id,
        status: 'Pending',
        expires_at: expiresAt,
        emailSent: emailResult.emailSent,
        ...(emailResult.emailError ? { emailError: emailResult.emailError } : {}),
        message: emailCheck.user_exists
            ? `Undangan berstatus Pending dikirim via notifikasi aplikasi${emailResult.emailSent ? ' dan email' : ''}.`
            : `Undangan berstatus Pending disimpan${emailResult.emailSent ? ' dan dikirim ke email penerima' : ''}. Pengguna akan otomatis menerima undangan setelah mendaftar dengan email ini.`,
    };
}

async function listInvitationsForPm(user, projectId = null) {
    await expireStaleInvitations(db);

    const conditions = [];
    const params = [];

    if (projectId) {
        if (!isSuperAdminRole(user?.role)) {
            await assertPmOwnsProject(user, projectId);
        }
        conditions.push('pi.project_id = ?');
        params.push(Number(projectId));
    } else if (!isSuperAdminRole(user?.role)) {
        conditions.push('pi.invited_by = ?');
        params.push(user.id);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await db.query(
        `SELECT pi.*, p.nama_proyek, p.lokasi,
                inv.nama AS invited_by_nama, inv.email AS invited_by_email,
                rec.id AS registered_user_id, rec.nama AS invited_user_nama
         FROM project_invitations pi
         INNER JOIN proyek p ON p.id = pi.project_id
         LEFT JOIN users inv ON inv.id = pi.invited_by
         LEFT JOIN users rec ON LOWER(rec.email) = LOWER(pi.invited_email)
         ${whereSql}
         ORDER BY
           CASE WHEN pi.status = 'Pending' THEN 0 ELSE 1 END,
           pi.created_at DESC,
           pi.id DESC`,
        params
    );

    return rows.map((r) => ({
        ...r,
        user_registered: Boolean(r.registered_user_id),
    }));
}

async function listAllInvitationsForSuperAdmin(statusFilter = '') {
    await expireStaleInvitations(db);

    const params = [];
    let whereSql = '';
    if (statusFilter) {
        whereSql = 'WHERE pi.status = ?';
        params.push(String(statusFilter).trim());
    }

    const [rows] = await db.query(
        `SELECT pi.*, p.nama_proyek, p.lokasi,
                inv.nama AS invited_by_nama, inv.email AS invited_by_email,
                rec.nama AS invited_user_nama
         FROM project_invitations pi
         INNER JOIN proyek p ON p.id = pi.project_id
         LEFT JOIN users inv ON inv.id = pi.invited_by
         LEFT JOIN users rec ON LOWER(rec.email) = LOWER(pi.invited_email)
         ${whereSql}
         ORDER BY
           CASE WHEN pi.status = 'Pending' THEN 0 ELSE 1 END,
           pi.created_at DESC,
           pi.id DESC`,
        params
    );
    return rows;
}

async function listPendingInvitationsForUser(user) {
    if (!user?.id && !user?.email) return [];
    await expireStaleInvitations(db);

    const [rows] = await db.query(
        `SELECT pi.id,
                pi.project_id,
                pi.invited_email,
                COALESCE(pi.approved_role_code, pi.requested_role_code) AS role_code,
                pi.status,
                pi.expires_at,
                pi.created_at,
                p.nama_proyek,
                p.lokasi,
                p.status AS status_proyek,
                inv.nama AS inviter_nama,
                inv.email AS inviter_email
         FROM project_invitations pi
         INNER JOIN proyek p ON p.id = pi.project_id
         LEFT JOIN users inv ON inv.id = pi.invited_by
         WHERE (pi.invited_user_id = ? OR LOWER(pi.invited_email) = LOWER(?))
           AND pi.status = 'Pending'
         ORDER BY pi.created_at DESC, pi.id DESC`,
        [user.id || 0, user.email || '']
    );

    return rows;
}

async function linkPendingInvitationsToNewUser(connOrDb, userRow) {
    if (!userRow?.id || !userRow?.email) return [];
    await expireStaleInvitations(connOrDb);

    const [pendingRows] = await connOrDb.query(
        `SELECT pi.id, pi.project_id,
                COALESCE(pi.approved_role_code, pi.requested_role_code) AS role_code,
                pi.expires_at, p.nama_proyek, p.lokasi, inv.nama AS inviter_nama
         FROM project_invitations pi
         INNER JOIN proyek p ON p.id = pi.project_id
         LEFT JOIN users inv ON inv.id = pi.invited_by
         WHERE LOWER(pi.invited_email) = LOWER(?)
           AND pi.status = 'Pending'`,
        [userRow.email]
    );

    if (pendingRows.length === 0) return [];

    await connOrDb.query(
        `UPDATE project_invitations
         SET invited_user_id = ?
         WHERE LOWER(invited_email) = LOWER(?)
           AND status = 'Pending'
           AND (invited_user_id IS NULL OR invited_user_id <> ?)`,
        [userRow.id, userRow.email, userRow.id]
    );

    for (const inv of pendingRows) {
        await createInvitationNotification(connOrDb, {
            userId: userRow.id,
            invitationId: inv.id,
            project: {
                id: inv.project_id,
                nama_proyek: inv.nama_proyek,
                lokasi: inv.lokasi,
            },
            inviterName: inv.inviter_nama,
            roleCode: inv.role_code,
            expiresAt: inv.expires_at,
        });
    }

    return pendingRows;
}

async function acceptInvitationByUser({ user, invitationId, ipAddress }) {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const [rows] = await conn.query(
            `SELECT pi.*, p.nama_proyek
             FROM project_invitations pi
             INNER JOIN proyek p ON p.id = pi.project_id
             WHERE pi.id = ?
             FOR UPDATE`,
            [Number(invitationId)]
        );

        const inv = rows?.[0];
        if (!inv) {
            const err = new Error('Undangan tidak ditemukan.');
            err.status = 404;
            throw err;
        }

        if (String(inv.invited_email || '').toLowerCase() !== String(user.email || '').toLowerCase()) {
            const err = new Error('Undangan ini ditujukan untuk email lain dan tidak sesuai dengan akun Anda.');
            err.status = 403;
            throw err;
        }

        if (inv.status !== 'Pending') {
            const err = new Error(`Undangan tidak dapat diterima lagi (status saat ini: ${inv.status}).`);
            err.status = 409;
            throw err;
        }

        if (inv.expires_at && new Date(inv.expires_at).getTime() <= Date.now()) {
            await conn.query(
                `UPDATE project_invitations SET status = 'Expired', invite_token = NULL WHERE id = ?`,
                [inv.id]
            );
            await conn.commit();
            const err = new Error('Undangan ini sudah kedaluwarsa (Expired). Minta Project Manager untuk mengirim ulang undangan.');
            err.status = 410;
            throw err;
        }

        const { canonicalRole: finalRole } = await resolveCanonicalRoleFromDb(
            inv.approved_role_code || inv.requested_role_code
        );

        await conn.query(
            `INSERT INTO project_members (project_id, user_id, role_code, status)
             VALUES (?, ?, ?, 'active')
             ON DUPLICATE KEY UPDATE
               role_code = VALUES(role_code),
               status = 'active'`,
            [inv.project_id, user.id, finalRole]
        );

        try {
            await conn.query(
                `INSERT INTO proyek_anggota (proyek_id, user_id, email, role_proyek, status, invited_by)
                 VALUES (?, ?, ?, ?, 'active', ?)
                 ON DUPLICATE KEY UPDATE
                   user_id = VALUES(user_id),
                   role_proyek = VALUES(role_proyek),
                   status = 'active'`,
                [inv.project_id, user.id, inv.invited_email, finalRole, inv.invited_by]
            );
        } catch (_) {
            // Abaikan bila tabel proyek_anggota tidak dipakai
        }

        const posisiCode = normalizePosisi(finalRole) || 'staff_proyek';
        await conn.query(
            `UPDATE users
             SET posisi = COALESCE(NULLIF(posisi, ''), ?)
             WHERE id = ? AND role = 'user'`,
            [posisiCode, user.id]
        );

        await conn.query(
            `UPDATE project_invitations
             SET status = 'Accepted',
                 invited_user_id = ?,
                 accepted_at = NOW(),
                 responded_at = NOW(),
                 invite_token = NULL
             WHERE id = ?`,
            [user.id, inv.id]
        );

        await conn.query(
            `UPDATE notifications
             SET is_read = 1, read_at = NOW()
             WHERE user_id = ? AND entity_type = 'project_invitations' AND entity_id = ?`,
            [user.id, String(inv.id)]
        ).catch(() => {});

        await conn.commit();

        await logActivity(db, {
            actorUserId: user.id,
            actorRole: finalRole,
            action: 'INVITATION_ACCEPTED',
            entityType: 'project_invitations',
            entityId: inv.id,
            projectId: inv.project_id,
            details: {
                invited_email: inv.invited_email,
                role_code: finalRole,
                nama_proyek: inv.nama_proyek,
            },
            ipAddress,
        });

        return {
            id: inv.id,
            project_id: inv.project_id,
            nama_proyek: inv.nama_proyek,
            role_code: finalRole,
            status: 'Accepted',
            message: `Anda berhasil bergabung ke proyek "${inv.nama_proyek}" sebagai ${finalRole}.`,
        };
    } catch (err) {
        await conn.rollback().catch(() => {});
        throw err;
    } finally {
        conn.release();
    }
}

async function rejectInvitationByUser({ user, invitationId, reason = '', ipAddress }) {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const [rows] = await conn.query(
            `SELECT pi.*, p.nama_proyek
             FROM project_invitations pi
             INNER JOIN proyek p ON p.id = pi.project_id
             WHERE pi.id = ?
             FOR UPDATE`,
            [Number(invitationId)]
        );

        const inv = rows?.[0];
        if (!inv) {
            const err = new Error('Undangan tidak ditemukan.');
            err.status = 404;
            throw err;
        }

        if (String(inv.invited_email || '').toLowerCase() !== String(user.email || '').toLowerCase()) {
            const err = new Error('Undangan ini tidak sesuai dengan email akun Anda.');
            err.status = 403;
            throw err;
        }

        if (inv.status !== 'Pending') {
            const err = new Error(`Undangan tidak dapat ditolak lagi (status saat ini: ${inv.status}).`);
            err.status = 409;
            throw err;
        }

        const cleanReason = String(reason || '').trim() || null;

        await conn.query(
            `UPDATE project_invitations
             SET status = 'Rejected',
                 invited_user_id = ?,
                 responded_at = NOW(),
                 rejection_reason = ?,
                 invite_token = NULL
             WHERE id = ?`,
            [user.id, cleanReason, inv.id]
        );

        await conn.query(
            `UPDATE notifications
             SET is_read = 1, read_at = NOW()
             WHERE user_id = ? AND entity_type = 'project_invitations' AND entity_id = ?`,
            [user.id, String(inv.id)]
        ).catch(() => {});

        await conn.commit();

        await logActivity(db, {
            actorUserId: user.id,
            actorRole: user.role || user.posisi || 'user',
            action: 'INVITATION_REJECTED',
            entityType: 'project_invitations',
            entityId: inv.id,
            projectId: inv.project_id,
            details: {
                invited_email: inv.invited_email,
                rejection_reason: cleanReason,
            },
            ipAddress,
        });

        return {
            id: inv.id,
            project_id: inv.project_id,
            status: 'Rejected',
            message: `Undangan bergabung ke proyek "${inv.nama_proyek}" telah ditolak.`,
        };
    } catch (err) {
        await conn.rollback().catch(() => {});
        throw err;
    } finally {
        conn.release();
    }
}

async function cancelInvitationByPm({ user, projectId, invitationId, ipAddress }) {
    await assertPmOwnsProject(user, projectId);

    const [rows] = await db.query(
        'SELECT * FROM project_invitations WHERE id = ? AND project_id = ? LIMIT 1',
        [Number(invitationId), Number(projectId)]
    );
    const inv = rows?.[0];
    if (!inv) {
        const err = new Error('Undangan tidak ditemukan pada proyek ini.');
        err.status = 404;
        throw err;
    }

    if (inv.status !== 'Pending') {
        const err = new Error(`Hanya undangan berstatus Pending yang dapat dibatalkan (status saat ini: ${inv.status}).`);
        err.status = 409;
        throw err;
    }

    await db.query(
        `UPDATE project_invitations
         SET status = 'Cancelled',
             cancelled_at = NOW(),
             invite_token = NULL
         WHERE id = ?`,
        [inv.id]
    );

    if (inv.invited_user_id) {
        await db.query(
            `UPDATE notifications
             SET is_read = 1, read_at = NOW()
             WHERE user_id = ? AND entity_type = 'project_invitations' AND entity_id = ?`,
            [inv.invited_user_id, String(inv.id)]
        ).catch(() => {});
    }

    await logActivity(db, {
        actorUserId: user.id,
        actorRole: user.role || user.posisi,
        action: 'INVITATION_CANCELLED',
        entityType: 'project_invitations',
        entityId: inv.id,
        projectId: Number(projectId),
        details: { invited_email: inv.invited_email },
        ipAddress,
    });

    return {
        id: inv.id,
        status: 'Cancelled',
        message: `Undangan untuk ${inv.invited_email} berhasil dibatalkan.`,
    };
}

async function resendInvitationByPm({ user, projectId, invitationId, ipAddress }) {
    const { project } = await assertPmOwnsProject(user, projectId);

    const [rows] = await db.query(
        'SELECT * FROM project_invitations WHERE id = ? AND project_id = ? LIMIT 1',
        [Number(invitationId), Number(projectId)]
    );
    const inv = rows?.[0];
    if (!inv) {
        const err = new Error('Undangan tidak ditemukan pada proyek ini.');
        err.status = 404;
        throw err;
    }

    if (!['Pending', 'Expired'].includes(inv.status)) {
        const err = new Error(`Undangan berstatus "${inv.status}" tidak dapat dikirim ulang.`);
        err.status = 409;
        throw err;
    }

    const newToken = crypto.randomBytes(32).toString('hex');
    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const roleCode = inv.approved_role_code || inv.requested_role_code;

    const [userRows] = await db.query(
        'SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1',
        [inv.invited_email]
    );
    const invitedUserId = userRows?.[0]?.id || inv.invited_user_id || null;

    await db.query(
        `UPDATE project_invitations
         SET status = 'Pending',
             invited_user_id = ?,
             invite_token = ?,
             expires_at = ?,
             resent_at = NOW(),
             resent_count = COALESCE(resent_count, 0) + 1
         WHERE id = ?`,
        [invitedUserId, newToken, newExpiresAt, inv.id]
    );

    if (invitedUserId) {
        await createInvitationNotification(db, {
            userId: invitedUserId,
            invitationId: inv.id,
            project,
            inviterName: user.nama,
            roleCode,
            expiresAt: newExpiresAt,
        });
    }

    let emailResult = { emailSent: false, emailError: null };
    try {
        emailResult = await sendDirectInvitationEmail({
            invitedEmail: inv.invited_email,
            project,
            inviterName: user.nama,
            finalRole: roleCode,
            token: newToken,
        });
    } catch (mailErr) {
        emailResult = { emailSent: false, emailError: mailErr.message };
    }

    await logActivity(db, {
        actorUserId: user.id,
        actorRole: user.role || user.posisi,
        action: 'INVITATION_RESENT',
        entityType: 'project_invitations',
        entityId: inv.id,
        projectId: Number(projectId),
        details: {
            invited_email: inv.invited_email,
            role_code: roleCode,
            email_sent: emailResult.emailSent,
        },
        ipAddress,
    });

    return {
        id: inv.id,
        status: 'Pending',
        expires_at: newExpiresAt,
        emailSent: emailResult.emailSent,
        ...(emailResult.emailError ? { emailError: emailResult.emailError } : {}),
        message: `Undangan untuk ${inv.invited_email} berhasil dikirim ulang.`,
    };
}

async function validateInvitationToken(token, email = '') {
    const cleanToken = String(token || '').trim();
    if (!cleanToken) {
        const err = new Error('Token undangan tidak ditemukan.');
        err.status = 400;
        throw err;
    }

    await expireStaleInvitations(db);

    const [rows] = await db.query(
        `SELECT pi.*, p.nama_proyek, p.lokasi, inv.nama AS inviter_nama
         FROM project_invitations pi
         INNER JOIN proyek p ON p.id = pi.project_id
         LEFT JOIN users inv ON inv.id = pi.invited_by
         WHERE pi.invite_token = ? LIMIT 1`,
        [cleanToken]
    );

    const inv = rows?.[0];
    if (!inv) {
        const err = new Error('Token undangan tidak valid atau sudah digunakan.');
        err.status = 404;
        throw err;
    }

    if (inv.status === 'Accepted') {
        const err = new Error('Undangan ini sudah diterima sebelumnya.');
        err.status = 409;
        throw err;
    }

    if (inv.status === 'Cancelled' || inv.status === 'Rejected') {
        const err = new Error(`Undangan ini berstatus ${inv.status} dan tidak lagi berlaku.`);
        err.status = 409;
        throw err;
    }

    if (inv.status === 'Expired' || (inv.expires_at && new Date(inv.expires_at).getTime() <= Date.now())) {
        await db.query(`UPDATE project_invitations SET status = 'Expired' WHERE id = ?`, [inv.id]);
        const err = new Error('Token undangan sudah kedaluwarsa.');
        err.status = 410;
        throw err;
    }

    if (email && String(email).trim().toLowerCase() !== String(inv.invited_email).toLowerCase()) {
        const err = new Error('Email akun tidak sesuai dengan email undangan.');
        err.status = 400;
        throw err;
    }

    const { canonicalRole: finalRole } = await resolveCanonicalRoleFromDb(
        inv.approved_role_code || inv.requested_role_code
    );

    return {
        invitation: inv,
        finalRole,
        projectName: inv.nama_proyek,
        inviterName: inv.inviter_nama,
    };
}

// Kompatibilitas bagi endpoint SuperAdmin bila membatalkan undangan
async function reviewInvitation({ superAdminUser, invitationId, decision, rejectionReason, ipAddress }) {
    const normalizedDecision = String(decision || '').trim().toLowerCase();
    const [rows] = await db.query(
        `SELECT pi.*, p.nama_proyek FROM project_invitations pi
         INNER JOIN proyek p ON p.id = pi.project_id
         WHERE pi.id = ? LIMIT 1`,
        [Number(invitationId)]
    );
    const inv = rows?.[0];
    if (!inv) {
        const err = new Error('Undangan tidak ditemukan.');
        err.status = 404;
        throw err;
    }

    if (normalizedDecision === 'cancel' || normalizedDecision === 'reject') {
        await db.query(
            `UPDATE project_invitations
             SET status = 'Cancelled',
                 reviewed_by = ?,
                 reviewed_at = NOW(),
                 cancelled_at = NOW(),
                 rejection_reason = ?,
                 invite_token = NULL
             WHERE id = ?`,
            [superAdminUser.id, String(rejectionReason || '').trim() || null, inv.id]
        );
        await logActivity(db, {
            actorUserId: superAdminUser.id,
            actorRole: superAdminUser.role,
            action: 'INVITATION_CANCELLED_BY_ADMIN',
            entityType: 'project_invitations',
            entityId: inv.id,
            projectId: inv.project_id,
            details: { invited_email: inv.invited_email },
            ipAddress,
        });
        return { id: inv.id, status: 'Cancelled', message: 'Undangan telah dibatalkan.' };
    }

    const err = new Error('Persetujuan penerimaan undangan dilakukan langsung oleh pengguna penerima.');
    err.status = 400;
    throw err;
}

module.exports = {
    ALLOWED_PROJECT_ROLES,
    getActiveProjectRoles,
    resolveCanonicalRole,
    resolveCanonicalRoleFromDb,
    assertPmOwnsProject,
    expireStaleInvitations,
    checkInviteEmailStatus,
    createInvitationRequest,
    listInvitationsForPm,
    listAllInvitationsForSuperAdmin,
    listPendingInvitationsForUser,
    linkPendingInvitationsToNewUser,
    acceptInvitationByUser,
    rejectInvitationByUser,
    cancelInvitationByPm,
    resendInvitationByPm,
    validateInvitationToken,
    reviewInvitation,
    logActivity,
    isSystemProtectedRole,
};
