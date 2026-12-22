const express = require('express');
const { pool } = require('../db');
const { authenticate, optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

const VALID_TYPES = ['lost', 'found'];
const VALID_STATUSES = ['open', 'claimed', 'returned', 'closed'];
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * GET /api/items/stats
 * Returns live aggregate counts from MySQL for the dashboard.
 */
router.get('/stats', async (req, res, next) => {
  try {
    const [itemStatsRows] = await pool.query(`
      SELECT
        COUNT(*) AS total_items,
        COALESCE(SUM(item_type = 'lost'), 0) AS lost_count,
        COALESCE(SUM(item_type = 'found'), 0) AS found_count,
        COALESCE(SUM(status = 'open'), 0) AS open_count,
        COALESCE(SUM(status = 'claimed'), 0) AS claimed_count,
        COALESCE(SUM(status = 'returned'), 0) AS returned_count
      FROM items
    `);

    const [claimStatsRows] = await pool.query(`
      SELECT COUNT(*) AS pending_claims_count
      FROM claims
      WHERE claim_status = 'pending'
    `);

    const itemStats = itemStatsRows[0];
    const claimStats = claimStatsRows[0];

    res.json({
      total_items: Number(itemStats.total_items),
      lost_count: Number(itemStats.lost_count),
      found_count: Number(itemStats.found_count),
      open_count: Number(itemStats.open_count),
      claimed_count: Number(itemStats.claimed_count),
      returned_count: Number(itemStats.returned_count),
      pending_claims_count: Number(claimStats.pending_claims_count),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/items
 * Lists reported items with optional search, type, category, location, status, and limit filters.
 */
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const type = typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
    const categoryId = req.query.category_id ? Number(req.query.category_id) : null;
    const locationId = req.query.location_id ? Number(req.query.location_id) : null;
    const mine = req.query.mine === 'true';
    const limit = req.query.limit ? Math.min(Math.max(Number(req.query.limit) || 20, 1), 100) : null;

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(i.item_name LIKE ? OR i.description LIKE ?)');
      const likeTerm = `%${search}%`;
      params.push(likeTerm, likeTerm);
    }

    if (type) {
      if (!VALID_TYPES.includes(type)) {
        return res.status(400).json({ error: 'Invalid item type filter.' });
      }
      conditions.push('i.item_type = ?');
      params.push(type);
    }

    if (status) {
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid item status filter.' });
      }
      conditions.push('i.status = ?');
      params.push(status);
    }

    if (categoryId) {
      if (!Number.isInteger(categoryId) || categoryId < 1) {
        return res.status(400).json({ error: 'Invalid category filter.' });
      }
      conditions.push('i.category_id = ?');
      params.push(categoryId);
    }

    if (locationId) {
      if (!Number.isInteger(locationId) || locationId < 1) {
        return res.status(400).json({ error: 'Invalid location filter.' });
      }
      conditions.push('i.location_id = ?');
      params.push(locationId);
    }

    if (mine) {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required to filter your items.' });
      }
      conditions.push('i.user_id = ?');
      params.push(req.user.user_id);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limitClause = limit ? 'LIMIT ?' : '';
    if (limit) {
      params.push(limit);
    }

    const [rows] = await pool.query(
      `
      SELECT
        i.item_id,
        i.user_id,
        i.category_id,
        i.location_id,
        i.item_name,
        i.description,
        i.item_type,
        i.item_date,
        i.status,
        i.created_at,
        u.name AS reporter_name,
        c.category_name,
        l.location_name,
        (
          SELECT COUNT(*)
          FROM claims cl
          WHERE cl.item_id = i.item_id AND cl.claim_status = 'pending'
        ) AS pending_claims_count
      FROM items i
      JOIN users u ON i.user_id = u.user_id
      JOIN categories c ON i.category_id = c.category_id
      JOIN locations l ON i.location_id = l.location_id
      ${whereClause}
      ORDER BY i.created_at DESC, i.item_id DESC
      ${limitClause}
      `,
      params
    );

    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/items/:id
 * Fetches a single item report with full metadata.
 */
router.get('/:id', async (req, res, next) => {
  try {
    const itemId = Number(req.params.id);
    if (!Number.isInteger(itemId) || itemId < 1) {
      return res.status(400).json({ error: 'Invalid item ID.' });
    }

    const [rows] = await pool.query(
      `
      SELECT
        i.item_id,
        i.user_id,
        i.category_id,
        i.location_id,
        i.item_name,
        i.description,
        i.item_type,
        i.item_date,
        i.status,
        i.created_at,
        u.name AS reporter_name,
        c.category_name,
        l.location_name,
        (
          SELECT COUNT(*)
          FROM claims cl
          WHERE cl.item_id = i.item_id AND cl.claim_status = 'pending'
        ) AS pending_claims_count
      FROM items i
      JOIN users u ON i.user_id = u.user_id
      JOIN categories c ON i.category_id = c.category_id
      JOIN locations l ON i.location_id = l.location_id
      WHERE i.item_id = ?
      `,
      [itemId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    res.json({ item: rows[0] });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/items
 * Creates a new lost or found item report associated with the logged-in user.
 */
router.post('/', authenticate, async (req, res, next) => {
  try {
    const itemName = typeof req.body.item_name === 'string' ? req.body.item_name.trim() : '';
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    const itemType = typeof req.body.item_type === 'string' ? req.body.item_type.trim().toLowerCase() : '';
    const categoryId = Number(req.body.category_id);
    const locationId = Number(req.body.location_id);
    const itemDate = typeof req.body.item_date === 'string' ? req.body.item_date.trim() : '';

    if (itemName.length < 2 || itemName.length > 100) {
      return res.status(400).json({ error: 'Item name must be between 2 and 100 characters.' });
    }
    if (description.length < 5 || description.length > 2000) {
      return res.status(400).json({ error: 'Description must be between 5 and 2000 characters.' });
    }
    if (!VALID_TYPES.includes(itemType)) {
      return res.status(400).json({ error: 'Item type must be either "lost" or "found".' });
    }
    if (!Number.isInteger(categoryId) || categoryId < 1) {
      return res.status(400).json({ error: 'Please select a valid category.' });
    }
    if (!Number.isInteger(locationId) || locationId < 1) {
      return res.status(400).json({ error: 'Please select a valid campus location.' });
    }
    if (!DATE_REGEX.test(itemDate) || Number.isNaN(Date.parse(itemDate))) {
      return res.status(400).json({ error: 'Please provide a valid date in YYYY-MM-DD format.' });
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    if (itemDate > todayStr) {
      return res.status(400).json({ error: 'Incident date cannot be in the future.' });
    }

    const [[categoryRow]] = await pool.query(
      'SELECT category_id FROM categories WHERE category_id = ?',
      [categoryId]
    );
    if (!categoryRow) {
      return res.status(400).json({ error: 'Selected category does not exist.' });
    }

    const [[locationRow]] = await pool.query(
      'SELECT location_id FROM locations WHERE location_id = ?',
      [locationId]
    );
    if (!locationRow) {
      return res.status(400).json({ error: 'Selected location does not exist.' });
    }

    const [result] = await pool.query(
      `
      INSERT INTO items (user_id, category_id, location_id, item_name, description, item_type, item_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'open')
      `,
      [req.user.user_id, categoryId, locationId, itemName, description, itemType, itemDate]
    );

    const [createdRows] = await pool.query(
      `
      SELECT
        i.item_id,
        i.user_id,
        i.category_id,
        i.location_id,
        i.item_name,
        i.description,
        i.item_type,
        i.item_date,
        i.status,
        i.created_at,
        u.name AS reporter_name,
        c.category_name,
        l.location_name
      FROM items i
      JOIN users u ON i.user_id = u.user_id
      JOIN categories c ON i.category_id = c.category_id
      JOIN locations l ON i.location_id = l.location_id
      WHERE i.item_id = ?
      `,
      [result.insertId]
    );

    res.status(201).json({
      message: 'Item reported successfully.',
      item: createdRows[0],
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/items/:id
 * Allows the item's owner (when no claims exist) or an admin to delete a report.
 */
router.delete('/:id', authenticate, async (req, res, next) => {
  const itemId = Number(req.params.id);
  if (!Number.isInteger(itemId) || itemId < 1) {
    return res.status(400).json({ error: 'Invalid item ID.' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      'SELECT item_id, user_id FROM items WHERE item_id = ? FOR UPDATE',
      [itemId]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Item not found.' });
    }

    const item = rows[0];
    const isAdmin = req.user.role === 'admin';
    if (item.user_id !== req.user.user_id && !isAdmin) {
      await conn.rollback();
      return res.status(403).json({ error: 'You do not have permission to delete this report.' });
    }

    const [claimRows] = await conn.query(
      'SELECT claim_id FROM claims WHERE item_id = ?',
      [itemId]
    );

    if (claimRows.length > 0 && !isAdmin) {
      await conn.rollback();
      return res.status(409).json({
        error: 'Cannot delete an item that has submitted claims. Please contact an administrator.',
      });
    }

    if (claimRows.length > 0) {
      const claimIds = claimRows.map((c) => c.claim_id);
      await conn.query('DELETE FROM claim_updates WHERE claim_id IN (?)', [claimIds]);
      await conn.query('DELETE FROM claims WHERE item_id = ?', [itemId]);
    }

    await conn.query('DELETE FROM items WHERE item_id = ?', [itemId]);
    await conn.commit();

    res.json({ message: 'Item report deleted successfully.' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
