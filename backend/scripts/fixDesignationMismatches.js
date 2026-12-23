import mysql from "mysql2/promise";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const CORRECTION_TARGETS = [
  // 20 Engineering Associate Professors misclassified as Professor
  { username: "EEET512", targetDesignation: "Associate Professor" },
  { username: "EEET014", targetDesignation: "Associate Professor" },
  { username: "ITT010", targetDesignation: "Associate Professor" },
  { username: "ITT503", targetDesignation: "Associate Professor" },
  { username: "ITT011", targetDesignation: "Associate Professor" },
  { username: "CSET031", targetDesignation: "Associate Professor" },
  { username: "CSET024", targetDesignation: "Associate Professor" },
  { username: "CSET013", targetDesignation: "Associate Professor" },
  { username: "CSET520", targetDesignation: "Associate Professor" },
  { username: "CSET522", targetDesignation: "Associate Professor" },
  { username: "CSET015", targetDesignation: "Associate Professor" },
  { username: "EIET007", targetDesignation: "Associate Professor" },
  { username: "ECET012", targetDesignation: "Associate Professor" },
  { username: "ECET017", targetDesignation: "Associate Professor" },
  { username: "ECET527", targetDesignation: "Associate Professor" },
  { username: "CEST002", targetDesignation: "Associate Professor" },
  { username: "MECT017", targetDesignation: "Associate Professor" },
  { username: "MECT019", targetDesignation: "Associate Professor" },
  { username: "MECT501", targetDesignation: "Associate Professor" },
  { username: "CIVT522", targetDesignation: "Associate Professor" },
  // 3 S&H Associate Professors (old sh5) misclassified as Professor
  { username: "CHET501", targetDesignation: "Associate Professor" },
  { username: "PHYT518", targetDesignation: "Associate Professor" },
  { username: "MATT003", targetDesignation: "Associate Professor" },
  // 1 Engineering AP1 misclassified as Professor
  { username: "AIDST012", targetDesignation: "AP1" },
];

export async function runDesignationFix() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "fpa_db",
  });

  try {
    await connection.beginTransaction();

    // Lock target rows first and fetch current state
    const usernames = CORRECTION_TARGETS.map((t) => t.username);
    const placeholders = usernames.map(() => "?").join(", ");
    const [existingRows] = await connection.query(
      `SELECT username, name, department, designation, role
       FROM faculty
       WHERE username IN (${placeholders})
       FOR UPDATE`,
      usernames
    );

    const byUsername = new Map(existingRows.map((r) => [r.username, r]));
    const updated = [];
    const alreadyCorrect = [];
    const missing = [];

    for (const target of CORRECTION_TARGETS) {
      const row = byUsername.get(target.username);
      if (!row) {
        missing.push(target.username);
        continue;
      }

      if (row.designation === target.targetDesignation) {
        alreadyCorrect.push({
          username: row.username,
          name: row.name,
          department: row.department,
          designation: row.designation,
        });
        continue;
      }

      // Guardrail: never touch admin account
      if (row.username === "admin" || row.role === "Admin") {
        throw new Error(`Safety guard triggered: refusing to update admin row (${row.username})`);
      }

      const [res] = await connection.query(
        `UPDATE faculty SET designation = ? WHERE username = ?`,
        [target.targetDesignation, row.username]
      );

      if (res.affectedRows !== 1) {
        throw new Error(`Expected 1 row updated for ${row.username}, got ${res.affectedRows}`);
      }

      updated.push({
        username: row.username,
        name: row.name,
        department: row.department,
        before: row.designation,
        after: target.targetDesignation,
      });
    }

    await connection.commit();

    console.log(
      JSON.stringify(
        {
          totalTargets: CORRECTION_TARGETS.length,
          updatedCount: updated.length,
          alreadyCorrectCount: alreadyCorrect.length,
          missingCount: missing.length,
          updated,
          alreadyCorrect,
          missing,
        },
        null,
        2
      )
    );
  } catch (err) {
    await connection.rollback();
    console.error("Designation correction transaction rolled back:", err);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

runDesignationFix();
