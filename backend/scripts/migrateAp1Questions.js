import { getDbPool } from "../config/db.js";

/**
 * Exact Level-1 (AP1) Appraisal Questions from:
 * "Level-1: FACULTY PERFORMANCE APPRAISAL (For APs with one/two years of experience)"
 *
 * Scoped strictly to department = 'Engineering', designation = 'AP1'.
 * tutorshipYear:
 *   null     -> common AP1 question (always shown)
 *   'II_III' -> shown only when II Year or III Year tutorship is selected
 *   'IV'     -> shown only when IV Year tutorship is selected
 */
export const AP1_LEVEL1_QUESTIONS = [
  // ==================== A. SELF APPRAISAL ====================
  {
    sectionCode: "A",
    sectionLabel: "A. Self Appraisal",
    subsectionCode: "A.1",
    subsectionLabel: "A.1 SELF DEVELOPMENT",
    groupCode: "A1.1",
    groupLabel: "A1.1 Knowledge Up gradation",
    tutorshipYear: null,
    text: "Strengthening the knowledge through online courses (like NPTEL and other MOOC offered by premier institutions- Courses with Min of 8Wks)",
    weightage: 2,
    options: [
      { text: "Elite Gold/ Top 5% Topper", score: 5 },
      { text: "Elite Silver", score: 4 },
      { text: "Elite", score: 3 },
      { text: "Scoring", score: 2 },
      { text: "Participation", score: 1 },
    ],
  },
  {
    sectionCode: "A",
    sectionLabel: "A. Self Appraisal",
    subsectionCode: "A.1",
    subsectionLabel: "A.1 SELF DEVELOPMENT",
    groupCode: "A1.2",
    groupLabel: "A1.2 Skill Development",
    tutorshipYear: null,
    text: "Attending FDP for minimum 5 days in Physical Mode- one per year relevant to the courses taught",
    weightage: 2,
    options: [
      { text: "At least one at other states Institution under NIRF Ranking /IITs/NITs", score: 5 },
      { text: "At least one at Anna University and other premier institutions", score: 4 },
      { text: "At least one at Govt/Govt aided institutions", score: 3 },
      { text: "Undergone one FDTP at autonomous and self financing institutions", score: 2 },
      { text: "Undergone one FDTP within NEC only", score: 1 },
    ],
  },
  {
    sectionCode: "A",
    sectionLabel: "A. Self Appraisal",
    subsectionCode: "A.1",
    subsectionLabel: "A.1 SELF DEVELOPMENT",
    groupCode: "A1.2",
    groupLabel: "A1.2 Skill Development",
    tutorshipYear: null,
    text: "Attending Workshop/Seminar/Conference/ for minimum 2 days in Physical Mode- one per year relevant to the courses taught. Universal Human Values Course attended in Physical mode may be considered for 3 Points scale",
    weightage: 2,
    options: [
      { text: "At least one at other states Institution under NIRF Ranking / IITs / NITs", score: 5 },
      { text: "At least one at Anna University and other premier institutions", score: 4 },
      { text: "At least one at Govt /Govt aided institutions", score: 3 },
      { text: "Undergone one Workshop/Seminar/Conference/ at autonomous and self financing institutions", score: 2 },
      { text: "Undergone one Workshop/Seminar/Conference/ within NEC only", score: 1 },
    ],
  },
  {
    sectionCode: "A",
    sectionLabel: "A. Self Appraisal",
    subsectionCode: "A.2",
    subsectionLabel: "A2. ACADEMIC CONTRIBUTION",
    groupCode: "A2.1",
    groupLabel: "A2. Academic Contribution",
    tutorshipYear: null,
    text: "Course file Maintenance (Based on academic auditing)",
    weightage: 2.5,
    options: [
      { text: "Positive comments", score: 5 },
      { text: "No negative remarks", score: 4 },
      { text: "Some negative remarks", score: 3 },
      { text: "Deficiency in documentation", score: 2 },
      { text: "Not properly maintained", score: 1 },
    ],
  },
  {
    sectionCode: "A",
    sectionLabel: "A. Self Appraisal",
    subsectionCode: "A.2",
    subsectionLabel: "A2. ACADEMIC CONTRIBUTION",
    groupCode: "A2.1",
    groupLabel: "A2. Academic Contribution",
    tutorshipYear: null,
    text: "Innovative Teaching methods introduced in the course taught",
    weightage: 2.5,
    options: [
      { text: "Teaching methodology was recognized/ appreciated and published in the institution website", score: 5 },
      { text: "Introduced more than one methodology, having proof and got feedback from students", score: 4 },
      { text: "Introduced minimum of one methodology, having proof and got feedback from students", score: 3 },
      { text: "Introduced minimum of one methodology, having proof but haven’t got feedback from students", score: 2 },
      { text: "Preparing to introduce innovative teaching methods", score: 1 },
    ],
  },
  {
    sectionCode: "A",
    sectionLabel: "A. Self Appraisal",
    subsectionCode: "A.2",
    subsectionLabel: "A2. ACADEMIC CONTRIBUTION",
    groupCode: "A2.1",
    groupLabel: "A2. Academic Contribution",
    tutorshipYear: null,
    text: "Student Project Publication- As a guide",
    weightage: 2.5,
    options: [
      { text: "Published the manuscript in SCOPUS indexed", score: 5 },
      { text: "Presented the paper in International / National level Scopus Indexed Conference", score: 4 },
      { text: "Presented the paper in non Scopus indexed International / National level", score: 3 },
      { text: "Applied for International/National level Scopus Indexed Conference", score: 2 },
      { text: "Guided a UG Project", score: 1 },
    ],
  },
  {
    sectionCode: "A",
    sectionLabel: "A. Self Appraisal",
    subsectionCode: "A.2",
    subsectionLabel: "A2. ACADEMIC CONTRIBUTION",
    groupCode: "A2.1",
    groupLabel: "A2. Academic Contribution",
    tutorshipYear: null,
    text: "Students Project/ Product funding- As a Mentor",
    weightage: 2.5,
    options: [
      { text: "Received fund for the proposal submitted to TNSCST/IE(I)/UGC/Alumni/ New Gen /Hackathon", score: 5 },
      { text: "Submitted a project proposals to TNSCST/IE(I)/ UGC/Alumni /New Gen/ Hackathon", score: 4 },
      { text: "Won in inter/ intra project/product exhibition", score: 3 },
      { text: "Participation in inter/ intra project/product exhibition", score: 2 },
      { text: "Understand the needs and preparing", score: 1 },
    ],
  },
  {
    sectionCode: "A",
    sectionLabel: "A. Self Appraisal",
    subsectionCode: "A.2",
    subsectionLabel: "A2. ACADEMIC CONTRIBUTION",
    groupCode: "A2.1",
    groupLabel: "A2. Academic Contribution",
    tutorshipYear: null,
    text: "Academic Results (Average pass % of the course handled) Theory Only Course / Integrated Course",
    weightage: 2,
    options: [
      { text: "95-100%", score: 5 },
      { text: "90-95%", score: 4 },
      { text: "85-90%", score: 3 },
      { text: "80-85%", score: 2 },
      { text: "75-80%", score: 1 },
    ],
  },
  {
    sectionCode: "A",
    sectionLabel: "A. Self Appraisal",
    subsectionCode: "A.3",
    subsectionLabel: "A.3 INVOLVEMENT IN INSTITUTION AND DEPARTMENT LEVEL ACTIVITY",
    groupCode: "A3.1",
    groupLabel: "A.3 Involvement in Institution and Department Level Activity",
    tutorshipYear: null,
    text: "Contribution towards Department and Institution (Excluding Tutorship- Tutorship Credits are under HOD Evaluation)",
    weightage: 1,
    options: [
      { text: "In charge and Member, Vice versa in both Department level & Institution Level (Association, Technical & Non Technical Club member, BoS, Placement Coordinator ,CoE, ERP, IQAC,FD, Innovation Center, etc..)", score: 5 },
      { text: "Member in Department level / Institution Level or in both Department level & Institution Level portfolio (Association, Technical & Non Technical Club member, BoS, Placement Coordinator, CoE, ERP, IQAC,FD, Innovation Center, etc..", score: 4 },
      { text: "Coordinator/ Convener in Department level and Institution level Programmes (College Day/ Graduation Day/Product Expo/any other Programmes, etc..)", score: 3 },
      { text: "Member in College level committee (College Day/ Graduation Day/Product Expo/any other Programmes, etc..)", score: 2 },
      { text: "Member in Department level committee (FDP/Seminar/Workshop/Conference, etc..)", score: 1 },
    ],
  },
  {
    sectionCode: "A",
    sectionLabel: "A. Self Appraisal",
    subsectionCode: "A.4",
    subsectionLabel: "A4. CONTRIBUTION TOWARDS -SELF AND INSTITUTIONAL DESSIMINATION",
    groupCode: "A4.1",
    groupLabel: "A4. Self and Institutional Dissemination",
    tutorshipYear: null,
    text: "Continuous updation of self growth /achievements and Institutional events and highlights in social media",
    weightage: 1,
    options: [
      { text: "Maintain an active LinkedIn and Instagram/Facebook account by regularly sharing and liking all NEC-related social media posts and Number of LinkedIn posts by faculty about NEC activities in the past 365 days (LNP) >= 40", score: 5 },
      { text: "Maintain an active LinkedIn and Instagram/Facebook account by regularly sharing and liking all NEC-related social media posts and Number of LinkedIn posts by faculty about NEC activities in the past 365 days 25 <= LNP <= 39", score: 4 },
      { text: "Maintain an active LinkedIn and Instagram/Facebook account by regularly sharing and liking all NEC-related social media posts and Number of LinkedIn posts by faculty about NEC activities in the past 365 days 12 <= LNP <= 24", score: 3 },
      { text: "Maintain an active LinkedIn and Instagram/Facebook account by regularly sharing and liking all NEC-related social media posts", score: 2 },
      { text: "Maintain an active LinkedIn and Instagram/Facebook account and liking all NEC-related social media posts", score: 1 },
    ],
  },

  // ==================== B. REVIEW BASED APPRAISAL ====================
  {
    sectionCode: "B",
    sectionLabel: "B. REVIEW BASED APPRAISAL",
    subsectionCode: "B1",
    subsectionLabel: "B1. COMPETENCY IN THE COURSES TAUGHT",
    groupCode: "B1",
    groupLabel: "B1. Competency in the Courses Taught",
    tutorshipYear: null,
    text: "Basic and fundamental knowledge in the course taught",
    weightage: 4,
    options: [
      { text: "Capable of clarifying the doubts in the courses effectively", score: 5 },
      { text: "Capable of delivering the courses effectively", score: 4 },
      { text: "Profound knowledge by gathering support materials", score: 3 },
      { text: "Adequate knowledge by referring the text books", score: 2 },
      { text: "Inadequate knowledge –referring only local author books and notes", score: 1 },
    ],
  },
  {
    sectionCode: "B",
    sectionLabel: "B. REVIEW BASED APPRAISAL",
    subsectionCode: "B1",
    subsectionLabel: "B1. COMPETENCY IN THE COURSES TAUGHT",
    groupCode: "B1",
    groupLabel: "B1. Competency in the Courses Taught",
    tutorshipYear: null,
    text: "Preparedness and involvement in practical/ Integrated/ Experiential learning courses",
    weightage: 4,
    options: [
      { text: "Offering new experiments every year in the level of design of the experiments", score: 5 },
      { text: "Offering the experiments every year in the level of design of the experiments", score: 4 },
      { text: "Offering conventional experiments with modern tools like virtual lab, simulation etc.", score: 3 },
      { text: "Conducting the conventional experiments with clarity", score: 2 },
      { text: "Assisting in conducting experiments", score: 1 },
    ],
  },
  {
    sectionCode: "B",
    sectionLabel: "B. REVIEW BASED APPRAISAL",
    subsectionCode: "B1",
    subsectionLabel: "B1. COMPETENCY IN THE COURSES TAUGHT",
    groupCode: "B1",
    groupLabel: "B1. Competency in the Courses Taught",
    tutorshipYear: null,
    text: "Capability of informing latest developments during content delivery",
    weightage: 3,
    options: [
      { text: "Make the students to read and discuss research articles relevant to COs/POs", score: 5 },
      { text: "Make the students to read and present research articles relevant to COs/POs", score: 4 },
      { text: "Informing research status relevant to Cos/POs", score: 3 },
      { text: "Delivering contents beyond curriculum relevant to COs/POs", score: 2 },
      { text: "Delivering only curriculum contents", score: 1 },
    ],
  },
  {
    sectionCode: "B",
    sectionLabel: "B. REVIEW BASED APPRAISAL",
    subsectionCode: "B2",
    subsectionLabel: "B2. COMPETENCY IN SELECTING CONTENT DELIVERY AND ASSESSMENT TOOLS",
    groupCode: "B2",
    groupLabel: "B2. Competency in Selecting Content Delivery and Assessment Tools",
    tutorshipYear: null,
    text: "Usage of appropriate content delivery methods",
    weightage: 2,
    options: [
      { text: "Innovative content delivery methods declared/presented", score: 5 },
      { text: "Effective use of active and hybrid learning methods", score: 4 },
      { text: "Conventional methods & other appropriate tools", score: 3 },
      { text: "Conventional methods & quality demonstration", score: 2 },
      { text: "Lectures and tutorials (Conventional)", score: 1 },
    ],
  },
  {
    sectionCode: "B",
    sectionLabel: "B. REVIEW BASED APPRAISAL",
    subsectionCode: "B2",
    subsectionLabel: "B2. COMPETENCY IN SELECTING CONTENT DELIVERY AND ASSESSMENT TOOLS",
    groupCode: "B2",
    groupLabel: "B2. Competency in Selecting Content Delivery and Assessment Tools",
    tutorshipYear: null,
    text: "Selection of assessment tools",
    weightage: 2,
    options: [
      { text: "Innovative assessment methods declared/presented", score: 5 },
      { text: "Conventional methods & uncontrolled tests/open book test", score: 4 },
      { text: "Conventional methods & other appropriate tools", score: 3 },
      { text: "Conventional methods & quality assignments", score: 2 },
      { text: "IAT and tutorials (Conventional)", score: 1 },
    ],
  },
  {
    sectionCode: "B",
    sectionLabel: "B. REVIEW BASED APPRAISAL",
    subsectionCode: "B2",
    subsectionLabel: "B2. COMPETENCY IN SELECTING CONTENT DELIVERY AND ASSESSMENT TOOLS",
    groupCode: "B2",
    groupLabel: "B2. Competency in Selecting Content Delivery and Assessment Tools",
    tutorshipYear: null,
    text: "Integrating library in course taught",
    weightage: 2,
    options: [
      { text: "Conducted more than one Time bounded quality assessment (Assignments, Open book test, etc..) utilizing library resources were given evaluated and feedback on library integration was obtained.", score: 5 },
      { text: "Conducted one Time bounded quality assessment (Assignments, Open book test, etc..) utilizing library resources were given evaluated and feedback on library integration was obtained.", score: 4 },
      { text: "Conducted one Time bounded quality assessment (Assignments, Open book test, etc..) utilizing library resources were given and evaluated.", score: 3 },
      { text: "Conducted instruction sessions in library using the library recourses.", score: 2 },
      { text: "Embedded NEC and Anna University e-library books/references in the NEC LMS course page", score: 1 },
    ],
  },
  {
    sectionCode: "B",
    sectionLabel: "B. REVIEW BASED APPRAISAL",
    subsectionCode: "B2",
    subsectionLabel: "B2. COMPETENCY IN SELECTING CONTENT DELIVERY AND ASSESSMENT TOOLS",
    groupCode: "B2",
    groupLabel: "B2. Competency in Selecting Content Delivery and Assessment Tools",
    tutorshipYear: null,
    text: "Practiced Project/Problem based learning skills",
    weightage: 2,
    options: [
      { text: "Conducted and evaluated more than one Project/Problem based learning activities planned for the course taught. Also Identified the strengths and weaknesses of the students", score: 5 },
      { text: "Conducted and evaluated at least one Project/Problem based learning activities planned for the course taught. Also Identified the strengths and weaknesses of the students", score: 4 },
      { text: "Conducted and evaluated at least one Project/Problem based learning activities planned for the course taught", score: 3 },
      { text: "Conducted at least one Project/Problem based learning activities planned for the course taught", score: 2 },
      { text: "Project/Problem based learning activities were planned for the course taught and respective activity was mentioned in the course plan", score: 1 },
    ],
  },
  {
    sectionCode: "B",
    sectionLabel: "B. REVIEW BASED APPRAISAL",
    subsectionCode: "B3",
    subsectionLabel: "3. COMMUNICATION SKILL",
    groupCode: "B3",
    groupLabel: "3. Communication Skill",
    tutorshipYear: null,
    text: "Clarity in delivering the core content as requirement",
    weightage: 1,
    options: [
      { text: "Clear articulation with enthusiasm and confidence", score: 5 },
      { text: "Poised and clear articulation; Proper volume steady rate", score: 4 },
      { text: "Clear articulation but not as polished", score: 3 },
      { text: "Some mumbling; Uneven rate; Little or no expression", score: 2 },
      { text: "Inaudible or too loud; Slow/too fast delivery; Uninterested and monotonic", score: 1 },
    ],
  },

  // ==================== C. HOD/PRINCIPAL EVALUATION (HPE) ====================
  // II Year & III Year Tutors
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1_II_III",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: "II_III",
    text: "Academic Achievements (II yr & III yr Tutors)",
    weightage: 2,
    options: [
      { text: "Making more than 90% the students to achieve the allotted CGPAs", score: 5 },
      { text: "Making more than 80% the students to achieve the allotted CGPAs", score: 4 },
      { text: "Making more than 70% the students to achieve the allotted CGPAs", score: 3 },
      { text: "Making more than 60% the students to achieve the allotted CGPAs", score: 2 },
      { text: "Making more than 50% the students to achieve the allotted CGPAs", score: 1 },
    ],
  },
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1_II_III",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: "II_III",
    text: "Identification and Improving Slow Learners (II yr & III yr Tutors)",
    weightage: 2,
    options: [
      { text: "Identified the learning capability and disability and improved the performances of all slow learners", score: 5 },
      { text: "Identified the learning capability and disability and improved the performances of 50% slow learners", score: 4 },
      { text: "Identified the learning capability and disability and improved the performances of 25% slow learners", score: 3 },
      { text: "Identified all slow learners and efforts taken", score: 2 },
      { text: "Only identified the slow learners", score: 1 },
    ],
  },
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1_II_III",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: "II_III",
    text: "Online courses (II yr to III yr Tutors)",
    weightage: 2,
    options: [
      { text: "Making 80% of the targeted students to complete the online courses", score: 5 },
      { text: "Making 60% of the targeted students to complete the online courses", score: 4 },
      { text: "Making 40% of the targeted students to complete the online courses", score: 3 },
      { text: "Making 20% of the targeted students to complete the online courses", score: 2 },
      { text: "Motivating all students to register for online courses equivalent to elective courses", score: 1 },
    ],
  },
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1_II_III",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: "II_III",
    text: "Encouraging outstanding students for product development activities and paper publication (II yr to III yr Tutors)",
    weightage: 2,
    options: [
      { text: "Making all the targeted students to achieve", score: 5 },
      { text: "Making 80% of the targeted students to achieve", score: 4 },
      { text: "Making 60% of the targeted students to achieve", score: 3 },
      { text: "Making 40% of the targeted students to achieve", score: 2 },
      { text: "Making 20% of the targeted students to achieve", score: 1 },
    ],
  },
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1_II_III",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: "II_III",
    text: "Encouraging the students to participate in national and international events (outside state) (II yr to III yr Tutors)",
    weightage: 2,
    options: [
      { text: "Making all the targeted students to achieve", score: 5 },
      { text: "Making 80% of the targeted students to achieve", score: 4 },
      { text: "Making 60% of the targeted students to achieve", score: 3 },
      { text: "Making 40% of the targeted students to achieve", score: 2 },
      { text: "Making 20% of the targeted students to achieve", score: 1 },
    ],
  },
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1_II_III",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: "II_III",
    text: "Competency training towards career settlement like skill rack, etc. (II yr to III yr Tutors)",
    weightage: 2,
    options: [
      { text: "90% of the Students’ have attended training/coaching for their career requirements", score: 5 },
      { text: "80% of the Students’ have attended training/coaching for their career requirements", score: 4 },
      { text: "70% of the Students’ have attended training/coaching for their career requirements", score: 3 },
      { text: "60% of the Students’ have attended training/coaching for their career requirements", score: 2 },
      { text: "50% of the Students’ have attended training/coaching for their career requirements", score: 1 },
    ],
  },

  // IV Year Tutors
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1_IV",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: "IV",
    text: "Academic Achievements (IV yr Tutors)",
    weightage: 3,
    options: [
      { text: "Making more than 90% the students to achieve the allotted CGPAs", score: 5 },
      { text: "Making more than 80% the students to achieve the allotted CGPAs", score: 4 },
      { text: "Making more than 70% the students to achieve the allotted CGPAs", score: 3 },
      { text: "Making more than 60% the students to achieve the allotted CGPAs", score: 2 },
      { text: "Making more than 50% the students to achieve the allotted CGPAs", score: 1 },
    ],
  },
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1_IV",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: "IV",
    text: "Identification and Improving Slow Learners (IV yr Tutors)",
    weightage: 3,
    options: [
      { text: "Identified the learning capability and disability and improved the performances of all slow learners", score: 5 },
      { text: "Identified the learning capability and disability and improved the performances of 50% slow learners", score: 4 },
      { text: "Identified the learning capability and disability and improved the performances of 25% slow learners", score: 3 },
      { text: "Identified all slow learners and efforts taken", score: 2 },
      { text: "Only identified the slow learners", score: 1 },
    ],
  },
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1_IV",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: "IV",
    text: "Career settlement (Only for IV Year Tutors)",
    weightage: 6,
    options: [
      { text: "90% of the Students’ career is settled by placement and ensured by scoring in competitive exams", score: 5 },
      { text: "80% of the Students’ career is settled by placement and ensured by scoring in competitive exams", score: 4 },
      { text: "70% of the Students’ career is settled by placement and ensured by scoring in competitive exams", score: 3 },
      { text: "60% of the Students’ career is settled by placement and ensured by scoring in competitive exams", score: 2 },
      { text: "50% of the Students’ career is settled by placement and ensured by scoring in competitive exams", score: 1 },
    ],
  },

  // Common Section C (H8..H11)
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: null,
    text: "Maintaining discipline",
    weightage: 2,
    options: [
      { text: "Excellent", score: 5 },
      { text: "Very good", score: 4 },
      { text: "Good", score: 3 },
      { text: "Satisfactory", score: 2 },
      { text: "Low", score: 1 },
    ],
  },
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: null,
    text: "Interpersonal relationship",
    weightage: 2,
    options: [
      { text: "Excellent", score: 5 },
      { text: "Very good", score: 4 },
      { text: "Good", score: 3 },
      { text: "Satisfactory", score: 2 },
      { text: "Low", score: 1 },
    ],
  },
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: null,
    text: "Volunteering",
    weightage: 2,
    options: [
      { text: "Excellent", score: 5 },
      { text: "Very good", score: 4 },
      { text: "Good", score: 3 },
      { text: "Satisfactory", score: 2 },
      { text: "Low", score: 1 },
    ],
  },
  {
    sectionCode: "C",
    sectionLabel: "C. HOD/Principal Evaluation (HPE)",
    subsectionCode: "C1",
    subsectionLabel: "C1. Transforming students’ potential as a Tutor",
    groupCode: "C1",
    groupLabel: "C1. Transforming students’ potential as a Tutor",
    tutorshipYear: null,
    text: "LMS Monitoring",
    weightage: 2,
    options: [
      { text: "Excellent", score: 5 },
      { text: "Very good", score: 4 },
      { text: "Good", score: 3 },
      { text: "Satisfactory", score: 2 },
      { text: "Low", score: 1 },
    ],
  },

  // ==================== D. STUDENT FEEDBACK (SF) ====================
  {
    sectionCode: "D",
    sectionLabel: "D. Student feedback (SF)",
    subsectionCode: "D1",
    subsectionLabel: "D. Student feedback (SF)",
    groupCode: "D1",
    groupLabel: "D. Student feedback (SF)",
    tutorshipYear: null,
    text: "Student feedback (SF)",
    weightage: 20,
    options: [
      { text: "90-100%", score: 5 },
      { text: "80-90%", score: 4 },
      { text: "70-80%", score: 3 },
      { text: "60-70%", score: 2 },
      { text: "50-60%", score: 1 },
    ],
  },
];

function normalizeLabelForDedup(label) {
  return String(label || "")
    .trim()
    .replace(/^(?:[A-Z]\s*[-.]?\s*\d+(?:\.\d+)?|[A-Z]\s*\d*|\d+)(?:[.):-]\s*|\s+)/i, "")
    .replace(/[^a-z0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

// Suppress redundant groupLabel values that duplicate subsectionLabel/sectionLabel
// and ensure every AP1 question includes the "Not Applicable" (score = 0) option.
for (const q of AP1_LEVEL1_QUESTIONS) {
  const normGrp = normalizeLabelForDedup(q.groupLabel);
  const normSub = normalizeLabelForDedup(q.subsectionLabel);
  const normSec = normalizeLabelForDedup(q.sectionLabel);
  if (normGrp && (normGrp === normSub || normGrp === normSec)) {
    q.groupLabel = null;
  }
  const hasNa = q.options.some((o) => Number(o.score) === 0 && /not applicable/i.test(o.text));
  if (!hasNa) {
    q.options.push({ text: "Not Applicable", score: 0 });
  }
}

/**
 * Safely migrate Engineering/AP1 questions to the exact Level-1 PDF criteria
 * without modifying any other designation, department, or existing submission.
 */
export async function migrateAp1Questions() {
  const db = await getDbPool();

  try {
    await db.query("ALTER TABLE questions ADD COLUMN tutorship_year VARCHAR(30) DEFAULT NULL");
  } catch {}

  const [existing] = await db.query(
    "SELECT id, text, group_label FROM questions WHERE department = 'Engineering' AND designation = 'AP1' ORDER BY order_index ASC, id ASC"
  );

  // Idempotency check: verify length, KPI1 text, clean group_labels, and 6 options incl. Not Applicable
  const hasKpi1 = existing.some((q) => q.text.startsWith("Strengthening the knowledge through online courses"));
  let allOptionsSynced = false;
  if (hasKpi1 && existing.length === AP1_LEVEL1_QUESTIONS.length) {
    const groupLabelsMatch = existing.every((row, idx) => (row.group_label || null) === (AP1_LEVEL1_QUESTIONS[idx].groupLabel || null));
    if (groupLabelsMatch) {
      const qIds = existing.map((r) => r.id);
      const [optStats] = await db.query(
        `SELECT question_id, COUNT(*) AS cnt, MAX(CASE WHEN LOWER(text) = 'not applicable' AND score = 0 THEN 1 ELSE 0 END) AS has_na
         FROM options WHERE question_id IN (?) GROUP BY question_id`,
        [qIds]
      );
      allOptionsSynced =
        optStats.length === existing.length &&
        optStats.every((s) => Number(s.cnt) === 6 && Number(s.has_na) === 1);
    }
  }
  if (allOptionsSynced) {
    return;
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    for (let i = 0; i < AP1_LEVEL1_QUESTIONS.length; i++) {
      const q = AP1_LEVEL1_QUESTIONS[i];
      let questionId;

      if (i < existing.length) {
        // Reuse existing AP1 row ID in-place (no deletes, no duplicates)
        questionId = existing[i].id;
        await connection.query(
          `UPDATE questions SET
             section_code = ?, section_label = ?, subsection_code = ?, subsection_label = ?,
             group_code = ?, group_label = ?, tutorship_year = ?, text = ?, weightage = ?, order_index = ?
           WHERE id = ? AND department = 'Engineering' AND designation = 'AP1'`,
          [
            q.sectionCode,
            q.sectionLabel,
            q.subsectionCode,
            q.subsectionLabel,
            q.groupCode,
            q.groupLabel,
            q.tutorshipYear,
            q.text,
            q.weightage,
            i,
            questionId,
          ]
        );
      } else {
        const [qRes] = await connection.query(
          `INSERT INTO questions
             (department, designation, section_code, section_label, subsection_code, subsection_label,
              group_code, group_label, tutorship_year, text, weightage, order_index)
           VALUES ('Engineering', 'AP1', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            q.sectionCode,
            q.sectionLabel,
            q.subsectionCode,
            q.subsectionLabel,
            q.groupCode,
            q.groupLabel,
            q.tutorshipYear,
            q.text,
            q.weightage,
            i,
          ]
        );
        questionId = qRes.insertId;
      }

      // Sync options in-place for this questionId
      const [existingOpts] = await connection.query(
        "SELECT id FROM options WHERE question_id = ? ORDER BY order_index ASC, id ASC",
        [questionId]
      );

      for (let j = 0; j < q.options.length; j++) {
        const opt = q.options[j];
        if (j < existingOpts.length) {
          await connection.query(
            "UPDATE options SET text = ?, score = ?, order_index = ? WHERE id = ?",
            [opt.text, opt.score, j, existingOpts[j].id]
          );
        } else {
          await connection.query(
            "INSERT INTO options (question_id, text, score, order_index) VALUES (?, ?, ?, ?)",
            [questionId, opt.text, opt.score, j]
          );
        }
      }

      // Remove extra leftover options if existing row had more than 5 (not expected here, safe guard)
      for (let j = q.options.length; j < existingOpts.length; j++) {
        await connection.query("DELETE FROM options WHERE id = ?", [existingOpts[j].id]);
      }
    }

    await connection.commit();
    console.log(`✅ AP1 Level-1 questions synchronized (${AP1_LEVEL1_QUESTIONS.length} questions).`);
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

if (process.argv[1] && process.argv[1].endsWith("migrateAp1Questions.js")) {
  migrateAp1Questions()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ AP1 migration failed:", err);
      process.exit(1);
    });
}
