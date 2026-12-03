const { Client } = require('pg');
const crypto = require('crypto');

const hashPassword = (password) => crypto.createHash('sha256').update(password).digest('hex');

async function migrate() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  console.log('[Auth-Service] Running DB Migration...');

  await client.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      full_name VARCHAR(100) NOT NULL,
      email VARCHAR(120) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Seed a default test user (demo@devops.com / password123)
  const { rows } = await client.query('SELECT COUNT(*) FROM users');
  if (parseInt(rows[0].count) === 0) {
    await client.query(
      'INSERT INTO users (full_name, email, password_hash) VALUES ($1, $2, $3)',
      ['Alex DevOps', 'demo@devops.com', hashPassword('password123')]
    );
    console.log('[Auth-Service] Seeded default user: demo@devops.com / password123');
  }

  await client.end();
}

migrate().catch(err => {
  console.error('[Auth-Service] Migration error:', err);
  process.exit(1);
});