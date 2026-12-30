const PDFJS_BASE = new URL("./vendor/pdfjs-6.5.438/", import.meta.url);
const PDFJS_URL = new URL("build/pdf.mjs", PDFJS_BASE);
const PDFJS_WORKER_URL = new URL("build/pdf.worker.mjs", PDFJS_BASE);
const ANSWER_MARKS = /[✓✔☑✅]/u;

function findAnswerKey(text) {
  const start = text.search(/(?:^|\n)\s*(?:answer\s*key|answer\s*sheet|correct\s*answers?)\b/i);
  if (start < 0) return new Map();

  const key = new Map();
  const pattern = /(?:Q(?:uestion)?\s*)?(\d{1,3})(?:\s*[-:.)]\s*|\s+)([A-D1-4])\b/gi;
  for (const match of text.slice(start).matchAll(pattern)) {
    const questionNumber = Number(match[1]);
    const value = match[2].toUpperCase();
    key.set(questionNumber, /^[1-4]$/.test(value) ? Number(value) - 1 : value.charCodeAt(0) - 65);
  }
  return key;
}

export function parseMcqPdfText(sourceText) {
  const text = sourceText.replace(/\r/g, "").replace(/\u00a0/g, " ");
  const answerKey = findAnswerKey(text);
  const keyStart = text.search(/(?:^|\n)\s*(?:answer\s*key|answer\s*sheet|correct\s*answers?)\b/i);
  const questionText = keyStart < 0 ? text : text.slice(0, keyStart);
  const starts = Array.from(questionText.matchAll(/(?:^|\n)\s*(?:Q(?:uestion)?\s*)?(\d{1,3})\s*[.):]\s+/gi));

  if (!starts.length) {
    throw new Error("No numbered questions found. Use a text-based PDF with questions numbered on separate lines.");
  }

  const imported = [];
  for (let questionIndex = 0; questionIndex < starts.length; questionIndex += 1) {
    const start = starts[questionIndex];
    const next = starts[questionIndex + 1];
    const segmentEnd = next ? next.index : questionText.length;
    const segment = questionText.slice(start.index, segmentEnd);
    const stemStart = start.index + start[0].length;
    const optionPattern = /(?:^|\n)\s*(?:Option\s*([1-4])\s*[:.)]|(?:\(([A-D])\)|([A-D])\s*[.)]))\s*/gi;
    const optionsFound = Array.from(segment.matchAll(optionPattern));
    const number = Number(start[1]);

    if (optionsFound.length !== 4) {
      throw new Error(`Question ${number}: expected four clearly labelled options, found ${optionsFound.length}.`);
    }

    const explanationMatch = segment.match(/(?:^|\n)\s*(?:Explanation|Rationale)\s*[:\-]\s*([\s\S]*)$/i);
    const inlineAnswerMatch = segment.match(/\b(?:Correct\s*)?Answer\s*[:\-]\s*([A-D1-4])\b/i);
    const options = [];
    let markedAnswer;

    optionsFound.forEach((optionMatch, optionPosition) => {
      const optionNumber = optionMatch[1];
      const optionLetter = optionMatch[2] || optionMatch[3];
      const optionIndex = optionNumber
        ? Number(optionNumber) - 1
        : optionLetter.toUpperCase().charCodeAt(0) - 65;
      const bodyStart = optionMatch.index + optionMatch[0].length;
      const bodyEnd = optionsFound[optionPosition + 1]?.index ?? segment.length;
      let label = segment.slice(bodyStart, bodyEnd).trim();
      const isMarked = ANSWER_MARKS.test(label);
      if (isMarked) markedAnswer = optionIndex;
      label = label.replace(/[✓✔☑✅]/gu, "").replace(/\b(?:Correct\s*)?Answer\s*[:\-].*$/i, "").trim();
      if (explanationMatch) label = label.replace(/(?:Explanation|Rationale)\s*[:\-][\s\S]*$/i, "").trim();
      options.push({ index: optionIndex, label });
    });

    options.sort((left, right) => left.index - right.index);
    if (options.some((option, index) => option.index !== index || !option.label)) {
      throw new Error(`Question ${number}: options must be labelled A–D or 1–4 with non-empty text.`);
    }

    const answerIndex = inlineAnswerMatch
      ? (/^[1-4]$/.test(inlineAnswerMatch[1]) ? Number(inlineAnswerMatch[1]) - 1 : inlineAnswerMatch[1].toUpperCase().charCodeAt(0) - 65)
      : answerKey.get(number) ?? markedAnswer;
    if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex > 3) {
      throw new Error(`Question ${number}: no correct answer found. Add an answer key or mark the correct option with a check mark.`);
    }

    const firstOption = optionsFound[0].index;
    const question = segment.slice(stemStart - start.index, firstOption).trim();
    if (!question) throw new Error(`Question ${number}: question text is empty.`);
    const explanation = explanationMatch?.[1]?.trim() || "The source PDF did not include an explanation for this question.";
    imported.push([question, options.map((option) => option.label), answerIndex, explanation, "Imported PDF"]);
  }

  return imported;
}

export async function importMcqPdf(file) {
  if (!file || file.type !== "application/pdf") throw new Error("Choose a PDF file to import.");
  if (file.size > 20 * 1024 * 1024) throw new Error("PDF is larger than the 20 MB import limit.");

  const pdfjs = await import(PDFJS_URL.href);
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL.href;
  const document = await pdfjs.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
    cMapUrl: new URL("web/cmaps/", PDFJS_BASE).href,
    cMapPacked: true,
    standardFontDataUrl: new URL("web/standard_fonts/", PDFJS_BASE).href
  }).promise;
  if (document.numPages > 250) throw new Error("PDF is over the 250-page import limit.");

  const pageText = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    let text = "";
    let previousY;
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const y = Math.round(item.transform[5]);
      if (previousY !== undefined && y !== previousY && !text.endsWith("\n")) text += "\n";
      text += item.str;
      text += item.hasEOL ? "\n" : " ";
      previousY = y;
    }
    pageText.push(text);
  }

  const extractedText = pageText.join("\n").trim();
  if (!extractedText) {
    throw new Error("No selectable text was found. Scanned/image-only PDFs need OCR and are not supported.");
  }
  return parseMcqPdfText(extractedText);
}
