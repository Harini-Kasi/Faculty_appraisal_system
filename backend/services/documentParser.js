import mammoth from "mammoth";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
let cachedPdfParse = null;

function loadPdfParse() {
  if (cachedPdfParse) return cachedPdfParse;
  if (typeof globalThis.DOMMatrix === "undefined") {
    globalThis.DOMMatrix = class DOMMatrix {};
  }
  if (typeof globalThis.ImageData === "undefined") {
    globalThis.ImageData = class ImageData {};
  }
  if (typeof globalThis.Path2D === "undefined") {
    globalThis.Path2D = class Path2D {};
  }
  cachedPdfParse = require("pdf-parse");
  return cachedPdfParse;
}

/**
 * Extract raw text from file buffer based on mimetype / filename
 */
export async function extractTextFromFile(buffer, filename, mimetype) {
  const ext = (filename.split(".").pop() || "").toLowerCase();

  if (ext === "docx" || mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    const result = await mammoth.extractRawText({ buffer });
    return result.value || "";
  } else if (ext === "pdf" || mimetype === "application/pdf") {
    const pdfMod = loadPdfParse();
    if (typeof pdfMod === "function") {
      const pdfData = await pdfMod(buffer);
      return pdfData.text || "";
    }
    if (pdfMod && typeof pdfMod.PDFParse === "function") {
      const parser = new pdfMod.PDFParse({ data: buffer });
      const pdfData = await parser.getText();
      return pdfData.text || "";
    }
    throw new Error("PDF parser module is unavailable.");
  } else if (ext === "txt" || mimetype.startsWith("text/")) {
    return buffer.toString("utf-8");
  } else if (ext === "doc") {
    const result = await mammoth.extractRawText({ buffer }).catch(() => null);
    if (result && result.value) return result.value;
    return buffer.toString("utf-8");
  }

  throw new Error("Unsupported file format. Please upload a Word (.docx/.doc), PDF (.pdf), or Text file.");
}

/**
 * Parse raw extracted text into structured Question objects
 */
export function parseTextToQuestions(rawText) {
  if (!rawText || !rawText.trim()) {
    return [];
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const questions = [];
  let currentSection = "";
  let currentSubsection = "";
  let currentGroup = "";

  let currentQ = null;

  function finalizeCurrentQ() {
    if (!currentQ) return;
    if (!currentQ.text || !currentQ.text.trim()) return;

    // Ensure options exist
    if (!currentQ.options || currentQ.options.length === 0) {
      currentQ.options = [
        { text: "Needs Improvement", score: 1 },
        { text: "Satisfactory", score: 2 },
        { text: "Good", score: 3 },
        { text: "Excellent", score: 4 },
      ];
    } else if (currentQ.options.length === 1) {
      currentQ.options.push({ text: "Satisfactory / N/A", score: 0 });
    }

    questions.push({
      id: -(questions.length + 1),
      sectionCode: "",
      sectionLabel: currentQ.sectionLabel || currentSection || "General Evaluation",
      subsectionCode: "",
      subsectionLabel: currentQ.subsectionLabel || currentSubsection || "",
      groupCode: "",
      groupLabel: currentQ.groupLabel || currentGroup || "",
      text: currentQ.text.trim(),
      weightage: currentQ.weightage || 1,
      options: currentQ.options.map((opt, idx) => ({
        text: opt.text.trim(),
        score: typeof opt.score === "number" && !isNaN(opt.score) ? opt.score : idx + 1,
      })),
    });

    currentQ = null;
  }

  const sectionRegex = /^(?:Section|SECTION|Part|PART|Category|CATEGORY)[\s\:\-\d]*[\:\-\.\s]+(.+)/i;
  const subsectionRegex = /^(?:Subsection|SUBSECTION|Sub-category|SUBCATEGORY)[\s\:\-\d]*[\:\-\.\s]+(.+)/i;
  const groupRegex = /^(?:Group|GROUP)[\s\:\-\d]*[\:\-\.\s]+(.+)/i;
  const weightageRegex = /(?:Weightage|Weight|Marks|Points)\s*[\:\=]?\s*(\d+(?:\.\d+)?)/i;

  // Question start regex: 1. , Q1. , Question 1: , 1) , 1 - , etc.
  const questionStartRegex = /^(?:Q(?:uestion)?\.?\s*\d+[\.\:\)\-]?|\d+[\.\:\)\-])\s*(.+)/i;
  const optionRegex = /^(?:[a-eA-E][\.\:\)]|[\-\*\•]|Option\s*\d*[\:\=]?)\s*(.+)/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check Section
    const secMatch = line.match(sectionRegex);
    if (secMatch) {
      finalizeCurrentQ();
      currentSection = secMatch[1].trim();
      currentSubsection = "";
      currentGroup = "";
      continue;
    }

    // Check Subsection
    const subsecMatch = line.match(subsectionRegex);
    if (subsecMatch) {
      finalizeCurrentQ();
      currentSubsection = subsecMatch[1].trim();
      currentGroup = "";
      continue;
    }

    // Check Group
    const grpMatch = line.match(groupRegex);
    if (grpMatch) {
      finalizeCurrentQ();
      currentGroup = grpMatch[1].trim();
      continue;
    }

    // Check Weightage inside or before question
    const weightMatch = line.match(weightageRegex);
    if (weightMatch) {
      const weightVal = parseFloat(weightMatch[1]);
      if (currentQ && !isNaN(weightVal)) {
        currentQ.weightage = weightVal;
        continue;
      }
    }

    // Check Question Start
    const qMatch = line.match(questionStartRegex);
    if (qMatch) {
      finalizeCurrentQ();
      let qText = qMatch[1].trim();

      // Check if line also has embedded weightage like "Question text? [Weightage: 5]"
      let weightage = 1;
      const inlineWeight = qText.match(weightageRegex);
      if (inlineWeight) {
        weightage = parseFloat(inlineWeight[1]) || 1;
        qText = qText.replace(weightageRegex, "").trim();
      }

      currentQ = {
        sectionLabel: currentSection,
        subsectionLabel: currentSubsection,
        groupLabel: currentGroup,
        text: qText,
        weightage: weightage,
        options: [],
      };
      continue;
    }

    // If we have a current question, check for Option or continuation of question text
    if (currentQ) {
      const optMatch = line.match(optionRegex);
      if (optMatch) {
        const fullOptStr = optMatch[1].trim();
        let score = null;
        let optText = fullOptStr;

        // Matches ending like: (10 pts), (10 marks), (Score: 10), - 10, (10)
        const scoreMatch = fullOptStr.match(/(?:[\-\|\(\[]?\s*(?:score|marks|points|pts)?\s*[\:\=]?\s*(\d+(?:\.\d+)?)\s*(?:marks|points|pts|\)|\])?)$/i);
        if (scoreMatch) {
          const parsedScore = parseFloat(scoreMatch[1]);
          if (!isNaN(parsedScore)) {
            score = parsedScore;
            // Remove score suffix if it was cleanly formatted at the end
            const cleaned = fullOptStr.replace(/(?:[\-\|\(\[]?\s*(?:score|marks|points|pts)?\s*[\:\=]?\s*\d+(?:\.\d+)?\s*(?:marks|points|pts|\)|\])?)$/i, "").trim();
            if (cleaned.length > 0) {
              optText = cleaned;
            }
          }
        }

        currentQ.options.push({
          text: optText,
          score: score !== null ? score : currentQ.options.length + 1,
        });
        continue;
      }

      // If line ends with "?" and we don't have options yet, or if it's additional question text line
      if (!currentQ.options.length) {
        currentQ.text += " " + line;
        continue;
      }
    } else {
      // Line is standalone text. If it looks like a question (ends with ?)
      if (line.endsWith("?") || line.toLowerCase().startsWith("question")) {
        finalizeCurrentQ();
        currentQ = {
          sectionLabel: currentSection,
          subsectionLabel: currentSubsection,
          groupLabel: currentGroup,
          text: line,
          weightage: 1,
          options: [],
        };
      }
    }
  }

  finalizeCurrentQ();
  return questions;
}
