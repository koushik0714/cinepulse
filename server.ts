import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import Database from "better-sqlite3";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || "cinepulse_secret_key_123";

const db = new Database("cinepulse.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    password TEXT,
    name TEXT
  );

  CREATE TABLE IF NOT EXISTS watchlist (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    tmdb_id INTEGER,
    media_type TEXT,
    added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, tmdb_id)
  );

  CREATE TABLE IF NOT EXISTS ratings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    tmdb_id INTEGER,
    rating INTEGER,
    review TEXT,
    media_type TEXT,
    season_number INTEGER DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, tmdb_id, season_number)
  );
`);

// Migration: Add media_type and season_number if not exists, and update unique constraint
const tableInfo = db.prepare("PRAGMA table_info(ratings)").all() as any[];
const hasMediaType = tableInfo.some(c => c.name === 'media_type');
const hasSeasonNumber = tableInfo.some(c => c.name === 'season_number');

if (!hasMediaType || !hasSeasonNumber) {
  console.log("Migrating ratings table for season support...");
  db.transaction(() => {
    // 1. Create temporary table with new schema
    db.exec(`
      CREATE TABLE ratings_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        tmdb_id INTEGER,
        rating INTEGER,
        review TEXT,
        media_type TEXT,
        season_number INTEGER DEFAULT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, tmdb_id, season_number)
      )
    `);

    // 2. Copy data from old table
    // If media_type didn't exist, we'll assume 'movie' for old ratings (or 'tv' if they had no season)
    // For simplicity, we just copy whatever columns exist
    const oldColumns = tableInfo.map(c => c.name).filter(name => name !== 'id');
    const cols = oldColumns.join(', ');
    db.exec(`INSERT INTO ratings_new (${cols}) SELECT ${cols} FROM ratings`);

    // 3. Drop old table and rename new one
    db.exec("DROP TABLE ratings");
    db.exec("ALTER TABLE ratings_new RENAME TO ratings");
  })();
}

const TMDB_API_KEY = process.env.TMDB_API_KEY || "3500f76300f9f3779a62135cee12e8b1";
const TMDB_BASE_URL = "https://api.themoviedb.org/3";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());
  app.use(cookieParser());

  // TMDB Proxy Route
  app.get("/api/tmdb/*", async (req, res) => {
    try {
      const endpoint = req.params[0];
      const queryParams = new URLSearchParams(req.query as any);
      queryParams.set("api_key", TMDB_API_KEY);

      const url = `${TMDB_BASE_URL}/${endpoint}?${queryParams.toString()}`;
      const response = await fetch(url);
      const data = await response.json();
      res.json(data);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch from TMDB" });
    }
  });

  // API Routes
  app.get("/api/auth/me", (req, res) => {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ error: "Not authenticated" });

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as { id: number };
      const user = db.prepare("SELECT id, email, name FROM users WHERE id = ?").get(decoded.id) as any;
      if (!user) return res.status(401).json({ error: "User not found" });
      res.json(user);
    } catch (e) {
      res.status(401).json({ error: "Invalid token" });
    }
  });

  app.post("/api/auth/login", (req, res) => {
    const { email, password, remember } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    try {
      let user = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;

      if (!user) {
        // User doesn't exist, treat as signup
        const hashedPassword = bcrypt.hashSync(password, 10);
        const name = email.split('@')[0];
        const info = db.prepare("INSERT INTO users (email, password, name) VALUES (?, ?, ?)").run(email, hashedPassword, name);
        user = { id: info.lastInsertRowid, email, name };
      } else {
        // User exists, check password
        if (user.password) {
          const isMatch = bcrypt.compareSync(password, user.password);
          if (!isMatch) return res.status(401).json({ error: "Invalid password" });
        } else {
          // Handle legacy users
          const hashedPassword = bcrypt.hashSync(password, 10);
          db.prepare("UPDATE users SET password = ? WHERE email = ?").run(hashedPassword, email);
          user.password = hashedPassword;
        }
      }

      const { password: _, ...userWithoutPassword } = user;

      // Issue Token
      const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: remember ? '30d' : '24h' });
      res.cookie('token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: remember ? 30 * 24 * 60 * 60 * 1000 : undefined
      });

      return res.json(userWithoutPassword);
    } catch (e) {
      console.error("Login error:", e);
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/auth/signup", (req, res) => {
    const { email, password, username, remember } = req.body;

    if (!email || !password || !username) {
      return res.status(400).json({ error: "Email, password, and username are required" });
    }

    try {
      const existingUser = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
      if (existingUser) {
        return res.status(400).json({ error: "User already exists" });
      }

      const hashedPassword = bcrypt.hashSync(password, 10);
      const info = db.prepare("INSERT INTO users (email, password, name) VALUES (?, ?, ?)").run(email, hashedPassword, username);
      const user = { id: info.lastInsertRowid, email, name: username };

      const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: remember ? '30d' : '24h' });
      res.cookie('token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: remember ? 30 * 24 * 60 * 60 * 1000 : undefined
      });

      res.json(user);
    } catch (e) {
      console.error("Signup error:", e);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    res.clearCookie('token');
    res.json({ success: true });
  });

  app.get("/api/users/:userId/ratings", (req, res) => {
    const ratings = db.prepare("SELECT tmdb_id as tmdbId, rating, media_type as mediaType, season_number as seasonNumber, created_at FROM ratings WHERE user_id = ?").all(req.params.userId);
    res.json(ratings);
  });

  app.get("/api/watchlist", (req, res) => {
    const userId = req.query.userId;
    if (!userId) return res.status(400).json({ error: "userId required" });
    const items = db.prepare("SELECT tmdb_id as tmdbId, media_type as mediaType FROM watchlist WHERE user_id = ?").all(userId);
    res.json(items);
  });

  app.post("/api/watchlist", (req, res) => {
    const { userId, tmdbId, mediaType } = req.body;
    try {
      db.prepare("INSERT INTO watchlist (user_id, tmdb_id, media_type) VALUES (?, ?, ?)").run(userId, tmdbId, mediaType);
      res.json({ success: true });
    } catch (e) {
      db.prepare("DELETE FROM watchlist WHERE user_id = ? AND tmdb_id = ?").run(userId, tmdbId);
      res.json({ success: true, removed: true });
    }
  });

  app.get("/api/ratings/:tmdbId", (req, res) => {
    const tmdbId = req.params.tmdbId;
    const userId = req.query.userId;
    const seasonNumber = req.query.seasonNumber !== undefined ? req.query.seasonNumber : null;

    let ratings;
    let userRatingRow;

    if (seasonNumber !== null) {
      ratings = db.prepare("SELECT rating FROM ratings WHERE tmdb_id = ? AND season_number = ?").all(tmdbId, seasonNumber) as { rating: number }[];
      if (userId) {
        userRatingRow = db.prepare("SELECT rating FROM ratings WHERE tmdb_id = ? AND user_id = ? AND season_number = ?").get(tmdbId, userId, seasonNumber) as { rating: number } | undefined;
      }
    } else {
      // For movies or overall TV show rating (though usually we want season rating for TV)
      ratings = db.prepare("SELECT rating FROM ratings WHERE tmdb_id = ? AND season_number IS NULL").all(tmdbId) as { rating: number }[];
      if (userId) {
        userRatingRow = db.prepare("SELECT rating FROM ratings WHERE tmdb_id = ? AND user_id = ? AND season_number IS NULL").get(tmdbId, userId) as { rating: number } | undefined;
      }
    }

    const distribution = Array(5).fill(0);
    ratings.forEach(r => {
      if (r.rating >= 1 && r.rating <= 5) distribution[r.rating - 1]++;
    });

    const total = distribution.reduce((a, b) => a + b, 0);
    const validRatings = ratings.filter(r => r.rating >= 1 && r.rating <= 5);
    const sum = validRatings.reduce((a, b) => a + b.rating, 0);
    const avg = total ? (sum / total).toFixed(1) : "0.0";

    res.json({
      distribution,
      total: total,
      average: avg,
      userRating: userRatingRow?.rating
    });
  });

  app.post("/api/ratings", (req, res) => {
    const { userId, tmdbId, rating, review, mediaType, seasonNumber } = req.body;
    const sn = seasonNumber !== undefined ? seasonNumber : null;

    db.prepare(`
      INSERT INTO ratings (user_id, tmdb_id, rating, review, media_type, season_number)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, tmdb_id, season_number) DO UPDATE SET rating=excluded.rating, review=excluded.review, media_type=excluded.media_type
    `).run(userId, tmdbId, rating, review, mediaType, sn);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
