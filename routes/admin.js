const express = require('express');
const { pool } = require('../db');
const { authenticate, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

const VALID_ITEM_STATUSES = ['open', 'claimed', 'returned', 'closed'];
const VALID_CLAIM_DECISIONS = ['approved', 'rejected'];

// Every route under /api/admin requires an authenticated admin user
router.use(authenticate, requireAdmin);

/**
 * GET /api/admin/items
 * Returns all reported items with reporter contact and claim counts.
 */
router.get('/items', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
    const type = typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : '';

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(i.item_name LIKE ? OR u.name LIKE ? OR u.email LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term);
    }
    if (status) {
      if (!VALID_ITEM_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid status filter.' });
      }
      conditions.push('i.status = ?');
      params.push(status);
    }
    if (type) {
      if (type !== 'lost' && type !== 'found') {
        return res.status(400).json({ error: 'Invalid item type filter.' });
      }
      conditions.push('i.item_type = ?');
      params.push(type);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `
      SELECT
        i.item_id,
        i.user_id,
        i.item_name,
        i.description,
        i.item_type,
        i.item_date,
        i.status,
        i.created_at,
        u.name AS reporter_name,
        u.email AS reporter_email,
        c.category_name,
        l.location_name,
        (SELECT COUNT(*) FROM claims cl WHERE cl.item_id = i.item_id) AS total_claims,
        (SELECT COUNT(*) FROM claims cl WHERE cl.item_id = i.item_id AND cl.claim_status = 'pending') AS pending_claims
      FROM items i
      JOIN users u ON i.user_id = u.user_id
      JOIN categories c ON i.category_id = c.category_id
      JOIN locations l ON i.location_id = l.location_id
      ${whereClause}
      ORDER BY i.created_at DESC, i.item_id DESC
      `,
      params
    );

    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/items/:id/status
 * Updates an item's status (open, claimed, returned, closed).
 */
router.patch('/items/:id/status', async (req, res, next) => {
  try {
    const itemId = Number(req.params.id);
    const status = typeof req.body.status === 'string' ? req.body.status.trim().toLowerCase() : '';

    if (!Number.isInteger(itemId) || itemId < 1) {
      return res.status(400).json({ error: 'Invalid item ID.' });
    }
    if (!VALID_ITEM_STATUSES.includes(status)) {
      return res.status(400).json({
        error: 'Status must be one of: open, claimed, returned, closed.',
      });
    }

    const [result] = await pool.query(
      'UPDATE items SET status = ? WHERE item_id = ?',
      [status, itemId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    res.json({ message: `Item status updated to "${status}".`, item_id: itemId, status });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/admin/items/:id
 * Deletes an item and its dependent claims/updates inside a transaction.
 */
router.delete('/items/:id', async (req, res, next) => {
  const itemId = Number(req.params.id);
  if (!Number.isInteger(itemId) || itemId < 1) {
    return res.status(400).json({ error: 'Invalid item ID.' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [itemRows] = await conn.query(
      'SELECT item_id FROM items WHERE item_id = ? FOR UPDATE',
      [itemId]
    );
    if (itemRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Item not found.' });
    }

    const [claimRows] = await conn.query(
      'SELECT claim_id FROM claims WHERE item_id = ?',
      [itemId]
    );
    if (claimRows.length > 0) {
      const claimIds = claimRows.map((c) => c.claim_id);
      await conn.query('DELETE FROM claim_updates WHERE claim_id IN (?)', [claimIds]);
      await conn.query('DELETE FROM claims WHERE item_id = ?', [itemId]);
    }

    await conn.query('DELETE FROM items WHERE item_id = ?', [itemId]);
    await conn.commit();

    res.json({ message: 'Item and associated records deleted successfully.' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

/**
 * GET /api/admin/claims
 * Lists all submitted claims with optional status filter.
 */
router.get('/claims', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
    const conditions = [];
    const params = [];

    if (status) {
      if (!['pending', 'approved', 'rejected'].includes(status)) {
        return res.status(400).json({ error: 'Invalid claim status filter.' });
      }
      conditions.push('cl.claim_status = ?');
      params.push(status);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `
      SELECT
        cl.claim_id,
        cl.item_id,
        cl.claimant_id,
        cl.claim_description,
        cl.claim_status,
        cl.claim_date,
        i.item_name,
        i.description AS item_description,
        i.item_type,
        i.item_date,
        i.status AS item_status,
        c.category_name,
        l.location_name,
        claimant.name AS claimant_name,
        claimant.email AS claimant_email,
        reporter.name AS reporter_name,
        reporter.email AS reporter_email
      FROM claims cl
      JOIN items i ON cl.item_id = i.item_id
      JOIN categories c ON i.category_id = c.category_id
      JOIN locations l ON i.location_id = l.location_id
      JOIN users claimant ON cl.claimant_id = claimant.user_id
      JOIN users reporter ON i.user_id = reporter.user_id
      ${whereClause}
      ORDER BY
        CASE WHEN cl.claim_status = 'pending' THEN 0 ELSE 1 END,
        cl.claim_date DESC,
        cl.claim_id DESC
      `,
      params
    );

    res.json({ claims: rows });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/claims/:id/decision
 * Approves or rejects a pending claim atomically inside a MySQL transaction.
 * Inserts an audit row into claim_updates and updates the item status when approved.
 */
router.patch('/claims/:id/decision', async (req, res, next) => {
  const claimId = Number(req.params.id);
  const decision = typeof req.body.decision === 'string' ? req.body.decision.trim().toLowerCase() : '';
  const remarks = typeof req.body.remarks === 'string' ? req.body.remarks.trim() : '';

  if (!Number.isInteger(claimId) || claimId < 1) {
    return res.status(400).json({ error: 'Invalid claim ID.' });
  }
  if (!VALID_CLAIM_DECISIONS.includes(decision)) {
    return res.status(400).json({ error: 'Decision must be either "approved" or "rejected".' });
  }
  if (remarks.length > 1000) {
    return res.status(400).json({ error: 'Remarks must not exceed 1000 characters.' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [claimRows] = await conn.query(
      `
      SELECT cl.claim_id, cl.item_id, cl.claim_status, i.status AS item_status
      FROM claims cl
      JOIN items i ON cl.item_id = i.item_id
      WHERE cl.claim_id = ?
      FOR UPDATE
      `,
      [claimId]
    );

    if (claimRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Claim not found.' });
    }

    const claim = claimRows[0];
    if (claim.claim_status !== 'pending') {
      await conn.rollback();
      return res.status(409).json({
        error: `This claim has already been ${claim.claim_status}.`,
      });
    }

    if (decision === 'approved' && claim.item_status !== 'open') {
      await conn.rollback();
      return res.status(409).json({
        error: `Cannot approve claim because the item is already "${claim.item_status}".`,
      });
    }

    const finalRemarks =
      remarks ||
      (decision === 'approved'
        ? 'Ownership verified by administrator.'
        : 'Claim could not be verified.');

    await conn.query(
      'UPDATE claims SET claim_status = ? WHERE claim_id = ?',
      [decision, claimId]
    );

    await conn.query(
      `
      INSERT INTO claim_updates (claim_id, updated_by, old_status, new_status, remarks)
      VALUES (?, ?, ?, ?, ?)
      `,
      [claimId, req.user.user_id, claim.claim_status, decision, finalRemarks]
    );

    let autoRejectedCount = 0;
    if (decision === 'approved') {
      await conn.query(
        'UPDATE items SET status = ? WHERE item_id = ?',
        ['claimed', claim.item_id]
      );

      const [otherPending] = await conn.query(
        `
        SELECT claim_id
        FROM claims
        WHERE item_id = ? AND claim_id != ? AND claim_status = 'pending'
        FOR UPDATE
        `,
        [claim.item_id, claimId]
      );

      for (const other of otherPending) {
        await conn.query(
          'UPDATE claims SET claim_status = ? WHERE claim_id = ?',
          ['rejected', other.claim_id]
        );
        await conn.query(
          `
          INSERT INTO claim_updates (claim_id, updated_by, old_status, new_status, remarks)
          VALUES (?, ?, 'pending', 'rejected', ?)
          `,
          [
            other.claim_id,
            req.user.user_id,
            'Automatically rejected because another claim for this item was approved.',
          ]
        );
        autoRejectedCount += 1;
      }
    }

    await conn.commit();

    res.json({
      message:
        decision === 'approved'
          ? `Claim approved and item marked as claimed.${
              autoRejectedCount > 0 ? ` (${autoRejectedCount} competing pending claim(s) closed.)` : ''
            }`
          : 'Claim rejected and audit log recorded.',
      claim_id: claimId,
      decision,
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

/**
 * GET /api/admin/claim-updates
 * Returns the full claim status audit trail from claim_updates.
 */
router.get('/claim-updates', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `
      SELECT
        cu.update_id,
        cu.claim_id,
        cu.updated_by,
        cu.old_status,
        cu.new_status,
        cu.remarks,
        cu.updated_at,
        admin_user.name AS updated_by_name,
        i.item_id,
        i.item_name,
        claimant.name AS claimant_name
      FROM claim_updates cu
      JOIN users admin_user ON cu.updated_by = admin_user.user_id
      JOIN claims cl ON cu.claim_id = cl.claim_id
      JOIN items i ON cl.item_id = i.item_id
      JOIN users claimant ON cl.claimant_id = claimant.user_id
      ORDER BY cu.updated_at DESC, cu.update_id DESC
      `
    );

    res.json({ updates: rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
