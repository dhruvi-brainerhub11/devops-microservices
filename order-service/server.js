const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.ORDER_SERVICE_PORT || 4002;
const APP_VERSION = process.env.APP_VERSION || 'v1.2.0';
const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || 'http://product-service:4001';
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ service: 'order-service', status: 'Healthy', version: APP_VERSION });
  } catch (err) {
    res.status(500).json({ status: 'Unhealthy', error: err.message });
  }
});

// Get All Orders (with items) for a User
app.get('/orders', async (req, res) => {
  try {
    const userId = req.query.user_id;
    const query = userId
      ? 'SELECT * FROM orders WHERE user_id = $1 ORDER BY id DESC'
      : 'SELECT * FROM orders ORDER BY id DESC';
    const params = userId ? [userId] : [];
    const ordersRes = await pool.query(query, params);

    const orders = [];
    for (const ord of ordersRes.rows) {
      const itemsRes = await pool.query('SELECT * FROM order_items WHERE order_id = $1', [ord.id]);
      orders.push({ ...ord, items: itemsRes.rows });
    }

    res.json({ version: APP_VERSION, orders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Checkout Endpoint: Validates Cart with Product-Service, Calculates Summary & Saves to DB
app.post('/orders', async (req, res) => {
  const client = await pool.connect();
  try {
    const { user, items, shipping_address, payment_method } = req.body;
    if (!user || !items || items.length === 0) {
      return res.status(400).json({ error: 'Cart is empty or user not logged in' });
    }

    await client.query('BEGIN');

    let subtotal = 0;
    const verifiedItems = [];

    for (const item of items) {
      const prodRes = await fetch(`${PRODUCT_SERVICE_URL}/products/${item.product_id}`);
      if (!prodRes.ok) throw new Error(`Product ${item.product_id} not found`);
      const product = await prodRes.json();

      const unitPrice = parseFloat(product.price);
      subtotal += unitPrice * item.quantity;
      verifiedItems.push({
        product_id: product.id,
        product_name: product.name,
        quantity: item.quantity,
        unit_price: unitPrice
      });

      // Deduct stock in product-service
      await fetch(`${PRODUCT_SERVICE_URL}/products/${product.id}/deduct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity: item.quantity })
      });
    }

    const tax = +(subtotal * 0.08).toFixed(2); // 8% Tax
    const totalAmount = +(subtotal + tax).toFixed(2);
    const paymentStatus = payment_method === 'Cash on Delivery' ? 'PENDING (COD)' : 'PAID';

    const orderInsert = await client.query(
      `INSERT INTO orders 
       (user_id, user_name, user_email, shipping_address, payment_method, payment_status, subtotal, tax, total_amount, deployed_version)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [user.id, user.full_name, user.email, shipping_address, payment_method, paymentStatus, subtotal, tax, totalAmount, APP_VERSION]
    );

    const newOrder = orderInsert.rows[0];

    for (const vItem of verifiedItems) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price)
         VALUES ($1, $2, $3, $4, $5)`,
        [newOrder.id, vItem.product_id, vItem.product_name, vItem.quantity, vItem.unit_price]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ message: 'Order placed successfully', order: newOrder });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

app.listen(PORT, () => console.log(`[Order-Service] (${APP_VERSION}) running on port ${PORT}`));