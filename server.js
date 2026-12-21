const express = require('express');
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'db.json');

// Увеличенный лимит нужен для загрузки герба и фото новостей в base64
app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Если в Render указан DATABASE_URL — используем PostgreSQL, иначе файл db.json
const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false }
    })
  : null;

async function initDB() {
  if (pool) {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS gov_state (
        id INTEGER PRIMARY KEY,
        data JSONB NOT NULL
      );
    `);
    console.log('Подключена база данных PostgreSQL');
  } else {
    console.log('DATABASE_URL не задан — используется временный файл db.json');
  }
}

// Получить общую базу сайта
app.get('/api/db', async (req, res) => {
  try {
    if (pool) {
      const result = await pool.query('SELECT data FROM gov_state WHERE id = 1');
      return res.json(result.rows[0]?.data || null);
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      return res.json(JSON.parse(raw));
    }
    res.json(null);
  } catch (err) {
    console.error('Ошибка чтения БД:', err);
    res.status(500).json({ error: 'Ошибка чтения базы данных' });
  }
});

// Сохранить общую базу сайта
app.post('/api/db', async (req, res) => {
  try {
    const data = req.body;
    if (pool) {
      await pool.query(
        `INSERT INTO gov_state (id, data)
         VALUES (1, $1)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
        [data]
      );
    } else {
      fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Ошибка записи БД:', err);
    res.status(500).json({ error: 'Ошибка сохранения базы данных' });
  }
});

initDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Портал Красноземска запущен на порту ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Не удалось запустить сервер:', err);
    process.exit(1);
  });
