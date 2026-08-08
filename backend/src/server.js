const express = require('express');
const cors = require('cors');
const { UAParser } = require('ua-parser-js');
const db = require('./db');
const { encode } = require('./shortCode');
const { rateLimit } = require('./rateLimiter');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 4000;

// Two separate limiters with different budgets:
// - creating links is "expensive" (writes + is the abuse vector spammers want)
// - following a redirect should feel free, but still capped against bots
const createLimiter = rateLimit({ capacity: 10, refillRatePerSec: 10 / 60 }); // 10 burst, 10/min sustained
const redirectLimiter = rateLimit({ capacity: 60, refillRatePerSec: 1 }); // 60 burst, 1/sec sustained

const isValidUrl = (str) => {
  try {
    const u = new URL(str);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};

// --- Create a short link ---------------------------------------------
app.post('/api/links', createLimiter, (req, res) => {
  const { longUrl } = req.body;

  if (!longUrl || !isValidUrl(longUrl)) {
    return res.status(400).json({ error: 'Provide a valid http(s) URL.' });
  }

  const insert = db.prepare(
    'INSERT INTO links (code, long_url, created_at) VALUES (?, ?, ?)'
  );

  // Insert a placeholder code first to reserve the auto-increment id,
  // then overwrite it with the base62 encoding of that id.
  const now = Date.now();
  const tx = db.transaction(() => {
    const info = insert.run('_', longUrl, now);
    const code = encode(info.lastInsertRowid);
    db.prepare('UPDATE links SET code = ? WHERE id = ?').run(code, info.lastInsertRowid);
    return code;
  });

  const code = tx();
  res.status(201).json({ code, shortUrl: `${req.protocol}://${req.get('host')}/${code}`, longUrl });
});

// --- List all links with click counts ---------------------------------
app.get('/api/links', (req, res) => {
  const rows = db
    .prepare(
      `SELECT l.id, l.code, l.long_url as longUrl, l.created_at as createdAt,
              COUNT(c.id) as clicks
       FROM links l
       LEFT JOIN clicks c ON c.link_id = l.id
       GROUP BY l.id
       ORDER BY l.created_at DESC`
    )
    .all();
  res.json(rows);
});

// --- Analytics for one link --------------------------------------------
app.get('/api/links/:code/analytics', (req, res) => {
  const link = db.prepare('SELECT * FROM links WHERE code = ?').get(req.params.code);
  if (!link) return res.status(404).json({ error: 'Link not found' });

  const clicksByDay = db
    .prepare(
      `SELECT date(clicked_at / 1000, 'unixepoch') as day, COUNT(*) as count
       FROM clicks WHERE link_id = ?
       GROUP BY day ORDER BY day ASC`
    )
    .all(link.id);

  const byBrowser = db
    .prepare(
      `SELECT COALESCE(browser, 'Unknown') as browser, COUNT(*) as count
       FROM clicks WHERE link_id = ? GROUP BY browser ORDER BY count DESC`
    )
    .all(link.id);

  const byReferrer = db
    .prepare(
      `SELECT COALESCE(NULLIF(referrer, ''), 'Direct') as referrer, COUNT(*) as count
       FROM clicks WHERE link_id = ? GROUP BY referrer ORDER BY count DESC LIMIT 5`
    )
    .all(link.id);

  const total = db.prepare('SELECT COUNT(*) as c FROM clicks WHERE link_id = ?').get(link.id).c;

  res.json({ link: { code: link.code, longUrl: link.long_url }, total, clicksByDay, byBrowser, byReferrer });
});

// --- The redirect itself (the "hot path") ------------------------------
app.get('/:code', redirectLimiter, (req, res) => {
  const link = db.prepare('SELECT * FROM links WHERE code = ?').get(req.params.code);
  if (!link) return res.status(404).send('Short link not found.');

  const parser = new UAParser(req.headers['user-agent']);
  const ua = parser.getResult();

  db.prepare(
    `INSERT INTO clicks (link_id, clicked_at, referrer, browser, device)
     VALUES (?, ?, ?, ?, ?)`
  ).run(
    link.id,
    Date.now(),
    req.headers.referer || '',
    ua.browser.name || 'Unknown',
    ua.device.type || 'desktop'
  );

  res.redirect(302, link.long_url);
});

app.listen(PORT, () => console.log(`LinkSnap backend running on http://localhost:${PORT}`));
