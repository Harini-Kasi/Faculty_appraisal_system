import fs from "fs";
import { getDbPool, initDb } from "../config/db.js";
import { normalizeTutorshipCategory } from "../services/hodTemplateService.js";

const OLD_SQL_PATH = "C:/Users/USER/Downloads/FPA-Existing-info/Fpas21092026.sql";

function numVal(val, defaultVal = 0) {
  const n = Number(val);
  return Number.isNaN(n) ? defaultVal : n;
}

function parseSqlInserts(sqlContent, tableName) {
  const marker = `INSERT INTO \`${tableName}\` VALUES`;
  const rows = [];
  let searchFrom = 0;

  while (true) {
    const startIdx = sqlContent.indexOf(marker, searchFrom);
    if (startIdx === -1) break;

    let i = startIdx + marker.length;
    let inTuple = false;
    let inString = false;
    let currentVal = "";
    let tupleVals = [];

    for (; i < sqlContent.length; i++) {
      const char = sqlContent[i];
      let backslashCount = 0;
      if (char === "'" && inString) {
        for (let b = i - 1; b >= 0 && sqlContent[b] === "\\"; b--) {
          backslashCount++;
        }
      }
      const isEscapedQuote = char === "'" && (backslashCount % 2 === 1);

      if (!inTuple && !inString && char === ";") {
        i++;
        break;
      }

      if (!inTuple && !inString && char === "(") {
        inTuple = true;
        tupleVals = [];
        currentVal = "";
        continue;
      }

      if (inTuple && !inString && char === ")") {
        tupleVals.push(currentVal.trim());
        rows.push(tupleVals);
        inTuple = false;
        continue;
      }

      if (inTuple) {
        if (char === "'" && !isEscapedQuote) {
          inString = !inString;
          currentVal += char;
          continue;
        }

        if (char === "," && !inString) {
          tupleVals.push(currentVal.trim());
          currentVal = "";
          continue;
        }

        currentVal += char;
      }
    }

    searchFrom = i;
  }

  return rows.map((row) =>
    row.map((v) => {
      let clean = v.trim();
      if (clean.startsWith("'") && clean.endsWith("'")) {
        clean = clean.slice(1, -1);
      }
      clean = clean.replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, "\\").replace(/\\n/g, "\n");
      return clean === "NULL" || clean === "null" ? null : clean;
    })
  );
}

async function getDistribution(conn) {
  const [rows] = await conn.query(`
    SELECT
      f.username,
      f.department,
      f.role,
      COALESCE(
        NULLIF(TRIM(acs.tutorship), ''),
        NULLIF(TRIM(sub.tutorship), ''),
        NULLIF(TRIM(fad.tutorship), ''),
        NULL
      ) AS effective_tutorship
    FROM faculty f
    LEFT JOIN appraisal_cycle_status acs
      ON acs.username = f.username AND acs.appraisal_cycle = '2025-26'
    LEFT JOIN (
      SELECT username, MAX(NULLIF(TRIM(tutorship), '')) AS tutorship
      FROM submissions
      GROUP BY username
    ) sub ON sub.username = f.username
    LEFT JOIN faculty_academic_details fad
      ON fad.username = f.username
    WHERE f.role IN ('faculty', 'hod', 'principal')
  `);

  const counts = {
    NON_TUTOR: 0,
    YEAR_2: 0,
    YEAR_3: 0,
    YEAR_4: 0,
    MISSING: 0,
    INVALID: 0,
  };
  for (const r of rows) {
    const norm = normalizeTutorshipCategory(r.effective_tutorship);
    const key = norm.category || norm.status;
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

export async function repairFacultyTutorships() {
  if (!fs.existsSync(OLD_SQL_PATH)) {
    throw new Error(`Old SQL dump not found at ${OLD_SQL_PATH}`);
  }

  await initDb();
  const db = await getDbPool();
  const sqlContent = fs.readFileSync(OLD_SQL_PATH, "utf8");
  const rawAcadRows = parseSqlInserts(sqlContent, "faculty_academic_details");

  const conn = await db.getConnection();
  try {
    const beforeDist = await getDistribution(conn);
    await conn.beginTransaction();

    let fixedCorrupted = 0;
    let insertedMissing = 0;
    let syncedCycleTutorship = 0;
    let skippedNoFaculty = 0;
    let unchanged = 0;

    // Deduplicate dump rows keeping the last row per username (most recent row)
    const dumpByUser = new Map();
    for (const row of rawAcadRows) {
      if (row.length < 11) continue;
      const username = String(row[1] || "").trim();
      if (!username) continue;
      dumpByUser.set(username, {
        username,
        area_of_specialization: String(row[2] || "").trim(),
        teaching_experience: numVal(row[3]),
        industry_experience: numVal(row[4]),
        ug_projects_guided: numVal(row[5]),
        pg_projects_guided: numVal(row[6]),
        courses_taught_even: String(row[7] || "").trim(),
        courses_taught_odd: String(row[8] || "").trim(),
        tutorship: String(row[10] || "").trim(),
      });
    }

    const [facultyRows] = await conn.query("SELECT username FROM faculty");
    const validUsers = new Set(facultyRows.map((r) => r.username));

    for (const [username, dumpRec] of dumpByUser.entries()) {
      if (!validUsers.has(username)) {
        skippedNoFaculty++;
        continue;
      }

      const [existingRows] = await conn.query(
        "SELECT username, tutorship, achievements, courses_taught_odd, courses_taught_even FROM faculty_academic_details WHERE username = ? LIMIT 1",
        [username]
      );

      if (existingRows.length === 0) {
        await conn.query(
          `INSERT INTO faculty_academic_details
             (username, area_of_specialization, teaching_experience, industry_experience,
              courses_taught_odd, courses_taught_even, ug_projects_guided,
              pg_projects_guided, tutorship, achievements, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', NOW())`,
          [
            username,
            dumpRec.area_of_specialization,
            dumpRec.teaching_experience,
            dumpRec.industry_experience,
            dumpRec.courses_taught_odd,
            dumpRec.courses_taught_even,
            dumpRec.ug_projects_guided,
            dumpRec.pg_projects_guided,
            dumpRec.tutorship,
          ]
        );
        insertedMissing++;
      } else {
        const cur = existingRows[0];
        // Repair corrupted migrateOldFPA rows where is_verified ('0') landed in tutorship
        // and the real tutorship ('0'..'5') landed in achievements
        const looksCorruptedFromOldMigrator =
          String(cur.tutorship || "").trim() === "0" &&
          ["0", "1", "2", "3", "4", "5"].includes(String(cur.achievements || "").trim());

        if (looksCorruptedFromOldMigrator) {
          await conn.query(
            `UPDATE faculty_academic_details SET
               area_of_specialization = ?,
               teaching_experience = ?,
               industry_experience = ?,
               courses_taught_odd = ?,
               courses_taught_even = ?,
               ug_projects_guided = ?,
               pg_projects_guided = ?,
               tutorship = ?,
               achievements = '',
               updated_at = NOW()
             WHERE username = ?`,
            [
              dumpRec.area_of_specialization,
              dumpRec.teaching_experience,
              dumpRec.industry_experience,
              dumpRec.courses_taught_odd,
              dumpRec.courses_taught_even,
              dumpRec.ug_projects_guided,
              dumpRec.pg_projects_guided,
              dumpRec.tutorship,
              username,
            ]
          );
          fixedCorrupted++;
        } else {
          unchanged++;
        }
      }

      if (dumpRec.tutorship) {
        const [acsRows] = await conn.query(
          "SELECT id, tutorship FROM appraisal_cycle_status WHERE username = ? AND appraisal_cycle = '2025-26' LIMIT 1",
          [username]
        );
        if (acsRows.length === 0) {
          await conn.query(
            `INSERT INTO appraisal_cycle_status (username, appraisal_cycle, tutorship)
             VALUES (?, '2025-26', ?)`,
            [username, dumpRec.tutorship]
          );
          syncedCycleTutorship++;
        } else {
          const curAcsTut = String(acsRows[0].tutorship || "").trim();
          // Only fill missing/empty or previously corrupted '0' when dump has authoritative tutorship != '0'
          if (!curAcsTut || (curAcsTut === "0" && dumpRec.tutorship !== "0")) {
            await conn.query(
              "UPDATE appraisal_cycle_status SET tutorship = ? WHERE id = ?",
              [dumpRec.tutorship, acsRows[0].id]
            );
            syncedCycleTutorship++;
          }
        }
      }
    }

    await conn.commit();
    const afterDist = await getDistribution(conn);

    return {
      dumpParsedRows: rawAcadRows.length,
      uniqueDumpUsers: dumpByUser.size,
      fixedCorrupted,
      insertedMissing,
      syncedCycleTutorship,
      skippedNoFaculty,
      unchanged,
      beforeDist,
      afterDist,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await db.end();
  }
}

if (process.argv[1]?.includes("repairFacultyTutorshipsFromOldDump.js")) {
  repairFacultyTutorships()
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("Repair failed:", err);
      process.exit(1);
    });
}
