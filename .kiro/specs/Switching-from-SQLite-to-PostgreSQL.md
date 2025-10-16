# 🧭 Documentation: Migrating from SQLite to PostgreSQL in Node.js

### Purpose
This document explains how to replace SQLite with PostgreSQL in your Node.js + Express backend.  
PostgreSQL is a more powerful, scalable database suitable for corporate systems and multi-user environments.

---

## 🚀 1. Why We’re Switching
SQLite stores data in a single file (`database.sqlite`), which is great for testing but not for production use.

PostgreSQL, on the other hand:
- Supports **many simultaneous users**
- Runs on **a dedicated database server**
- Provides **better performance**, **security**, and **reliability**
- Works easily with cloud hosting (Render, Railway, VPS, etc.)

---

## ⚙️ 2. Install PostgreSQL Dependencies

In your project folder, open the terminal in **Kiro Editor** and run:

```bash
npm install pg dotenv
```

- `pg` → PostgreSQL driver for Node.js  
- `dotenv` → Helps manage environment variables (for storing passwords securely)

---

## 🧩 3. Create a PostgreSQL Database

### Option 1: Cloud Database (Recommended)
Use a free managed PostgreSQL instance on:
- [Render.com](https://render.com)
- [Railway.app](https://railway.app)

They’ll provide a **connection string** like this:
```
postgresql://username:password@hostname:5432/databasename
```

### Option 2: Local PostgreSQL (Testing)
If you want to test locally, install PostgreSQL:
- [Download for Windows](https://www.postgresql.org/download/)
- Create a database using pgAdmin or command line:
  ```bash
  createdb mydatabase
  ```

---

## 🔑 4. Configure Environment Variables

Create a new file named `.env` in your project root and add this line:
```
DATABASE_URL=postgresql://username:password@hostname:5432/databasename
```

*(Replace with your actual credentials.)*

This keeps your password secret instead of hardcoding it in your JavaScript files.

---

## 🧠 5. Update Your Database Connection Code

### Before (SQLite example)
```js
const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./database.sqlite');

db.all("SELECT * FROM users", [], (err, rows) => {
  if (err) throw err;
  console.log(rows);
});
```

### After (PostgreSQL example)
```js
require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false } // required on some cloud hosts
});

// Example query
pool.query('SELECT * FROM users', (err, res) => {
  if (err) throw err;
  console.log(res.rows);
  pool.end();
});
```

### For Express routes:
Example route using PostgreSQL:
```js
app.get('/api/users', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM users');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).send('Database error');
  }
});
```

---

## 🧱 6. Replace SQLite Queries with PostgreSQL

Anywhere you see:
```js
db.run(...)
db.get(...)
db.all(...)
```

Replace them with:
```js
await pool.query(...)
```

Example:
```js
// Insert
await pool.query('INSERT INTO products (name, price) VALUES ($1, $2)', [name, price]);

// Select
const result = await pool.query('SELECT * FROM products');
console.log(result.rows);
```

> **Tip:** PostgreSQL uses `$1, $2, $3` placeholders instead of `?` (like in SQLite).

---

## 🔁 7. Migrating Old Data (Optional)

If you have existing data in SQLite and want to move it to PostgreSQL:

1. Install converter:
   ```bash
   npm install -g sqlite-to-postgres
   ```

2. Run the migration:
   ```bash
   sqlite-to-postgres --sqlite database.sqlite --pg postgres://username:password@hostname:5432/databasename
   ```

---

## 🧪 8. Test the Connection

Run your server:
```bash
node index.js
```

If it connects successfully, you’ll see:
```
Server running on port 3000
Connected to PostgreSQL database
```

---

## 🧰 9. Deployment Preparation

When hosting (Render, Railway, or VPS):
1. Make sure `.env` file is configured on the hosting platform.
2. Ensure your code listens on a **dynamic port**:
   ```js
   const PORT = process.env.PORT || 3000;
   app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
   ```
3. Enable SSL for secure connections.
4. Backup your database regularly.

---

## ✅ 10. Summary

| Task | Command / Action |
|------|------------------|
| Install PostgreSQL driver | `npm install pg` |
| Install dotenv | `npm install dotenv` |
| Create `.env` | `DATABASE_URL=...` |
| Connect in code | `const { Pool } = require('pg')` |
| Query database | `pool.query('SELECT * FROM table')` |
| Run app | `node index.js` |
| (Optional) Migrate old data | `sqlite-to-postgres --sqlite ... --pg ...` |

---

## 🧑‍💻 Example Folder Structure

```
project/
├── index.js
├── package.json
├── .env
├── database.sqlite  (old)
├── public/
├── routes/
└── views/
```

---

## 💡 Final Notes
- Keep `.env` and credentials private.
- Test locally before deploying.
- PostgreSQL can handle thousands of users safely.
- When you host on Render or Railway, use their built-in PostgreSQL add-ons.
