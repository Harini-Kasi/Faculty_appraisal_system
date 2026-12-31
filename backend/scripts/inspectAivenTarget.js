import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import mysql from "mysql2/promise";
import readline from "readline";

const backendDir = path.resolve("c:/Users/USER/Downloads/Appraisal/Faculty_appraisal_system/backend");
dotenv.config({ path: path.join(backendDir, ".env") });
const aivenEnvPath = path.join(backendDir, ".env.aiven");
if (fs.existsSync(aivenEnvPath)) {
  dotenv.config({ path: aivenEnvPath, override: true });
}

function sanitizeMessage(msg) {
  return String(msg || "").replace(/:\/\/([^:@\s]+):([^@\s]+)@/g, "://$1:***@");
}

function promptLine(rl, question) {
  return new Promise((resolve) => rl.question(question, (ans) => resolve(ans.trim())));
}

async function resolveTargetConfig() {
  let url = process.env.TARGET_DATABASE_URL || "";
  let host = process.env.TARGET_DB_HOST || "";
  let port = Number(process.env.TARGET_DB_PORT || 3306);
  let user = process.env.TARGET_DB_USER || "";
  let password = process.env.TARGET_DB_PASSWORD || "";
  let database = process.env.TARGET_DB_NAME || "defaultdb";
  const caPath = process.env.TARGET_DB_CA_PATH || "";
  let ca = process.env.TARGET_DB_SSL_CA || "";
  if (!ca && caPath && fs.existsSync(caPath)) {
    ca = fs.readFileSync(caPath, "utf8");
  }

  if (!url && (!host || !user || !password)) {
    if (!process.stdin.isTTY) {
      throw new Error(
        "Missing Aiven MySQL credentials. Create gitignored backend/.env.aiven or export TARGET_DATABASE_URL (or TARGET_DB_HOST, TARGET_DB_PORT, TARGET_DB_USER, TARGET_DB_PASSWORD, TARGET_DB_NAME, TARGET_DB_CA_PATH)."
      );
    }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      const enteredUrl = await promptLine(rl, "Enter Aiven MYSQL/DATABASE Service URI (or press Enter for host/port/user/password): ");
      if (enteredUrl) {
        url = enteredUrl;
      } else {
        host = await promptLine(rl, "Aiven Host: ");
        port = Number((await promptLine(rl, "Aiven Port: ")) || 3306);
        user = await promptLine(rl, "Aiven User: ");
        password = await promptLine(rl, "Aiven Password (hidden not supported in basic tty): ");
        database = (await promptLine(rl, "Aiven Database Name [defaultdb]: ")) || "defaultdb";
      }
    } finally {
      rl.close();
    }
  }

  const sslEnabled = String(process.env.TARGET_DB_SSL || "true").toLowerCase() !== "false";
  const rejectUnauthorized =
    String(process.env.TARGET_DB_SSL_REJECT_UNAUTHORIZED || (ca ? "true" : "false")).toLowerCase() !== "false";
  const ssl = sslEnabled ? { rejectUnauthorized } : undefined;
  if (ssl && ca) {
    ssl.ca = ca.replace(/\\n/g, "\n");
  }

  if (url) {
    return { uri: url, ...(ssl ? { ssl } : {}) };
  }
  return { host, port, user, password, database, ...(ssl ? { ssl } : {}) };
}

async function main() {
  const cfg = await resolveTargetConfig();
  const conn = await mysql.createConnection(cfg);
  try {
    const [[ver]] = await conn.query("SELECT VERSION() AS mysqlVersion, DATABASE() AS currentDb, CURRENT_USER() AS currentUser");
    let sslStatus = null;
    try {
      const [[cipher]] = await conn.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
      const [[tlsVer]] = await conn.query("SHOW SESSION STATUS LIKE 'Ssl_version'");
      sslStatus = { cipher: cipher?.Value || "", version: tlsVer?.Value || "" };
    } catch {}

    const [tables] = await conn.query(
      `SELECT TABLE_NAME, TABLE_ROWS
       FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
       ORDER BY TABLE_NAME`
    );

    const nonEmptyTables = [];
    for (const t of tables) {
      const [[cnt]] = await conn.query(`SELECT COUNT(*) AS cnt FROM \`${t.TABLE_NAME}\``);
      if (Number(cnt.cnt) > 0) {
        nonEmptyTables.push({ table: t.TABLE_NAME, rows: Number(cnt.cnt) });
      }
    }

    console.log(JSON.stringify({
      aivenConnected: true,
      mysqlVersion: ver.mysqlVersion,
      currentDatabase: ver.currentDb,
      ssl: sslStatus,
      existingTableCount: tables.length,
      existingTables: tables.map((t) => t.TABLE_NAME),
      isDatabaseEmpty: tables.length === 0,
      hasExistingData: nonEmptyTables.length > 0,
      nonEmptyTables,
    }, null, 2));
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("Aiven inspection failed:", sanitizeMessage(err.message));
  process.exit(1);
});
