import { getDbPool, initDb } from "../config/db.js";

export async function migrateLegacyHodCycle() {
  await initDb();
  const db = await getDbPool();
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [flagRes] = await conn.query(`
      UPDATE hod_evaluations
      SET question_set_version = 'LEGACY_EVAL1',
          is_legacy_snapshot = 1
      WHERE answers_json IS NULL
        AND is_submitted = 1
        AND is_legacy_snapshot = 0
    `);

    const [moveRes] = await conn.query(`
      UPDATE hod_evaluations h
      LEFT JOIN hod_evaluations existing_legacy
        ON existing_legacy.username = h.username AND existing_legacy.appraisal_cycle = 'LEGACY'
      SET h.appraisal_cycle = 'LEGACY'
      WHERE h.is_legacy_snapshot = 1
        AND h.appraisal_cycle != 'LEGACY'
        AND existing_legacy.id IS NULL
    `);

    const [summary] = await conn.query(`
      SELECT appraisal_cycle, question_set_version, is_legacy_snapshot, is_submitted, COUNT(*) AS count
      FROM hod_evaluations
      GROUP BY appraisal_cycle, question_set_version, is_legacy_snapshot, is_submitted
      ORDER BY appraisal_cycle
    `);

    await conn.commit();
    return {
      flaggedLegacyRows: flagRes.affectedRows || 0,
      movedToLegacyCycle: moveRes.affectedRows || 0,
      summary,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await db.end();
  }
}

if (process.argv[1]?.includes("migrateLegacyHodCycle.js")) {
  migrateLegacyHodCycle()
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("Legacy HOD cycle migration failed:", err);
      process.exit(1);
    });
}
