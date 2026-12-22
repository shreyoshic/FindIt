const path = require('path');
const express = require('express');
require('dotenv').config();

const { pool, testConnection } = require('./db');
const authRoutes = require('./routes/auth');
const itemsRoutes = require('./routes/items');
const claimsRoutes = require('./routes/claims');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Shared metadata endpoint for category & location dropdowns from MySQL
app.get('/api/meta', async (req, res, next) => {
  try {
    const [categories] = await pool.query(
      'SELECT category_id, category_name FROM categories ORDER BY category_id ASC'
    );
    const [locations] = await pool.query(
      'SELECT location_id, location_name FROM locations ORDER BY location_id ASC'
    );
    res.json({ categories, locations });
  } catch (err) {
    next(err);
  }
});

app.get('/api/health', async (req, res) => {
  try {
    await testConnection();
    res.json({ status: 'ok', database: process.env.DB_NAME || 'findit_db' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Database connection failed.' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/items', itemsRoutes);
app.use('/api/claims', claimsRoutes);
app.use('/api/admin', adminRoutes);

// 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Centralized error handler
app.use((err, req, res, next) => {
  console.error('[Server Error]', err);
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

async function startServer() {
  try {
    await testConnection();
    console.log(`Connected to MySQL database "${process.env.DB_NAME || 'findit_db'}".`);
    app.listen(PORT, () => {
      console.log(`FindIt server running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to connect to MySQL:', err.message);
    process.exit(1);
  }
}

startServer();
