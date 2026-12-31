import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import mysql from "mysql2/promise";
import { getDbPool } from "../config/db.js";

const backendDir = path.resolve("c:/Users/USER/Downloads/Appraisal/Faculty_appraisal_system/backend");
dotenv.config({ path: path.join(backendDir, ".env") });
const aivenEnvPath = path.join(backendDir, ".env.aiven");
if (fs.existsSync(aivenEnvPath)) {
  dotenv.config({ path: aivenEnvPath, override: true });
}

function sanitizeMessage(msg) {
  return String(msg || "").replace(/:\/\/([^:@\s]+):([^@\s]+)@/g, "://$1:***@");
}

function getTargetConfig() {
  const url = process.env.TARGET_DATABASE_URL || "";
  const sslEnabled = String(process.env.TARGET_DB_SSL || "true").toLowerCase() !== "false";
  let ca = process.env.TARGET_DB_SSL_CA || "";
  if (!ca && process.env.TARGET_DB_CA_PATH && fs.existsSync(process.env.TARGET_DB_CA_PATH)) {
    ca = fs.readFileSync(process.env.TARGET_DB_CA_PATH, "utf8");
  }
  const rejectUnauthorized =
    String(process.env.TARGET_DB_SSL_REJECT_UNAUTHORIZED || (ca ? "true" : "false")).toLowerCase() !== "false";
  const ssl = sslEnabled ? { rejectUnauthorized } : undefined;
  if (ssl && ca) {
    ssl.ca = ca.replace(/\\n/g, "\n");
  }

  const localHost = (process.env.DB_HOST || "localhost").toLowerCase();
  const localPort = Number(process.env.DB_PORT || 3306);
  const localDb = process.env.DB_NAME || "fpa_db";

  if (url) {
    const parsed = new URL(url);
    const tHost = (parsed.hostname || "").toLowerCase();
    const tPort = Number(parsed.port || 3306);
    const tDb = parsed.pathname.replace(/^\//, "");
    if (
      (tHost === localHost || (["localhost", "127.0.0.1"].includes(tHost) && ["localhost", "127.0.0.1"].includes(localHost))) &&
      tPort === localPort &&
      tDb === localDb
    ) {
      throw new Error("Safety abort: target database points to the local source database.");
    }
    return { uri: url, ...(ssl ? { ssl } : {}), multipleStatements: false };
  }

  const host = process.env.TARGET_DB_HOST;
  const port = Number(process.env.TARGET_DB_PORT || 3306);
  const user = process.env.TARGET_DB_USER;
  const password = process.env.TARGET_DB_PASSWORD;
  const database = process.env.TARGET_DB_NAME || "fpa_db";

  if (!host || !user || !password) {
    throw new Error(
      "Missing target cloud MySQL credentials. Set TARGET_DATABASE_URL or TARGET_DB_HOST, TARGET_DB_USER, TARGET_DB_PASSWORD, TARGET_DB_NAME."
    );
  }

  if (
    (host.toLowerCase() === localHost || (["localhost", "127.0.0.1"].includes(host.toLowerCase()) && ["localhost", "127.0.0.1"].includes(localHost))) &&
    port === localPort &&
    database === localDb
  ) {
    throw new Error("Safety abort: target database cannot be identical to local source database.");
  }

  return { host, port, user, password, database, ...(ssl ? { ssl } : {}) };
}

export async function syncLocalDbToCloud() {
  const source = await getDbPool();
  const target = await mysql.createConnection(getTargetConfig());

  try {
    const [tableRows] = await source.query(
      `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
       ORDER BY TABLE_NAME`
    );
    const tables = tableRows.map((r) => r.TABLE_NAME);

    // Build FK dependency ordering (parents before children)
    const [fkRows] = await source.query(
      `SELECT TABLE_NAME, REFERENCED_TABLE_NAME
       FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
       WHERE TABLE_SCHEMA = DATABASE()
         AND REFERENCED_TABLE_NAME IS NOT NULL
         AND TABLE_NAME != REFERENCED_TABLE_NAME`
    );
    const deps = new Map(tables.map((t) => [t, new Set()]));
    for (const fk of fkRows) {
      if (deps.has(fk.TABLE_NAME) && deps.has(fk.REFERENCED_TABLE_NAME)) {
        deps.get(fk.TABLE_NAME).add(fk.REFERENCED_TABLE_NAME);
      }
    }

    const ordered = [];
    const visited = new Set();
    const visit = (t) => {
      if (visited.has(t)) return;
      visited.add(t);
      for (const parent of deps.get(t) || []) visit(parent);
      ordered.push(t);
    };
    for (const t of tables) visit(t);

    try {
      await target.query("SET FOREIGN_KEY_CHECKS = 0");
    } catch {}

    const verification = [];
    for (const table of ordered) {
      const [[createRes]] = await source.query(`SHOW CREATE TABLE \`${table}\``);
      const createSql = createRes["Create Table"].replace(/^CREATE TABLE `/i, "CREATE TABLE IF NOT EXISTS `");
      try {
        await target.query(createSql);
      } catch (ddlErr) {
        if (ddlErr.code === "ER_UNKNOWN_COLLATION") {
          const fallbackSql = createSql.replace(/utf8mb4_0900_ai_ci/gi, "utf8mb4_unicode_ci");
          await target.query(fallbackSql);
        } else {
          throw ddlErr;
        }
      }

      const [rows] = await source.query(`SELECT * FROM \`${table}\``);
      let inserted = 0;

      if (rows.length > 0) {
        const cols = Object.keys(rows[0]);
        const colList = cols.map((c) => `\`${c}\``).join(", ");
        const batchSize = 100;
        for (let i = 0; i < rows.length; i += batchSize) {
          const chunk = rows.slice(i, i + batchSize);
          const placeholders = chunk.map(() => `(${cols.map(() => "?").join(", ")})`).join(", ");
          const values = chunk.flatMap((r) => cols.map((c) => r[c]));
          const [res] = await target.query(
            `INSERT IGNORE INTO \`${table}\` (${colList}) VALUES ${placeholders}`,
            values
          );
          inserted += res.affectedRows || 0;
        }
      }

      const [[srcCount]] = await source.query(`SELECT COUNT(*) AS cnt FROM \`${table}\``);
      const [[tgtCount]] = await target.query(`SELECT COUNT(*) AS cnt FROM \`${table}\``);
      const matched = Number(srcCount.cnt) === Number(tgtCount.cnt);
      verification.push({
        table,
        sourceRows: Number(srcCount.cnt),
        targetRows: Number(tgtCount.cnt),
        newlyInserted: inserted,
        matched,
      });
    }

    const mismatched = verification.filter((v) => !v.matched);
    if (mismatched.length > 0) {
      throw new Error(
        `Row count mismatch after sync for tables: ${mismatched.map((m) => `${m.table}(src=${m.sourceRows},tgt=${m.targetRows})`).join(", ")}`
      );
    }

    return { orderedTables: ordered, allMatched: true, verification };
  } finally {
    try {
      await target.query("SET FOREIGN_KEY_CHECKS = 1");
    } catch {}
    await target.end().catch(() => {});
    await source.end().catch(() => {});
  }
}

if (process.argv[1]?.includes("syncLocalDbToCloud.js")) {
  syncLocalDbToCloud()
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("Cloud MySQL sync failed:", sanitizeMessage(err.message));
      process.exit(1);
    });
}
