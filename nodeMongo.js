// =============================================================================
// Soofs Wear Apparel — Node.js / Express / MongoDB REST API
// Team 3
//
// Contributors:
//   Moussa Toure  — Server setup, HTTPS, MongoDB connection, CRUD routes,
//                   sign-in, orders
//   Sufyan Khan   — Products and Shopping Cart collections, starter catalog
//   Zuhan Kabeer  — Shoppers and Returns collections, shipping validation
//
// Each collection has the same CRUD routes:
//   POST   /api/<collection>        Create
//   GET    /api/<collection>        Read all
//   GET    /api/<collection>/:id    Read one
//   PUT    /api/<collection>/:id    Update
//   DELETE /api/<collection>/:id    Delete
// :id is the collection's key (for example /api/products/HOODIE-001)
// or the MongoDB _id.
//
// Other routes:
//   POST /api/login            Check a username and password
// =============================================================================

const express = require('express');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { MongoClient, ObjectId } = require('mongodb');

const app = express();
app.use(express.json());

// ── Server configuration ── Contributor: Moussa Toure ─────────────────────────
const port = 3003;
const ipAddress = '130.203.136.203';

const options = {
  key:  fs.readFileSync('/data/ist256-fa26.key'),
  cert: fs.readFileSync('/data/ist256-fa26.cert'),
};

// CORS — let the storefront pages call the API
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// ── Storefront pages ── Contributor: Moussa Toure ────────────────────────────
// Serve the HTML/CSS/JS from this server so the pages and the API share one
// address: https://ist256.up.ist.psu.edu:3003/index.html
// (my.up.ist.psu.edu blocks pages from calling any other server.)
// The pages live in the repo folder next to this file; files that are not part
// of the store (server scripts, notes, the test plan, node_modules) are hidden.
// Look for index.html in the repo folder (either spelling), then next to this file.
const storeFolder = ['Soofs-Wear-Apparel', 'soofs-wear-apparel', '.']
  .map((folder) => path.resolve(__dirname, folder))
  .find((folder) => fs.existsSync(path.join(folder, 'index.html')));
if (storeFolder) {
  console.log(`Serving storefront pages from ${storeFolder}`);
} else {
  console.log(`Storefront pages not found: put index.html next to ${__filename} or in ${__dirname}/Soofs-Wear-Apparel`);
}
app.use((req, res, next) => {
  if (/^\/([^/]+\.js|[^/]+\.md|[^/]+\.xlsx|package(-lock)?\.json|node_modules(\/.*)?)$/i.test(req.path)) return res.sendStatus(404);
  next();
});
if (storeFolder) app.use(express.static(storeFolder));

// Invalid JSON in a request body
app.use((err, req, res, next) => {
  console.log(`${req.method} ${req.originalUrl}: invalid JSON`);
  res.status(400).json({ error: 'The request was not valid JSON.' });
});

// ── MongoDB connection ── Contributor: Moussa Toure ───────────────────────────
const uri = 'mongodb://team3:team3@localhost:27017';
const client = new MongoClient(uri);
const db = client.db('team3DB');

// An error with a message that is safe to show to the shopper
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const roundMoney = (amount) => Math.round(amount * 100) / 100;

// ── Passwords ── Contributor: Moussa Toure ────────────────────────────────────
// Passwords are stored as "salt:hash" (scrypt), never as plain text.
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function passwordMatches(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const attempt = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return attempt.length === expected.length && crypto.timingSafeEqual(attempt, expected);
}

// ── Shoppers ── Contributor: Zuhan Kabeer ─────────────────────────────────────
async function prepareShopper(doc) {
  if (doc.username !== undefined) {
    doc.username = String(doc.username).trim();
    if (doc.username === '') throw new ApiError(400, 'Username is required.');
  }
  if (doc.email !== undefined) {
    doc.email = String(doc.email).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(doc.email)) {
      throw new ApiError(400, 'Please enter a valid email such as joe@gmail.com.');
    }
  }
  if (doc.password !== undefined) {
    if (String(doc.password).length < 6) {
      throw new ApiError(400, 'Password must be at least 6 characters.');
    }
    doc.password = hashPassword(String(doc.password));
  }
  delete doc.confirmPassword;
  return doc;
}

// ── Shipping and orders ── Contributors: Zuhan Kabeer, Moussa Toure ───────────
// Same prices as the checkout page (shipping.html)
const shippingRates = { Ground: 5.99, '2nd Day': 12.99, Overnight: 24.99 };
const freeGroundShippingOver = 75;
const carriers = ['FedEx', 'UPS', 'DHL'];

function shippingCost(method, subtotal) {
  if (method === 'Ground' && subtotal >= freeGroundShippingOver) return 0;
  return shippingRates[method];
}

function validateShipping(shipping) {
  const s = shipping || {};
  const text = (value) => String(value || '').trim();
  if (text(s.fullName) === '' || text(s.address) === '' || text(s.city) === ''
      || !/^[A-Za-z]{2}$/.test(text(s.state)) || !/^\d{5}(-\d{4})?$/.test(text(s.zip))
      || !carriers.includes(s.carrierName) || shippingRates[s.shippingMethod] === undefined) {
    throw new ApiError(400, 'Please complete every shipping field.');
  }
  return {
    fullName: text(s.fullName),
    address: text(s.address),
    city: text(s.city),
    state: text(s.state).toUpperCase(),
    zip: text(s.zip),
    carrierName: s.carrierName,
    shippingMethod: s.shippingMethod,
  };
}

// Next free number such as SWA-1001 (orders) or RET-1001 (returns)
async function nextNumber(collectionName, field, prefix) {
  const collection = db.collection(collectionName);
  let number = 1001 + await collection.countDocuments();
  while (await collection.findOne({ [field]: `${prefix}-${number}` })) number++;
  return `${prefix}-${number}`;
}

// The browser sends product IDs and quantities. Prices, names, and totals
// come from the products collection so they cannot be changed by the page.
async function prepareOrder(doc) {
  const shopper = ObjectId.isValid(String(doc.shopperId))
    && await db.collection('shoppers').findOne({ _id: new ObjectId(String(doc.shopperId)) });
  if (!shopper) throw new ApiError(400, 'Please log in again before placing your order.');

  if (!Array.isArray(doc.items) || doc.items.length === 0) {
    throw new ApiError(400, 'Your cart is empty.');
  }

  const items = [];
  for (const item of doc.items) {
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new ApiError(400, 'Each quantity must be a whole number from 1 to 99.');
    }
    const product = await db.collection('products').findOne({ productId: String(item.productId) });
    if (!product) throw new ApiError(400, `"${item.productName || item.productId}" is no longer available.`);
    items.push({
      productId: product.productId,
      productName: product.productDesc,
      price: product.productPrice,
      quantity,
      lineTotal: roundMoney(product.productPrice * quantity),
    });
  }

  const shipping = validateShipping(doc.shipping);
  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0));
  const cost = shippingCost(shipping.shippingMethod, subtotal);

  return {
    orderNumber: await nextNumber('orders', 'orderNumber', 'SWA'),
    shopperId: String(shopper._id),
    username: shopper.username,
    email: shopper.email,
    items,
    shipping,
    subtotal,
    shippingCost: cost,
    total: roundMoney(subtotal + cost),
    status: 'Placed',
  };
}

// ── Returns ── Contributors: Zuhan Kabeer, Moussa Toure ───────────────────────
// A return is for one item from one of the shopper's orders.
const returnReasons = ['Wrong size', 'Damaged or defective', 'Not as described', 'Changed my mind'];

async function prepareReturn(doc) {
  const order = await db.collection('orders').findOne({ orderNumber: String(doc.orderNumber) });
  if (!order || order.shopperId !== String(doc.shopperId)) {
    throw new ApiError(400, `Order "${doc.orderNumber}" was not found on your account.`);
  }

  const item = order.items.find((orderItem) => orderItem.productId === String(doc.productId));
  if (!item) throw new ApiError(400, 'That item is not part of this order.');

  const quantity = Number(doc.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > item.quantity) {
    throw new ApiError(400, `Quantity must be from 1 to ${item.quantity}.`);
  }
  if (!returnReasons.includes(doc.reason)) throw new ApiError(400, 'Please choose a reason for the return.');

  return {
    returnId: await nextNumber('returns', 'returnId', 'RET'),
    orderNumber: order.orderNumber,
    shopperId: order.shopperId,
    username: order.username,
    productId: item.productId,
    productName: item.productName,
    quantity,
    reason: doc.reason,
    comments: String(doc.comments || '').trim(),
    refundAmount: roundMoney(item.price * quantity),
    status: 'Requested',
  };
}

// ── Collections ───────────────────────────────────────────────────────────────
// key:      field used to look a document up
// label:    name used in messages shown to the shopper
// required: fields a new document must have
// hide:     fields never sent back to the browser
// prepare:  checks and fills in a document before it is saved
// filterBy: fields that GET /api/<collection>?field=value can filter on
const collections = {
  shoppers: { key: 'username',        label: 'Account',        required: ['username', 'email', 'password'],
              hide: ['password'], prepare: prepareShopper },                                                   // Zuhan Kabeer
  products: { key: 'productId',       label: 'Product',        required: ['productId', 'productDesc', 'productPrice'] }, // Sufyan Khan
  carts:    { key: 'shopperId',       label: 'Saved cart for', required: ['shopperId', 'items'] },               // Sufyan Khan
  orders:   { key: 'orderNumber',     label: 'Order',          required: ['shopperId', 'items', 'shipping'],
              prepareCreate: prepareOrder, filterBy: ['shopperId'] },                                          // Moussa Toure
  returns:  { key: 'returnId',        label: 'Return',         required: ['orderNumber', 'shopperId', 'productId', 'quantity', 'reason'],
              prepareCreate: prepareReturn, filterBy: ['shopperId'] },                                         // Zuhan Kabeer
};

const pretty = (value) => JSON.stringify(value, (key, v) => (key === 'password' ? '********' : v), 2);

// ── Starter catalog ── Contributor: Sufyan Khan ──────────────────────────────
// The store page lists the products collection. When the server starts, any of
// these products that are missing (matched by productId) are added. Products
// created on the Product Management page are never changed by this.
const starterProducts = [
  { productId: 'TSHIRT-001',  productDesc: 'Classic T-Shirt',  productDetails: 'A comfortable everyday t-shirt with a clean, modern design.', productCategory: "Men's Clothing",   productUOM: 'Piece', productPrice: 15, productImage: 'images/tshirt.jpeg' },
  { productId: 'HOODIE-001',  productDesc: 'Essential Hoodie', productDetails: 'A soft and stylish hoodie perfect for casual everyday outfits.', productCategory: "Men's Clothing",   productUOM: 'Piece', productPrice: 30, productImage: 'images/hoodie.jpeg' },
  { productId: 'JOGGERS-001', productDesc: 'Classic Joggers',  productDetails: 'Comfortable and versatile joggers designed for any casual look.', productCategory: "Men's Clothing",   productUOM: 'Piece', productPrice: 25, productImage: 'images/joggers.jpeg' },
  { productId: 'JACKET-001',  productDesc: 'Denim Jacket',     productDetails: 'A light-wash denim jacket that layers over anything.',            productCategory: "Women's Clothing", productUOM: 'Piece', productPrice: 55, productImage: 'images/denim-jacket.jpg' },
  { productId: 'FLANNEL-001', productDesc: 'Flannel Shirt',    productDetails: 'A soft plaid flannel button-up for cool days.',                   productCategory: "Men's Clothing",   productUOM: 'Piece', productPrice: 35, productImage: 'images/flannel-shirt.jpg' },
  { productId: 'CARGO-001',   productDesc: 'Cargo Pants',      productDetails: 'Relaxed-fit cargo pants with roomy side pockets.',                productCategory: "Men's Clothing",   productUOM: 'Piece', productPrice: 40, productImage: 'images/cargo-pants.jpg' },
  { productId: 'SNEAKER-001', productDesc: 'Canvas Sneakers',  productDetails: 'Low-top canvas sneakers that go with every outfit.',               productCategory: 'Accessories',      productUOM: 'Pair',  productPrice: 60, productImage: 'images/canvas-sneakers.jpg' },
  { productId: 'SOCKS-001',   productDesc: 'Crew Socks',       productDetails: 'Soft cotton crew socks for everyday comfort.',                    productCategory: 'Accessories',      productUOM: 'Pair',  productPrice: 12, productImage: 'images/crew-socks.jpg' },
];

async function addStarterProducts() {
  let added = 0;
  for (const product of starterProducts) {
    const result = await db.collection('products').updateOne(
      { productId: product.productId },
      { $setOnInsert: { ...product, createdAt: new Date() } },
      { upsert: true }
    );
    added += result.upsertedCount;
  }
  console.log(`Starter products: ${added} added, ${starterProducts.length - added} already in the database`);
}

client.connect()
  .then(() => {
    console.log('Connected to MongoDB');
    return addStarterProducts();
  })
  .catch((error) => console.error('Error connecting to MongoDB:', error));

function sendError(res, error, action) {
  if (error instanceof ApiError) return res.status(error.status).json({ error: error.message });
  console.error(`Error ${action}:`, error);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
}

// ── CRUD routes ── Contributor: Moussa Toure ──────────────────────────────────
for (const [name, config] of Object.entries(collections)) {
  const { key, label, required, hide = [], prepare, prepareCreate, filterBy = [] } = config;
  const collection = db.collection(name);

  // Remove hidden fields (such as passwords) before a document leaves the server
  const clean = (doc) => {
    if (!doc) return doc;
    const copy = { ...doc };
    for (const field of hide) delete copy[field];
    return copy;
  };

  const findById = (id) => {
    if (ObjectId.isValid(id) && String(new ObjectId(id)) === id) {
      return collection.findOne({ $or: [{ _id: new ObjectId(id) }, { [key]: id }] });
    }
    return collection.findOne({ [key]: id });
  };

  // CREATE
  app.post(`/api/${name}`, async (req, res) => {
    console.log(`POST ${req.originalUrl}: ${pretty(req.body)}`);
    try {
      let doc = req.body;
      const missing = required.filter((field) => doc[field] === undefined || doc[field] === '');
      if (missing.length > 0) {
        return res.status(400).json({ error: `Missing required field(s): ${missing.join(', ')}` });
      }
      if (prepareCreate) doc = await prepareCreate(doc);
      if (prepare) doc = await prepare(doc);
      if (await collection.findOne({ [key]: doc[key] })) {
        console.log(`${name} document not saved: ${key} "${doc[key]}" already exists`);
        return res.status(409).json({ error: `${label} "${doc[key]}" already exists.` });
      }

      doc.createdAt = new Date();
      const result = await collection.insertOne(doc);
      console.log(`${name} document saved with _id:`, result.insertedId);
      if (prepareCreate) console.log(pretty(doc));
      res.status(201).json(clean(doc));
    } catch (error) {
      sendError(res, error, `saving ${name} document`);
    }
  });

  // READ ALL (optionally filtered, for example /api/orders?shopperId=...)
  app.get(`/api/${name}`, async (req, res) => {
    try {
      const filter = {};
      for (const field of filterBy) {
        if (typeof req.query[field] === 'string') filter[field] = req.query[field];
      }
      const docs = await collection.find(filter).toArray();
      console.log(`GET ${req.originalUrl}: ${docs.length} ${name} document(s) found`);
      res.json(docs.map(clean));
    } catch (error) {
      sendError(res, error, `reading ${name}`);
    }
  });

  // READ ONE
  app.get(`/api/${name}/:id`, async (req, res) => {
    try {
      const doc = await findById(req.params.id);
      if (!doc) {
        console.log(`GET ${req.originalUrl}: not found`);
        return res.status(404).json({ error: `${label} "${req.params.id}" was not found.` });
      }
      console.log(`GET ${req.originalUrl}: ${pretty(doc)}`);
      res.json(clean(doc));
    } catch (error) {
      sendError(res, error, `reading ${name} document`);
    }
  });

  // UPDATE — only the fields sent are changed
  app.put(`/api/${name}/:id`, async (req, res) => {
    console.log(`PUT ${req.originalUrl}: ${pretty(req.body)}`);
    try {
      const existing = await findById(req.params.id);
      if (!existing) {
        return res.status(404).json({ error: `${label} "${req.params.id}" was not found.` });
      }

      let changes = req.body;
      delete changes._id;
      delete changes.createdAt;
      if (prepare) changes = await prepare(changes);

      // Renaming the key must not collide with another document
      if (changes[key] !== undefined && changes[key] !== existing[key]
          && await collection.findOne({ [key]: changes[key] })) {
        return res.status(409).json({ error: `${label} "${changes[key]}" already exists.` });
      }

      changes.updatedAt = new Date();
      const result = await collection.updateOne({ _id: existing._id }, { $set: changes });
      const updated = await collection.findOne({ _id: existing._id });
      console.log(`${name} document updated with _id:`, existing._id,
        `(matched: ${result.matchedCount}, modified: ${result.modifiedCount})`);
      console.log(pretty(updated));
      res.json(clean(updated));
    } catch (error) {
      sendError(res, error, `updating ${name} document`);
    }
  });

  // DELETE
  app.delete(`/api/${name}/:id`, async (req, res) => {
    console.log(`DELETE ${req.originalUrl}`);
    try {
      const existing = await findById(req.params.id);
      if (!existing) {
        return res.status(404).json({ error: `${label} "${req.params.id}" was not found.` });
      }

      const result = await collection.deleteOne({ _id: existing._id });
      console.log(`${name} document deleted with _id:`, existing._id, `(deletedCount: ${result.deletedCount})`);
      res.json(clean(existing));
    } catch (error) {
      sendError(res, error, `deleting ${name} document`);
    }
  });
}

// ── Log in ── Contributor: Moussa Toure ───────────────────────────────────────
app.post('/api/login', async (req, res) => {
  const username = String((req.body && req.body.username) || '').trim();
  try {
    const shopper = await db.collection('shoppers').findOne({ username });
    if (!shopper || !passwordMatches(req.body.password, shopper.password)) {
      console.log(`POST /api/login: failed for "${username}"`);
      return res.status(401).json({ error: 'Incorrect username or password.' });
    }
    console.log(`POST /api/login: ${username} logged in (_id: ${shopper._id})`);
    const { password, ...safeShopper } = shopper;
    res.json(safeShopper);
  } catch (error) {
    sendError(res, error, 'logging in');
  }
});

// ── Start server ── Contributor: Moussa Toure ─────────────────────────────────
https.createServer(options, app).listen(port, () => {
  console.log(`Secure server is running on ${ipAddress}:${port}`);
});
