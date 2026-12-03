const { Client } = require('pg');

async function migrate() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  console.log('[Product-Service] Running DB Migration...');

  await client.query(`
    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      price NUMERIC(10, 2) NOT NULL
    );
  `);

  const { rows } = await client.query('SELECT COUNT(*) FROM products');
  if (parseInt(rows[0].count) === 0) {
    console.log('[Product-Service] Seeding initial products...');
    await client.query(`
      INSERT INTO products (name, price) VALUES
      ('MacBook Pro M3', 1999.00),
      ('iPhone 15 Pro', 999.00),
      ('AirPods Pro 2', 249.00),
      ('Mechanical Keyboard', 149.00);
    `);
  }

  console.log('[Product-Service] Migration complete!');
  await client.end();
}

migrate().catch(err => {
  console.error('[Product-Service] Migration failed:', err);
  process.exit(1);
});