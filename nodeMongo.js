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

// ----------------------------------------------------------------------------
// Server configuration
// Contributor: Moussa Toure
// ----------------------------------------------------------------------------
const port = 3003;
const ipAddress = '130.203.136.203';

// HTTPS options
const options = {
  key: fs.readFileSync('/data/ist256-fa26.key'),
  cert: fs.readFileSync('/data/ist256-fa26.cert'),
};

// Enable CORS for all routes
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// ----------------------------------------------------------------------------
// MongoDB connection
// Contributor: Moussa Toure
// ----------------------------------------------------------------------------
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

// Serve static assets
app.use('/assets', express.static('public/assets'));

// Health check
app.get('/', (req, res) => {
  res.status(200).send('Secure HTTPS');
  console.log('Sending a response');
});

app.get('/hello', (req, res) => {
  res.send('Secure HTTPS');
});

// ----------------------------------------------------------------------------
// Products routes
// Contributor: Sufyan Khan
// ----------------------------------------------------------------------------

// GET /api/products — product.html loads the catalog from here
app.get('/api/products', async (req, res) => {
  try {
    const database = client.db("team3DB");
    const collection = database.collection("products");
    const products = await collection.find().toArray();
    console.log("Products fetched from MongoDB:", products);
    res.status(200).json(products);
  } catch (error) {
    console.error("Error fetching products:", error);
    res.status(500).json({ message: 'Failed to fetch products' });
  }
});

// POST /api/products — product.html adds a new product
app.post('/api/products', async (req, res) => {
  const productData = req.body;
  console.log('POST /api/products:', JSON.stringify(productData, null, 2));

  if (
    !productData ||
    typeof productData !== 'object' ||
    Array.isArray(productData) ||
    Object.keys(productData).length === 0
  ) {
    return res.status(400).json({ message: 'Valid product JSON is required' });
  }

  try {
    const database = client.db("team3DB");
    const collection = database.collection("products");
    const result = await collection.insertOne(productData);
    console.log("products document saved with _id:", result.insertedId);
    res.status(201).json({
      message: 'Product saved successfully',
      insertedId: result.insertedId.toString()
    });
  } catch (error) {
    console.error("MongoDB insertion error:", error);
    res.status(500).json({ message: 'Failed to save product' });
  }
});

// ----------------------------------------------------------------------------
// Orders route
// Contributor: Sufyan Khan
// ----------------------------------------------------------------------------

// POST /api/order — shoppingcart.html posts the cart contents here
app.post('/api/order', async (req, res) => {
  const orderData = req.body;
  console.log('Received order data:', JSON.stringify(orderData, null, 2));

  try {
    const database = client.db("team3DB");
    const collection = database.collection("orders");
    const result = await collection.insertOne(orderData);
    console.log("Order saved to MongoDB with ID:", result.insertedId);
    res.status(200).json({
      message: 'Order received and saved to MongoDB',
      orderId: result.insertedId
    });
  } catch (error) {
    console.error("Error saving order to MongoDB:", error);
    res.status(500).json({ message: 'Failed to save order to MongoDB' });
  }
});

// ----------------------------------------------------------------------------
// Shoppers route
// Contributor: Zuhan Kabeer
// ----------------------------------------------------------------------------

// POST /api/shopper — signup.html posts new account registrations here
app.post('/api/shopper', async (req, res) => {
  const shopperData = req.body;
  console.log('Received shopper data:', JSON.stringify(shopperData, null, 2));

  try {
    const database = client.db("team3DB");
    const collection = database.collection("shoppers");
    const result = await collection.insertOne(shopperData);
    console.log("Shopper data saved to MongoDB with ID:", result.insertedId);
    res.status(200).json({
      message: 'Shopper registered and saved to MongoDB',
      shopperId: result.insertedId
    });
  } catch (error) {
    console.error("Error saving shopper to MongoDB:", error);
    res.status(500).json({ message: 'Failed to save shopper to MongoDB' });
  }
});

// ----------------------------------------------------------------------------
// Shipping route
// Contributor: Zuhan Kabeer
// ----------------------------------------------------------------------------

// POST /api/shipping — shipping.html posts address and delivery info here
app.post('/api/shipping', async (req, res) => {
  const shippingData = req.body;
  console.log('Received shipping data:', JSON.stringify(shippingData, null, 2));

  try {
    const database = client.db("team3DB");
    const collection = database.collection("shipping");
    const result = await collection.insertOne(shippingData);
    console.log("Shipping info saved to MongoDB with ID:", result.insertedId);
    res.status(200).json({
      message: 'Shipping info received and saved to MongoDB',
      shippingId: result.insertedId
    });
  } catch (error) {
    console.error("Error saving shipping info to MongoDB:", error);
    res.status(500).json({ message: 'Failed to save shipping info to MongoDB' });
  }
});

// ----------------------------------------------------------------------------
// Returns route
// Contributor: Zuhan Kabeer
// ----------------------------------------------------------------------------

// POST /api/return — handles return requests
app.post('/api/return', async (req, res) => {
  const returnData = req.body;
  console.log('Received return order data:', JSON.stringify(returnData, null, 2));

  try {
    const database = client.db("team3DB");
    const collection = database.collection("returns");
    const result = await collection.insertOne(returnData);
    console.log("Return order saved to MongoDB with ID:", result.insertedId);
    res.status(200).json({
      message: 'Return order received and saved to MongoDB',
      returnId: result.insertedId
    });
  } catch (error) {
    console.error("Error saving return order to MongoDB:", error);
    res.status(500).json({ message: 'Failed to save return order to MongoDB' });
  }
});

// ----------------------------------------------------------------------------
// Start server
// Contributor: Moussa Toure
// ----------------------------------------------------------------------------

const server = https.createServer(options, app);

try {
  server.listen(port, () => {
    console.log(`Secure server is running on ${ipAddress}:${port}`);
  });
} catch (error) {
  console.error("Error starting server:", error);
}
