const express = require("express");
const mysql = require("mysql2/promise");

// All database settings come from environment variables, so the same code
// works with the local MySQL container and with RDS.
const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, DB_SSL } = process.env;

const pool = mysql.createPool({
  host: DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  connectionLimit: 5,
  // "Amazon RDS" is a mysql2 preset containing Amazon's RDS certificates
  ssl: DB_SSL === "true" ? "Amazon RDS" : undefined,
});

const app = express();
app.use(express.json());

app.get("/api/health", async (req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", database: DB_HOST });
});

app.get("/api/notes", async (req, res) => {
  const [rows] = await pool.query("SELECT id, text FROM notes ORDER BY id DESC");
  res.json(rows);
});

app.post("/api/notes", async (req, res) => {
  const text = String(req.body?.text ?? "").trim();
  if (!text || text.length > 255) {
    return res.status(400).json({ error: "text must be 1 to 255 characters" });
  }
  // The ? placeholder prevents SQL injection
  const [result] = await pool.execute("INSERT INTO notes (text) VALUES (?)", [text]);
  res.status(201).json({ id: result.insertId, text });
});

app.delete("/api/notes/:id", async (req, res) => {
  await pool.execute("DELETE FROM notes WHERE id = ?", [req.params.id]);
  res.status(204).end();
});

// Log the real error, but do not send its details to the browser
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: "Request failed" });
});

// The database may start more slowly than the API, so keep trying
async function start() {
  for (;;) {
    try {
      await pool.query(`CREATE TABLE IF NOT EXISTS notes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        text VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`);
      break;
    } catch (err) {
      console.error(`Database not ready (${err.code}): ${err.message}. Retrying in 5s`);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
  console.log(`Connected to database at ${DB_HOST}`);
  app.listen(3000, () => console.log("API listening on port 3000"));
}

process.on("SIGTERM", () => process.exit(0));
start();
