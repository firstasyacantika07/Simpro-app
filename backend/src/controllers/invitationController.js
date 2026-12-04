const db = require('../config/db');
const {
  listPendingInvitationsForUser,
  acceptInvitationByUser,
  rejectInvitationByUser,
} = require('../services/invitationService');
const { buildEnrichedUserContext } = require('./authController');

async function getMyPendingInvitations(req, res) {
  try {
    const invitations = await listPendingInvitationsForUser(req.user);
    return res.json({ data: invitations });
  } catch (err) {
    console.error('getMyPendingInvitations error:', err);
    return res.status(500).json({ message: 'Gagal memuat daftar undangan Anda.' });
  }
}

async function acceptMyInvitation(req, res) {
  try {
    const result = await acceptInvitationByUser({
      user: req.user,
      invitationId: req.params.id,
      ipAddress: req.ip,
    });

    const [userRows] = await db.query(
      'SELECT id, nama, email, posisi, role, is_active FROM users WHERE id = ? LIMIT 1',
      [req.user.id]
    );
    const updatedUser = userRows?.[0]
      ? await buildEnrichedUserContext(userRows[0], result.project_id)
      : null;

    return res.json({
      ...result,
      user: updatedUser,
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error('acceptMyInvitation error:', err);
    return res.status(500).json({ message: 'Gagal menerima undangan proyek.' });
  }
}

async function rejectMyInvitation(req, res) {
  try {
    const result = await rejectInvitationByUser({
      user: req.user,
      invitationId: req.params.id,
      reason: req.body?.reason || req.body?.rejection_reason || '',
      ipAddress: req.ip,
    });
    return res.json(result);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error('rejectMyInvitation error:', err);
    return res.status(500).json({ message: 'Gagal menolak undangan proyek.' });
  }
}

async function getMyNotifications(req, res) {
  try {
    const [rows] = await db.query(
      `SELECT id, user_id, type, title, message, entity_type, entity_id,
              project_id, payload, is_read, read_at, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY is_read ASC, created_at DESC, id DESC
       LIMIT 50`,
      [req.user.id]
    );

    const parsed = rows.map((n) => {
      let payloadObj = n.payload;
      if (typeof payloadObj === 'string') {
        try {
          payloadObj = JSON.parse(payloadObj);
        } catch {
          payloadObj = null;
        }
      }
      return {
        ...n,
        is_read: Number(n.is_read) === 1,
        payload: payloadObj,
      };
    });

    const unreadCount = parsed.filter((n) => !n.is_read).length;

    return res.json({
      data: parsed,
      unread_count: unreadCount,
    });
  } catch (err) {
    if (err.code === 'ER_NO_SUCH_TABLE') {
      return res.json({ data: [], unread_count: 0 });
    }
    console.error('getMyNotifications error:', err);
    return res.status(500).json({ message: 'Gagal memuat notifikasi.' });
  }
}

async function markNotificationRead(req, res) {
  try {
    await db.query(
      `UPDATE notifications
       SET is_read = 1, read_at = NOW()
       WHERE id = ? AND user_id = ?`,
      [Number(req.params.notifId), req.user.id]
    );
    return res.json({ message: 'Notifikasi ditandai sudah dibaca.' });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal memperbarui status notifikasi.' });
  }
}

async function markAllNotificationsRead(req, res) {
  try {
    await db.query(
      `UPDATE notifications
       SET is_read = 1, read_at = NOW()
       WHERE user_id = ? AND is_read = 0`,
      [req.user.id]
    );
    return res.json({ message: 'Semua notifikasi ditandai sudah dibaca.' });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal memperbarui status notifikasi.' });
  }
}

module.exports = {
  getMyPendingInvitations,
  acceptMyInvitation,
  rejectMyInvitation,
  getMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};
