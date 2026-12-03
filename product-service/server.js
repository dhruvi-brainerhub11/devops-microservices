const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PRODUCT_SERVICE_PORT || 4001;
const APP_VERSION = process.env.APP_VERSION || 'v1.2.0';
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ service: 'product-service', status: 'Healthy', version: APP_VERSION });
  } catch (err) {
    res.status(500).json({ status: 'Unhealthy', error: err.message });
  }
});

app.get('/products', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM products ORDER BY id ASC');
    res.json({ version: APP_VERSION, products: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/products/:id', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM products WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Product not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Deduct Stock When Order Service Completes Checkout
app.post('/products/:id/deduct', async (req, res) => {
  try {
    const { quantity } = req.body;
    const result = await pool.query(
      'UPDATE products SET stock = GREATEST(stock - $1, 0) WHERE id = $2 RETURNING *',
      [quantity, req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`[Product-Service] (${APP_VERSION}) running on port ${PORT}`));