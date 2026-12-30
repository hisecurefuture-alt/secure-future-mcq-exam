import assert from "node:assert/strict";
import test from "node:test";
import { parseMcqPdfText } from "../pdf-import.mjs";

test("imports a four-option question with a marked correct answer", () => {
  const questions = parseMcqPdfText([
    "1. Which option is correct?",
    "Option 1: First",
    "Option 2: Second ✓",
    "Option 3: Third",
    "Option 4: Fourth"
  ].join("\n"));

  assert.equal(questions.length, 1);
  assert.deepEqual(questions[0][1], ["First", "Second", "Third", "Fourth"]);
  assert.equal(questions[0][2], 1);
});

test("imports letter-labelled options with a separate numbered answer key", () => {
  const questions = parseMcqPdfText([
    "1. First question?",
    "A. Alpha",
    "B. Beta",
    "C. Gamma",
    "D. Delta",
    "2. Second question?",
    "Option 1: One",
    "Option 2: Two",
    "Option 3: Three",
    "Option 4: Four",
    "Answer Key:",
    "1-B 2-4"
  ].join("\n"));

  assert.equal(questions.length, 2);
  assert.equal(questions[0][2], 1);
  assert.equal(questions[1][2], 3);
});

test("rejects a question without a marked answer or answer key", () => {
  const text = [
    "1. Which option is correct?",
    "A. First",
    "B. Second",
    "C. Third",
    "D. Fourth"
  ].join("\n");

  assert.throws(() => parseMcqPdfText(text), /no correct answer found/i);
});
