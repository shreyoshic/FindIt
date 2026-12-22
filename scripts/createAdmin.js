const readline = require('readline');
const bcrypt = require('bcrypt');
require('dotenv').config();
const { pool } = require('../db');

const SALT_ROUNDS = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    if (key.startsWith('--') && i + 1 < argv.length) {
      args[key.slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

function askQuestion(rl, prompt) {
  return new Promise((resolve) => {
    rl.question(prompt, (answer) => resolve(answer));
  });
}

/**
 * One-time CLI script to create an initial administrator account (or promote an existing user).
 * Usage:
 *   npm run create-admin
 *   node scripts/createAdmin.js --name "Campus Admin" --email "admin@campus.edu" --password "YourPassword"
 */
async function main() {
  const args = parseArgs(process.argv);
  let name = (args.name || '').trim();
  let email = (args.email || '').trim().toLowerCase();
  let password = args.password || '';

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    if (!name) {
      name = (await askQuestion(rl, 'Admin Full Name (e.g., Campus Security Admin): ')).trim();
    }
    if (!email) {
      email = (await askQuestion(rl, 'Admin Email (e.g., admin@campus.edu): ')).trim().toLowerCase();
    }
    if (!password) {
      password = await askQuestion(rl, 'Admin Password (min 6 chars): ');
    }

    if (name.length < 2 || name.length > 100) {
      throw new Error('Name must be between 2 and 100 characters.');
    }
    if (!EMAIL_REGEX.test(email)) {
      throw new Error('A valid email address is required.');
    }
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const [existing] = await pool.query(
      'SELECT user_id, role FROM users WHERE email = ?',
      [email]
    );

    if (existing.length > 0) {
      await pool.query(
        'UPDATE users SET name = ?, password = ?, role = ? WHERE user_id = ?',
        [name, passwordHash, 'admin', existing[0].user_id]
      );
      console.log(`Updated existing account "${email}" to role "admin" (user_id=${existing[0].user_id}).`);
    } else {
      const [result] = await pool.query(
        'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
        [name, email, passwordHash, 'admin']
      );
      console.log(`Created new admin account "${email}" (user_id=${result.insertId}).`);
    }
  } catch (err) {
    console.error('Failed to create admin account:', err.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await pool.end();
  }
}

main();
