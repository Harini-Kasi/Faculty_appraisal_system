import { getDbPool } from "../config/db.js";

export const HOD_QUESTION_SET_VERSION = "HOD_TUTOR_V2";
export const TUTOR_SECTION_TITLE = "Transforming students’ potential as a Tutor";
export const TUTOR_REFERENCE_INSTRUCTION =
  "During the starting of every academic year tutors will be allotted with targets for every criterion according to the students strength, and at the end of every year it is evaluated by the HOD. Allotting targets and awarding marks for the attained targets should get approved from the Principal.";

const NON_TUTOR_OPTIONS = [
  { text: "Excellent", score: 5 },
  { text: "Very good", score: 4 },
  { text: "Good", score: 3 },
  { text: "Satisfactory", score: 2 },
  { text: "Low", score: 1 },
  { text: "Not Applicable", score: 0 },
];

const COMMON_TUTOR_OPTIONS = [
  { text: "Excellent", score: 5 },
  { text: "Very good", score: 4 },
  { text: "Good", score: 3 },
  { text: "Satisfactory", score: 2 },
  { text: "Low", score: 1 },
];

export const HOD_QUESTIONS_SEED = [
  // ---- NON_TUTOR (4 questions) ----
  {
    questionCode: "Q1",
    sectionTitle: "HOD Evaluation",
    questionText: "Proficiency in the subject matter",
    evaluationType: "NON_TUTOR",
    displayOrder: 1,
    options: NON_TUTOR_OPTIONS,
    applicability: [
      { category: "NON_TUTOR", weightage: 5.0, maxWeightedScore: 25.0, weightageVerified: true, displayOrder: 1 },
    ],
  },
  {
    questionCode: "Q2",
    sectionTitle: "HOD Evaluation",
    questionText: "Involvement in assigned duties",
    evaluationType: "NON_TUTOR",
    displayOrder: 2,
    options: NON_TUTOR_OPTIONS,
    applicability: [
      { category: "NON_TUTOR", weightage: 5.0, maxWeightedScore: 25.0, weightageVerified: true, displayOrder: 2 },
    ],
  },
  {
    questionCode: "Q3",
    sectionTitle: "HOD Evaluation",
    questionText: "Maintaining discipline",
    evaluationType: "NON_TUTOR",
    displayOrder: 3,
    options: NON_TUTOR_OPTIONS,
    applicability: [
      { category: "NON_TUTOR", weightage: 5.0, maxWeightedScore: 25.0, weightageVerified: true, displayOrder: 3 },
    ],
  },
  {
    questionCode: "Q4",
    sectionTitle: "HOD Evaluation",
    questionText: "Interpersonal relationship",
    evaluationType: "NON_TUTOR",
    displayOrder: 4,
    options: NON_TUTOR_OPTIONS,
    applicability: [
      { category: "NON_TUTOR", weightage: 5.0, maxWeightedScore: 25.0, weightageVerified: true, displayOrder: 4 },
    ],
  },

  // ---- TUTOR SPECIFIC QUESTIONS ----
  {
    questionCode: "H1",
    sectionTitle: TUTOR_SECTION_TITLE,
    questionText: "Academic Achievements",
    evaluationType: "TUTOR",
    displayOrder: 1,
    options: [
      { text: "Making more than 90% the students to achieve the allotted CGPAs", score: 5 },
      { text: "Making more than 80% the students to achieve the allotted CGPAs", score: 4 },
      { text: "Making more than 70% the students to achieve the allotted CGPAs", score: 3 },
      { text: "Making more than 60% the students to achieve the allotted CGPAs", score: 2 },
      { text: "Making more than 50% the students to achieve the allotted CGPAs", score: 1 },
    ],
    applicability: [
      { category: "YEAR_2", weightage: 2.0, maxWeightedScore: 10.0, weightageVerified: true, displayOrder: 1 },
      { category: "YEAR_3", weightage: 2.0, maxWeightedScore: 10.0, weightageVerified: true, displayOrder: 1 },
      { category: "YEAR_4", weightage: 3.0, maxWeightedScore: 15.0, weightageVerified: true, displayOrder: 1 },
    ],
  },
  {
    questionCode: "H2",
    sectionTitle: TUTOR_SECTION_TITLE,
    questionText: "Identification and Improving Slow Learners",
    evaluationType: "TUTOR",
    displayOrder: 2,
    options: [
      { text: "Identified the learning capability and disability and improved the performances of all slow learners", score: 5 },
      { text: "Identified the learning capability and disability and improved the performances of 50% slow learners", score: 4 },
      { text: "Identified the learning capability and disability and improved the performances of 25% slow learners", score: 3 },
      { text: "Identified all slow learners and efforts taken", score: 2 },
      { text: "Only identified the slow learners", score: 1 },
    ],
    applicability: [
      { category: "YEAR_2", weightage: 2.0, maxWeightedScore: 10.0, weightageVerified: true, displayOrder: 2 },
      { category: "YEAR_3", weightage: 2.0, maxWeightedScore: 10.0, weightageVerified: true, displayOrder: 2 },
      { category: "YEAR_4", weightage: 3.0, maxWeightedScore: 15.0, weightageVerified: true, displayOrder: 2 },
    ],
  },
  {
    questionCode: "H3",
    sectionTitle: TUTOR_SECTION_TITLE,
    questionText: "Online courses",
    evaluationType: "TUTOR",
    displayOrder: 3,
    options: [
      { text: "Making 80% of the targeted students to complete the online courses", score: 5 },
      { text: "Making 60% of the targeted students to complete the online courses", score: 4 },
      { text: "Making 40% of the targeted students to complete the online courses", score: 3 },
      { text: "Making 20% of the targeted students to complete the online courses", score: 2 },
      { text: "Motivating all students to register for online courses equivalent to elective courses", score: 1 },
    ],
    applicability: [
      { category: "YEAR_2", weightage: 2.0, maxWeightedScore: 10.0, weightageVerified: true, displayOrder: 3 },
      { category: "YEAR_3", weightage: 2.0, maxWeightedScore: 10.0, weightageVerified: true, displayOrder: 3 },
    ],
  },
  {
    questionCode: "H4",
    sectionTitle: TUTOR_SECTION_TITLE,
    questionText: "Encouraging outstanding students for product development activities and paper publication",
    evaluationType: "TUTOR",
    displayOrder: 4,
    options: [
      { text: "Making all the targeted students to achieve", score: 5 },
      { text: "Making 80% of the targeted students to achieve", score: 4 },
      { text: "Making 60% of the targeted students to achieve", score: 3 },
      { text: "Making 40% of the targeted students to achieve", score: 2 },
      { text: "Making 20% of the targeted students to achieve", score: 1 },
    ],
    applicability: [
      { category: "YEAR_2", weightage: 2.0, maxWeightedScore: 10.0, weightageVerified: true, displayOrder: 4 },
      { category: "YEAR_3", weightage: 2.0, maxWeightedScore: 10.0, weightageVerified: true, displayOrder: 4 },
    ],
  },
  {
    questionCode: "H5",
    sectionTitle: TUTOR_SECTION_TITLE,
    questionText: "Encouraging the students to participate in national and international events (outside state)",
    evaluationType: "TUTOR",
    displayOrder: 5,
    options: [
      { text: "Making all the targeted students to achieve", score: 5 },
      { text: "Making 80% of the targeted students to achieve", score: 4 },
      { text: "Making 60% of the targeted students to achieve", score: 3 },
      { text: "Making 40% of the targeted students to achieve", score: 2 },
      { text: "Making 20% of the targeted students to achieve", score: 1 },
    ],
    applicability: [
      { category: "YEAR_2", weightage: 2.0, maxWeightedScore: 10.0, weightageVerified: true, displayOrder: 5 },
      { category: "YEAR_3", weightage: 2.0, maxWeightedScore: 10.0, weightageVerified: true, displayOrder: 5 },
    ],
  },
  {
    questionCode: "H6",
    sectionTitle: TUTOR_SECTION_TITLE,
    questionText: "Competency training towards career settlement like skill rack, etc.",
    evaluationType: "TUTOR",
    displayOrder: 6,
    options: [
      { text: "90% of the Students’ have attended training/coaching for their career requirements", score: 5 },
      { text: "80% of the Students’ have attended training/coaching for their career requirements", score: 4 },
      { text: "70% of the Students’ have attended training/coaching for their career requirements", score: 3 },
      { text: "60% of the Students’ have attended training/coaching for their career requirements", score: 2 },
      { text: "50% of the Students’ have attended training/coaching for their career requirements", score: 1 },
    ],
    applicability: [
      { category: "YEAR_2", weightage: 2.0, maxWeightedScore: 10.0, weightageVerified: true, displayOrder: 6 },
      { category: "YEAR_3", weightage: 2.0, maxWeightedScore: 10.0, weightageVerified: true, displayOrder: 6 },
    ],
  },
  {
    questionCode: "H7",
    sectionTitle: TUTOR_SECTION_TITLE,
    questionText: "Career settlement",
    evaluationType: "TUTOR",
    displayOrder: 7,
    options: [
      { text: "90% of the Students’ career is settled by placement and ensured by scoring in competitive exams", score: 5 },
      { text: "80% of the Students’ career is settled by placement and ensured by scoring in competitive exams", score: 4 },
      { text: "70% of the Students’ career is settled by placement and ensured by scoring in competitive exams", score: 3 },
      { text: "60% of the Students’ career is settled by placement and ensured by scoring in competitive exams", score: 2 },
      { text: "50% of the Students’ career is settled by placement and ensured by scoring in competitive exams", score: 1 },
    ],
    applicability: [
      { category: "YEAR_4", weightage: 6.0, maxWeightedScore: 30.0, weightageVerified: true, displayOrder: 3 },
    ],
  },
  {
    questionCode: "H_ENT",
    sectionTitle: TUTOR_SECTION_TITLE,
    questionText: "Students as future Entrepreneurs. Only for IV Year Mentors",
    evaluationType: "TUTOR",
    displayOrder: 8,
    options: [
      {
        text: "Targeted students registered for for Udyam Registration (for Micro, Small, and Medium Enterprises) or apply for Startup India recognition (for innovative startups)",
        score: 5,
      },
      { text: "Targeted students obtained MSME project for developing product", score: 4 },
      { text: "Targeted students Obtained ED Cell fund for developing Products and submitted for MSME proposal", score: 3 },
      { text: "At least one student as an active members in ED Cell activities", score: 2 },
      { text: "Motivating interested students", score: 1 },
      { text: "Not Applicable", score: 0 },
    ],
    // Confirmed institutional weightage = 6 (max 6 * 5 = 30), giving YEAR_4 total max = 100.
    applicability: [
      { category: "YEAR_4", weightage: 6.0, maxWeightedScore: 30.0, weightageVerified: true, displayOrder: 4 },
    ],
  },

  // ---- COMMON TUTOR QUESTIONS (H8..H11, weightage = 0.50 each, 5 options without Not Applicable) ----
  {
    questionCode: "H8",
    sectionTitle: TUTOR_SECTION_TITLE,
    questionText: "Maintaining discipline",
    evaluationType: "TUTOR",
    displayOrder: 9,
    options: COMMON_TUTOR_OPTIONS,
    applicability: [
      { category: "YEAR_2", weightage: 0.5, maxWeightedScore: 2.5, weightageVerified: true, displayOrder: 7 },
      { category: "YEAR_3", weightage: 0.5, maxWeightedScore: 2.5, weightageVerified: true, displayOrder: 7 },
      { category: "YEAR_4", weightage: 0.5, maxWeightedScore: 2.5, weightageVerified: true, displayOrder: 5 },
    ],
  },
  {
    questionCode: "H9",
    sectionTitle: TUTOR_SECTION_TITLE,
    questionText: "Interpersonal relationship",
    evaluationType: "TUTOR",
    displayOrder: 10,
    options: COMMON_TUTOR_OPTIONS,
    applicability: [
      { category: "YEAR_2", weightage: 0.5, maxWeightedScore: 2.5, weightageVerified: true, displayOrder: 8 },
      { category: "YEAR_3", weightage: 0.5, maxWeightedScore: 2.5, weightageVerified: true, displayOrder: 8 },
      { category: "YEAR_4", weightage: 0.5, maxWeightedScore: 2.5, weightageVerified: true, displayOrder: 6 },
    ],
  },
  {
    questionCode: "H10",
    sectionTitle: TUTOR_SECTION_TITLE,
    questionText: "Volunteering",
    evaluationType: "TUTOR",
    displayOrder: 11,
    options: COMMON_TUTOR_OPTIONS,
    applicability: [
      { category: "YEAR_2", weightage: 0.5, maxWeightedScore: 2.5, weightageVerified: true, displayOrder: 9 },
      { category: "YEAR_3", weightage: 0.5, maxWeightedScore: 2.5, weightageVerified: true, displayOrder: 9 },
      { category: "YEAR_4", weightage: 0.5, maxWeightedScore: 2.5, weightageVerified: true, displayOrder: 7 },
    ],
  },
  {
    questionCode: "H11",
    sectionTitle: TUTOR_SECTION_TITLE,
    questionText: "LMS Monitoring",
    evaluationType: "TUTOR",
    displayOrder: 12,
    options: COMMON_TUTOR_OPTIONS,
    applicability: [
      { category: "YEAR_2", weightage: 0.5, maxWeightedScore: 2.5, weightageVerified: true, displayOrder: 10 },
      { category: "YEAR_3", weightage: 0.5, maxWeightedScore: 2.5, weightageVerified: true, displayOrder: 10 },
      { category: "YEAR_4", weightage: 0.5, maxWeightedScore: 2.5, weightageVerified: true, displayOrder: 8 },
    ],
  },
];

export async function ensureHodEvalTables(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS hod_eval_questions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      question_code VARCHAR(32) NOT NULL,
      section_title VARCHAR(255) NOT NULL,
      question_text TEXT NOT NULL,
      evaluation_type VARCHAR(32) NOT NULL,
      display_order INT NOT NULL DEFAULT 0,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      question_set_version VARCHAR(32) NOT NULL DEFAULT 'HOD_TUTOR_V2',
      UNIQUE KEY uniq_hod_q_ver_code (question_set_version, question_code)
    ) ENGINE=InnoDB;
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS hod_eval_options (
      id INT AUTO_INCREMENT PRIMARY KEY,
      question_id INT NOT NULL,
      option_text TEXT NOT NULL,
      raw_score DECIMAL(8,2) NOT NULL,
      display_order INT NOT NULL DEFAULT 0,
      UNIQUE KEY uniq_hod_opt_q_order (question_id, display_order),
      FOREIGN KEY (question_id) REFERENCES hod_eval_questions(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS hod_eval_applicability (
      id INT AUTO_INCREMENT PRIMARY KEY,
      question_id INT NOT NULL,
      tutorship_category VARCHAR(32) NOT NULL,
      appraisal_cycle VARCHAR(32) NOT NULL DEFAULT 'ALL',
      question_set_version VARCHAR(32) NOT NULL DEFAULT 'HOD_TUTOR_V2',
      weightage DECIMAL(8,2) NULL,
      max_weighted_score DECIMAL(8,2) NULL,
      weightage_verified TINYINT(1) NOT NULL DEFAULT 1,
      display_order INT NOT NULL DEFAULT 0,
      UNIQUE KEY uniq_hod_app (question_id, tutorship_category, appraisal_cycle, question_set_version),
      FOREIGN KEY (question_id) REFERENCES hod_eval_questions(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS hod_evaluation_responses (
      id INT AUTO_INCREMENT PRIMARY KEY,
      evaluation_id INT NOT NULL,
      faculty_id VARCHAR(50) NOT NULL,
      appraisal_cycle VARCHAR(32) NOT NULL DEFAULT '2025-26',
      hod_evaluator_id VARCHAR(50) NOT NULL,
      tutorship_category VARCHAR(32) NOT NULL,
      question_id INT NOT NULL,
      question_code VARCHAR(32) NOT NULL,
      question_text TEXT NOT NULL,
      selected_option_id INT NOT NULL,
      selected_option_text TEXT NOT NULL,
      raw_score DECIMAL(8,2) NOT NULL,
      applied_weightage DECIMAL(8,2) NOT NULL,
      weighted_score DECIMAL(8,2) NOT NULL,
      max_weighted_score DECIMAL(8,2) NOT NULL,
      question_set_version VARCHAR(32) NOT NULL,
      created_at VARCHAR(100) NOT NULL,
      updated_at VARCHAR(100) NOT NULL,
      UNIQUE KEY uniq_hod_resp_eval_q (evaluation_id, question_id),
      INDEX idx_hod_resp_fac_cycle (faculty_id, appraisal_cycle),
      FOREIGN KEY (evaluation_id) REFERENCES hod_evaluations(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);
}

export async function migrateHodTutorQuestions(existingDb = null) {
  const db = existingDb || (await getDbPool());
  await ensureHodEvalTables(db);

  const conn = await db.getConnection();
  let questionsUpserted = 0;
  let optionsUpserted = 0;
  let applicabilityUpserted = 0;

  try {
    await conn.beginTransaction();

    for (const q of HOD_QUESTIONS_SEED) {
      await conn.query(
        `INSERT INTO hod_eval_questions
           (question_code, section_title, question_text, evaluation_type, display_order, is_active, question_set_version)
         VALUES (?, ?, ?, ?, ?, 1, ?)
         ON DUPLICATE KEY UPDATE
           section_title = VALUES(section_title),
           question_text = VALUES(question_text),
           evaluation_type = VALUES(evaluation_type),
           display_order = VALUES(display_order),
           is_active = VALUES(is_active)`,
        [
          q.questionCode,
          q.sectionTitle,
          q.questionText,
          q.evaluationType,
          q.displayOrder,
          HOD_QUESTION_SET_VERSION,
        ]
      );
      questionsUpserted++;

      const [[qRow]] = await conn.query(
        "SELECT id FROM hod_eval_questions WHERE question_set_version = ? AND question_code = ?",
        [HOD_QUESTION_SET_VERSION, q.questionCode]
      );
      const questionId = qRow.id;

      // Remove any extra stale options beyond current seed count
      await conn.query(
        "DELETE FROM hod_eval_options WHERE question_id = ? AND display_order > ?",
        [questionId, q.options.length]
      );

      for (let idx = 0; idx < q.options.length; idx++) {
        const opt = q.options[idx];
        await conn.query(
          `INSERT INTO hod_eval_options (question_id, option_text, raw_score, display_order)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             option_text = VALUES(option_text),
             raw_score = VALUES(raw_score)`,
          [questionId, opt.text, Number(opt.score), idx + 1]
        );
        optionsUpserted++;
      }

      for (const app of q.applicability) {
        await conn.query(
          `INSERT INTO hod_eval_applicability
             (question_id, tutorship_category, appraisal_cycle, question_set_version, weightage, max_weighted_score, weightage_verified, display_order)
           VALUES (?, ?, 'ALL', ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             weightage = VALUES(weightage),
             max_weighted_score = VALUES(max_weighted_score),
             weightage_verified = VALUES(weightage_verified),
             display_order = VALUES(display_order)`,
          [
            questionId,
            app.category,
            HOD_QUESTION_SET_VERSION,
            app.weightage,
            app.maxWeightedScore,
            app.weightageVerified ? 1 : 0,
            app.displayOrder,
          ]
        );
        applicabilityUpserted++;
      }
    }

    await conn.commit();
    return {
      version: HOD_QUESTION_SET_VERSION,
      questionsUpserted,
      optionsUpserted,
      applicabilityUpserted,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

if (process.argv[1] && process.argv[1].endsWith("migrateHodTutorQuestions.js")) {
  migrateHodTutorQuestions()
    .then((summary) => {
      console.log("HOD Tutorship Question Bank Migration Summary:", JSON.stringify(summary, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("HOD Tutorship migration failed:", err);
      process.exit(1);
    });
}
