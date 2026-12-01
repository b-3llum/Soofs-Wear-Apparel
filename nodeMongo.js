// =============================================================================
// Soofs Wear Apparel — Node.js / Express / MongoDB REST API
// Team 3
//
// Contributors:
//   Moussa Toure  — Server setup, HTTPS configuration, MongoDB connection
//   Sufyan Khan   — Products and Orders API routes
//   Zuhan Kabeer  — Shoppers, Shipping, and Returns API routes
// =============================================================================

const express = require('express');
const https = require('https');
const fs = require('fs');
const bodyParser = require('body-parser');
const { MongoClient } = require("mongodb");

const app = express();
app.use(bodyParser.json());

// ── Server configuration ── Contributor: Moussa Toure ─────────────────────────
const port = 3003;
const ipAddress = '130.203.136.203';

const options = {
  key:  fs.readFileSync('/data/ist256-fa26.key'),
  cert: fs.readFileSync('/data/ist256-fa26.cert'),
};

// CORS — allow all origins so the frontend pages can call the API
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// ── MongoDB connection ── Contributor: Moussa Toure ───────────────────────────
const uri = "mongodb://team3:team3@localhost:27017";
const client = new MongoClient(uri);

async function connectToMongoDB() {
  try {
    await client.connect();
    console.log("Connected to MongoDB");
  } catch (error) {
    console.error("Error connecting to MongoDB:", error);
  }
}
connectToMongoDB();

// Static assets + health check routes
app.use('/assets', express.static('public/assets'));
app.get('/',      (req, res) => { res.status(200).send('Secure HTTPS'); console.log('Sending a response'); });
app.get('/hello', (req, res) => { res.send('Secure HTTPS'); });

// ── Products routes ── Contributor: Sufyan Khan ───────────────────────────────

// GET /api/products — return all products from MongoDB
app.get('/api/products', async (req, res) => {
  try {
    const db         = client.db("team3DB");
    const collection = db.collection("products");
    const products   = await collection.find({}).toArray();
    res.json(products);
  } catch (error) {
    console.error("Error fetching products:", error);
    res.status(500).json({ error: "Failed to fetch products" });
  }
});

// POST /api/products — save a new product
app.post('/api/products', async (req, res) => {
  try {
    const db         = client.db("team3DB");
    const collection = db.collection("products");
    const product    = req.body;
    const result     = await collection.insertOne(product);
    console.log("Product saved:", result.insertedId);
    res.status(201).json({ message: "Product saved", id: result.insertedId });
  } catch (error) {
    console.error("Error saving product:", error);
    res.status(500).json({ error: "Failed to save product" });
  }
});

// ── Orders route ── Contributor: Sufyan Khan ──────────────────────────────────

// POST /api/order — save a cart checkout order
// The cart is sent as an array, so we wrap it in an object for MongoDB
app.post('/api/order', async (req, res) => {
  try {
    const db         = client.db("team3DB");
    const collection = db.collection("orders");
    const orderData  = req.body;

    // Wrap array in an object so MongoDB insertOne gets a valid document
    const document = Array.isArray(orderData)
      ? { items: orderData, createdAt: new Date() }
      : { ...orderData,    createdAt: new Date() };

    const result = await collection.insertOne(document);
    console.log("Order saved:", result.insertedId);
    res.status(201).json({ message: "Order saved", id: result.insertedId });
  } catch (error) {
    console.error("Error saving order:", error);
    res.status(500).json({ error: "Failed to save order" });
  }
});

// ── Shoppers route ── Contributor: Zuhan Kabeer ───────────────────────────────

// POST /api/shopper — register a new shopper account
app.post('/api/shopper', async (req, res) => {
  try {
    const db         = client.db("team3DB");
    const collection = db.collection("shoppers");
    const shopper    = req.body;
    const result     = await collection.insertOne(shopper);
    console.log("Shopper saved:", result.insertedId);
    res.status(201).json({ message: "Shopper registered", id: result.insertedId });
  } catch (error) {
    console.error("Error saving shopper:", error);
    res.status(500).json({ error: "Failed to register shopper" });
  }
});

// ── Shipping route ── Contributor: Zuhan Kabeer ───────────────────────────────

// POST /api/shipping — save shipping info
app.post('/api/shipping', async (req, res) => {
  try {
    const db         = client.db("team3DB");
    const collection = db.collection("shipping");
    const shipping   = req.body;
    const result     = await collection.insertOne({ ...shipping, createdAt: new Date() });
    console.log("Shipping saved:", result.insertedId);
    res.status(201).json({ message: "Shipping info saved", id: result.insertedId });
  } catch (error) {
    console.error("Error saving shipping:", error);
    res.status(500).json({ error: "Failed to save shipping info" });
  }
});

// ── Returns route ── Contributor: Zuhan Kabeer ────────────────────────────────

// POST /api/return — log a return request
app.post('/api/return', async (req, res) => {
  try {
    const db         = client.db("team3DB");
    const collection = db.collection("returns");
    const returnData = req.body;
    const result     = await collection.insertOne({ ...returnData, createdAt: new Date() });
    console.log("Return logged:", result.insertedId);
    res.status(201).json({ message: "Return logged", id: result.insertedId });
  } catch (error) {
    console.error("Error logging return:", error);
    res.status(500).json({ error: "Failed to log return" });
  }
});

// ── Start server ── Contributor: Moussa Toure ─────────────────────────────────
const server = https.createServer(options, app);
server.listen(port, () => {
  console.log(`Secure server is running on ${ipAddress}:${port}`);
});