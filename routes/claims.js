const express = require('express');
const { pool } = require('../db');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * GET /api/claims/claimable-items
 * Returns open found items available for ownership claims.
 */
router.get('/claimable-items', authenticate, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `
      SELECT
        i.item_id,
        i.user_id,
        i.item_name,
        i.description,
        i.item_date,
        i.status,
        c.category_name,
        l.location_name,
        u.name AS reporter_name
      FROM items i
      JOIN categories c ON i.category_id = c.category_id
      JOIN locations l ON i.location_id = l.location_id
      JOIN users u ON i.user_id = u.user_id
      WHERE i.item_type = 'found' AND i.status = 'open'
      ORDER BY i.created_at DESC, i.item_id DESC
      `
    );

    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/claims/my
 * Lists all claims submitted by the authenticated user along with claim_updates audit history.
 */
router.get('/my', authenticate, async (req, res, next) => {
  try {
    const [claims] = await pool.query(
      `
      SELECT
        cl.claim_id,
        cl.item_id,
        cl.claimant_id,
        cl.claim_description,
        cl.claim_status,
        cl.claim_date,
        i.item_name,
        i.item_type,
        i.item_date,
        i.status AS item_status,
        c.category_name,
        l.location_name,
        reporter.name AS reporter_name
      FROM claims cl
      JOIN items i ON cl.item_id = i.item_id
      JOIN categories c ON i.category_id = c.category_id
      JOIN locations l ON i.location_id = l.location_id
      JOIN users reporter ON i.user_id = reporter.user_id
      WHERE cl.claimant_id = ?
      ORDER BY cl.claim_date DESC, cl.claim_id DESC
      `,
      [req.user.user_id]
    );

    if (claims.length === 0) {
      return res.json({ claims: [] });
    }

    const claimIds = claims.map((c) => c.claim_id);
    const [updates] = await pool.query(
      `
      SELECT
        cu.update_id,
        cu.claim_id,
        cu.old_status,
        cu.new_status,
        cu.remarks,
        cu.updated_at,
        u.name AS updated_by_name
      FROM claim_updates cu
      JOIN users u ON cu.updated_by = u.user_id
      WHERE cu.claim_id IN (?)
      ORDER BY cu.updated_at ASC, cu.update_id ASC
      `,
      [claimIds]
    );

    const updatesByClaim = new Map();
    for (const upd of updates) {
      if (!updatesByClaim.has(upd.claim_id)) {
        updatesByClaim.set(upd.claim_id, []);
      }
      updatesByClaim.get(upd.claim_id).push(upd);
    }

    const enriched = claims.map((claim) => ({
      ...claim,
      updates: updatesByClaim.get(claim.claim_id) || [],
    }));

    res.json({ claims: enriched });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/claims
 * Submits an ownership claim for an open found item.
 */
router.post('/', authenticate, async (req, res, next) => {
  try {
    const itemId = Number(req.body.item_id);
    const claimDescription =
      typeof req.body.claim_description === 'string' ? req.body.claim_description.trim() : '';

    if (!Number.isInteger(itemId) || itemId < 1) {
      return res.status(400).json({ error: 'Please select a valid item to claim.' });
    }
    if (claimDescription.length < 10 || claimDescription.length > 2000) {
      return res.status(400).json({
        error: 'Ownership explanation must be between 10 and 2000 characters.',
      });
    }

    const [itemRows] = await pool.query(
      'SELECT item_id, item_type, status FROM items WHERE item_id = ?',
      [itemId]
    );
    if (itemRows.length === 0) {
      return res.status(404).json({ error: 'The selected item does not exist.' });
    }

    const item = itemRows[0];
    if (item.item_type !== 'found') {
      return res.status(400).json({ error: 'Claims can only be submitted for found items.' });
    }
    if (item.status !== 'open') {
      return res.status(409).json({
        error: `This item is currently marked as "${item.status}" and is no longer open for claims.`,
      });
    }

    const [existingPending] = await pool.query(
      `
      SELECT claim_id
      FROM claims
      WHERE item_id = ? AND claimant_id = ? AND claim_status = 'pending'
      `,
      [itemId, req.user.user_id]
    );
    if (existingPending.length > 0) {
      return res.status(409).json({
        error: 'You already have a pending claim for this item.',
      });
    }

    const [result] = await pool.query(
      `
      INSERT INTO claims (item_id, claimant_id, claim_description, claim_status)
      VALUES (?, ?, ?, 'pending')
      `,
      [itemId, req.user.user_id, claimDescription]
    );

    const [createdRows] = await pool.query(
      'SELECT * FROM claims WHERE claim_id = ?',
      [result.insertId]
    );

    res.status(201).json({
      message: 'Ownership claim submitted. An administrator will review it shortly.',
      claim: createdRows[0],
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/claims/:id
 * Allows the claimant to withdraw their own pending claim.
 */
router.delete('/:id', authenticate, async (req, res, next) => {
  const claimId = Number(req.params.id);
  if (!Number.isInteger(claimId) || claimId < 1) {
    return res.status(400).json({ error: 'Invalid claim ID.' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      'SELECT claim_id, claimant_id, claim_status FROM claims WHERE claim_id = ? FOR UPDATE',
      [claimId]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Claim not found.' });
    }

    const claim = rows[0];
    if (claim.claimant_id !== req.user.user_id) {
      await conn.rollback();
      return res.status(403).json({ error: 'You can only withdraw your own claims.' });
    }
    if (claim.claim_status !== 'pending') {
      await conn.rollback();
      return res.status(409).json({ error: 'Only pending claims can be withdrawn.' });
    }

    await conn.query('DELETE FROM claim_updates WHERE claim_id = ?', [claimId]);
    await conn.query('DELETE FROM claims WHERE claim_id = ?', [claimId]);
    await conn.commit();

    res.json({ message: 'Pending claim withdrawn successfully.' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
