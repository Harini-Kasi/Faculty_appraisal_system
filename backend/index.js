import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { getDbPool, initDb } from "./config/db.js";

import authRoutes from "./routes/authRoutes.js";
import facultyRoutes from "./routes/facultyRoutes.js";
import questionRoutes from "./routes/questionRoutes.js";
import hodRoutes from "./routes/hodRoutes.js";
import appraisalRoutes from "./routes/appraisalRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";

dotenv.config();

const app = express();

function buildCorsOptions() {
  const configuredOrigins = String(process.env.CORS_ORIGIN || process.env.FRONTEND_URL || "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  if (configuredOrigins.length === 0) {
    if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
      console.warn("CORS warning: CORS_ORIGIN / FRONTEND_URL is not set; allowing request origins until configured.");
    }
    return { origin: true, credentials: true };
  }

  return {
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const clean = String(origin).replace(/\/+$/, "");
      if (configuredOrigins.includes(clean) || configuredOrigins.includes("*")) {
        return callback(null, true);
      }
      if (process.env.NODE_ENV !== "production" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(clean)) {
        return callback(null, true);
      }
      return callback(new Error("CORS origin not allowed."));
    },
    credentials: true,
  };
}

const corsOptions = buildCorsOptions();
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(express.json({ limit: "10mb" }));

const PORT = process.env.PORT || 4001;

async function ensureReady() {
  await initDb();
  return await getDbPool();
}

// Kick off initialization eagerly in long-lived server mode; serverless awaits per-request safely.
if (!process.env.VERCEL) {
  ensureReady()
    .then(() => {
      console.log("MySQL Database initialized and connected.");
    })
    .catch((err) => {
      console.error("Failed to initialize database:", err.message);
    });
}

// Lightweight root info & production health check (runs BEFORE full DDL/seed init)
app.get("/", (req, res) => {
  res.json({ ok: true, service: "fpa-backend", health: "/api/health" });
});

app.get("/api/health", async (req, res) => {
  try {
    const db = await getDbPool();
    await db.query("SELECT 1");
    res.json({
      ok: true,
      status: "healthy",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Health check database error:", err.message);
    res.status(503).json({ ok: false, status: "unhealthy", database: "disconnected" });
  }
});

app.use("/api", async (req, res, next) => {
  try {
    await ensureReady();
    next();
  } catch (err) {
    console.error("Database initialization middleware error:", err.message);
    res.status(503).json({ error: "Database service unavailable. Please try again shortly." });
  }
});

// Register MVC Routes under /api
app.use("/api", authRoutes);
app.use("/api", facultyRoutes);
app.use("/api", questionRoutes);
app.use("/api", hodRoutes);
app.use("/api", appraisalRoutes);
app.use("/api", adminRoutes);

app.use((err, req, res, _next) => {
  if (err?.message === "CORS origin not allowed.") {
    return res.status(403).json({ error: "Origin not permitted." });
  }
  console.error("Unhandled API error:", err?.message || err);
  res.status(err?.status || 500).json({ error: err?.status ? err.message : "Internal server error." });
});

if (!process.env.VERCEL) {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`FPA API server listening on http://0.0.0.0:${PORT}`);
  });
}

export default app;
