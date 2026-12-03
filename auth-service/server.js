const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.AUTH_SERVICE_PORT || 4000;
const APP_VERSION = process.env.APP_VERSION || 'v1.2.0';
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const hashPassword = (password) => crypto.createHash('sha256').update(password).digest('hex');

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ service: 'auth-service', status: 'Healthy', version: APP_VERSION });
  } catch (err) {
    res.status(500).json({ status: 'Unhealthy', error: err.message });
  }
});

// Sign Up Endpoint
app.post('/auth/register', async (req, res) => {
  try {
    const { full_name, email, password } = req.body;
    if (!full_name || !email || !password) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    const result = await pool.query(
      'INSERT INTO users (full_name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, full_name, email, created_at',
      [full_name, email.toLowerCase(), hashPassword(password)]
    );
    res.status(201).json({ user: result.rows[0], version: APP_VERSION });
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Email already registered' });
    res.status(500).json({ error: err.message });
  }
});

// Sign In / Login Endpoint
app.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const result = await pool.query(
      'SELECT id, full_name, email, created_at FROM users WHERE email = $1 AND password_hash = $2',
      [email.toLowerCase(), hashPassword(password)]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    res.json({ user: result.rows[0], version: APP_VERSION });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`[Auth-Service] (${APP_VERSION}) running on port ${PORT}`));