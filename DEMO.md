# Team 3 — Storefront Demo Guide

## 1. Put the files on the class server

| File | Where it goes on `i4-cs-ist256` |
|---|---|
| `nodeMongo.js` | `/data/websites/ist256-afk6019/team03/` (the folder with `node_modules`) |
| `index.html`, `product.html`, `shipping.html`, `shoppingcart.html`, `signup.html`, `style.css`, `images/` | `/data/websites/ist256-afk6019/team03/Soofs-Wear-Apparel/` |

Easiest way: `cd Soofs-Wear-Apparel && git pull && cp nodeMongo.js ..`

If `tripleMongo.js` is still running, stop it with **Ctrl+C** first (both use port 3003).
You must be on campus or on the Penn State VPN for the pages to reach the server.

**Start with clean data** (old test accounts have plain-text passwords and cannot log in):

```bash
mongosh "mongodb://team3:team3@localhost:27017/team3DB"
db.shoppers.deleteMany({}); db.carts.deleteMany({}); db.orders.deleteMany({}); db.returns.deleteMany({}); db.products.deleteMany({})
```

## 2. Start the API (terminal 1)

```bash
cd /data/websites/ist256-afk6019/team03
node nodeMongo.js
```

Expected:
```
Secure server is running on 130.203.136.203:3003
Connected to MongoDB
Starter products: 8 added, 0 already in the database
```

Keep this terminal visible during the video. Every action prints the request, the
JSON, and the MongoDB `_id` here.

## 3. Show the database (terminal 2)

```bash
mongosh "mongodb://team3:team3@localhost:27017/team3DB"
db.products.find()
db.shoppers.find()
db.carts.find()
db.orders.find()
db.returns.find()
```

## 4. How the store works

| Page | What it does |
|---|---|
| `index.html` | Store: browse products (loaded from MongoDB), About, Contact, **Add to Cart**. No account needed. |
| `shoppingcart.html` | Cart: quantities, remove, **Proceed to Checkout**. Guests are sent to sign up first, then back here. While logged in, the cart is saved to `carts` (created, updated on every change, deleted when emptied). |
| `signup.html` | Logged out: **Sign Up** (saves to `shoppers`; the `_id` is the customer ID) and **Log In**. Logged in: **My Account**: profile, update email/password, order history, **Returns** (submit, edit, cancel), delete account, log out. |
| `shipping.html` | Checkout: shipping form + order summary. **Place Order** saves to `orders` and shows the **receipt** on the same page (`shipping.html?order=SWA-1001`). |
| `product.html` | Store Admin (footer link): full CRUD on `products`. |

## 5. Video script (about 7 minutes)

| # | Presenter | Do this | Show (CRUD) |
|---|---|---|---|
| 1 | Moussa | Start `nodeMongo.js`; `db.products.find()` | Server connected; 8 starter products |
| 2 | Sufyan | Home: scroll Shop, About, Contact; Add to Cart on Denim Jacket ×2 and Crew Socks | **Read** products |
| 3 | Zuhan | Cart: change a quantity, Proceed to Checkout | Sent to Sign Up / Log In |
| 4 | Zuhan | Sign up `jdoe` / `jdoe@psu.edu` / `secret1` | **Create** shopper; customer ID on the page; back on the cart; `db.shoppers.find()` (password hashed) |
| 5 | Moussa | `db.carts.find()`; change a quantity on the cart | **Create**, **Update** cart (terminal: `saved with _id`, then `matched: 1, modified: 1`) |
| 6 | Moussa | Proceed to Checkout, fill shipping, Ground (free over $75), Place Order | **Create** order; receipt SWA-1001; `db.orders.find()`; cart **Deleted** |
| 7 | Zuhan | My Account: change email → Save Changes; View receipt | **Read**, **Update** shopper |
| 8 | Zuhan | Return items on SWA-1001 → Denim Jacket, qty 1, Wrong size → Submit; Edit → qty 2 → Update; submit a socks return → Cancel Return | **Create**, **Read**, **Update**, **Delete** return; `db.returns.find()` |
| 9 | Moussa | Log Out; log in (wrong password first); open the cart | Login check; saved cart **Read** back |
| 10 | Sufyan | Store Admin: Save `BEANIE-001` → Search → change price → Update → View All → check Home → Delete | **Create**, **Read**, **Update**, **Delete** product |
| 11 | Zuhan | My Account → Delete My Account | **Delete** shopper; `db.shoppers.find()`; orders and returns stay |

## 6. API reference

`:id` is the collection's key or the MongoDB `_id`.

| Collection | Key | Example |
|---|---|---|
| `products` | `productId` | `PUT /api/products/HOODIE-001` |
| `shoppers` | `username` | `GET /api/shoppers/jdoe` (password is never returned) |
| `carts` | `shopperId` (the shopper's `_id`) | `DELETE /api/carts/<shopper _id>` |
| `orders` | `orderNumber` | `GET /api/orders/SWA-1001`, `GET /api/orders?shopperId=<shopper _id>` |
| `returns` | `returnId` | `PUT /api/returns/RET-1001`, `GET /api/returns?shopperId=<shopper _id>` |

Every collection has `POST /api/<name>`, `GET /api/<name>`, `GET /api/<name>/:id`,
`PUT /api/<name>/:id` (changes only the fields sent), and `DELETE /api/<name>/:id`.
`POST /api/login` checks a username and password.

## 7. Test plan

`Team3_Storefront_Test_Plan.xlsx` has 55 cases, grouped by Shopper, Products, Shopping Cart,
Returns, and End-to-End. Fill in the yellow columns (Test Date, Result, Comments, Bug Fixed
Date) while you run them on the class server. The Summary tab counts passes and fails
automatically.
