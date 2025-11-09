const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');

const app = express();
const PORT = 3000;
const upload = multer({ dest: 'uploads/' }); // for file uploads

// ---------------- MIDDLEWARE ----------------
app.use(bodyParser.json());
app.use(cors());
app.use(express.static('public')); // serve your front-end files

// ---------------- DATABASE ----------------
const db = new sqlite3.Database('./12digits.db', (err) => {
  if (err) console.error(err.message);
  else console.log('Connected to 12digits database.');
});

// Create tables if not exists
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS investments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    amount REAL NOT NULL,
    date TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS lessons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    date TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
});

// ---------------- ROUTES ----------------

// Get all investments
app.get('/investments', (req, res) => {
  db.all('SELECT * FROM investments ORDER BY date DESC', [], (err, rows) => {
    if (err) res.status(500).json({ error: err.message });
    else res.json(rows);
  });
});

// Add new investment
app.post('/investments', (req, res) => {
  const { name, amount } = req.body;
  db.run(
    'INSERT INTO investments (name, amount) VALUES (?, ?)',
    [name, amount],
    function(err) {
      if (err) res.status(500).json({ error: err.message });
      else res.json({ id: this.lastID, name, amount });
    }
  );
});

// Get all lessons
app.get('/lessons', (req, res) => {
  db.all('SELECT * FROM lessons ORDER BY date DESC', [], (err, rows) => {
    if (err) res.status(500).json({ error: err.message });
    else res.json(rows);
  });
});

// Add new lesson
app.post('/lessons', (req, res) => {
  const { title, content } = req.body;
  db.run(
    'INSERT INTO lessons (title, content) VALUES (?, ?)',
    [title, content],
    function(err) {
      if (err) res.status(500).json({ error: err.message });
      else res.json({ id: this.lastID, title, content });
    }
  );
});

// ---------------- EXPORT ROUTES ----------------

// Export investments as JSON
app.get('/export/investments', (req, res) => {
  db.all('SELECT * FROM investments ORDER BY date DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.setHeader('Content-Disposition', 'attachment; filename=investments.json');
    res.json(rows);
  });
});

// Export lessons as JSON
app.get('/export/lessons', (req, res) => {
  db.all('SELECT * FROM lessons ORDER BY date DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.setHeader('Content-Disposition', 'attachment; filename=lessons.json');
    res.json(rows);
  });
});

// ---------------- IMPORT ROUTES ----------------

// Import investments from JSON
app.post('/import/investments', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const data = JSON.parse(fs.readFileSync(req.file.path, 'utf8'));

  const stmt = db.prepare('INSERT INTO investments (name, amount, date) VALUES (?, ?, ?)');
  data.forEach(inv => {
    stmt.run(inv.name, inv.amount, inv.date || new Date().toISOString());
  });
  stmt.finalize();
  fs.unlinkSync(req.file.path); // remove uploaded file
  res.json({ success: true, imported: data.length });
});

// Import lessons from JSON
app.post('/import/lessons', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const data = JSON.parse(fs.readFileSync(req.file.path, 'utf8'));

  const stmt = db.prepare('INSERT INTO lessons (title, content, date) VALUES (?, ?, ?)');
  data.forEach(lesson => {
    stmt.run(lesson.title, lesson.content, lesson.date || new Date().toISOString());
  });
  stmt.finalize();
  fs.unlinkSync(req.file.path); // remove uploaded file
  res.json({ success: true, imported: data.length });
});

// ---------------- START SERVER ----------------
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
