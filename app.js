(() => {
  "use strict";

  const totalDuration = 100 * 60;
  const questionDuration = 30;
  const letters = ["A", "B", "C", "D"];
  const byId = (id) => document.getElementById(id);
  let questionBank = QUESTIONS;
  const state = {
    index: 0,
    answers: new Map(),
    marked: new Set(),
    questionDeadline: 0,
    overallDeadline: 0,
    timer: null,
    started: false,
    finished: false
  };

  function validateQuestionBank(items) {
    if (!Array.isArray(items) || items.length === 0 || items.some((item) =>
      !Array.isArray(item) || item.length < 5 || typeof item[0] !== "string" || !item[0].trim() ||
      !Array.isArray(item[1]) || item[1].length !== 4 || item[1].some((option) => typeof option !== "string" || !option.trim()) ||
      !Number.isInteger(item[2]) || item[2] < 0 || item[2] > 3 || typeof item[3] !== "string" || !item[3].trim())) {
      throw new Error("The question bank must contain questions with four options, a correct answer and an explanation.");
    }
  }
  validateQuestionBank(questionBank);

  const formatTime = (seconds) => {
    const safeSeconds = Math.max(0, Math.ceil(seconds));
    return `${String(Math.floor(safeSeconds / 60)).padStart(2, "0")}:${String(safeSeconds % 60).padStart(2, "0")}`;
  };
  const remaining = (deadline) => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));

  function renderQuestion() {
    const [text, options, correctIndex, explanation, topic] = questionBank[state.index];
    const selectedIndex = state.answers.get(state.index);
    byId("qnum").textContent = String(state.index + 1).padStart(2, "0");
    byId("qtotal").textContent = `/ ${String(questionBank.length).padStart(2, "0")}`;
    byId("topic").textContent = topic.toUpperCase();
    byId("question").textContent = text;
    byId("options").replaceChildren();

    options.forEach((label, optionIndex) => {
      const button = document.createElement("button");
      button.type = "button";
      const isSelected = selectedIndex === optionIndex;
      button.className = `option${isSelected ? " selected" : ""}`;
      if (selectedIndex !== undefined && optionIndex === correctIndex) button.classList.add("is-correct");
      if (isSelected && selectedIndex !== correctIndex) button.classList.add("is-wrong");
      button.setAttribute("aria-pressed", String(isSelected));
      button.setAttribute("aria-label", `${letters[optionIndex]}. ${label}${selectedIndex !== undefined && optionIndex === correctIndex ? ", correct answer" : ""}${isSelected && selectedIndex !== correctIndex ? ", your answer" : ""}`);
      button.innerHTML = `<span class="option-letter">${letters[optionIndex]}</span><span class="option-label"></span>`;
      button.querySelector(".option-label").textContent = label;
      button.addEventListener("click", () => {
        state.answers.set(state.index, optionIndex);
        renderQuestion();
        renderPalette();
      });
      byId("options").append(button);
    });
    renderFeedback(selectedIndex, correctIndex, options, explanation, topic);

    byId("prev").disabled = state.index === 0;
    byId("next").querySelector("span").textContent = state.index === questionBank.length - 1 ? "Review & Submit" : "Save & Next";
    const isMarked = state.marked.has(state.index);
    byId("mark").classList.toggle("is-marked", isMarked);
    byId("mark").setAttribute("aria-pressed", String(isMarked));
    byId("mark").querySelector("span").textContent = isMarked ? "Remove review mark" : "Mark for review";
    renderPalette();
    renderStats();
  }

  function renderFeedback(selectedIndex, correctIndex, options, explanation, topic) {
    const feedback = byId("feedback");
    feedback.replaceChildren();
    feedback.className = "answer-feedback hidden";
    if (selectedIndex === undefined) return;

    const isCorrect = selectedIndex === correctIndex;
    feedback.className = `answer-feedback ${isCorrect ? "is-correct" : "is-wrong"}`;
    const heading = document.createElement("strong");
    heading.className = "feedback-heading";
    heading.textContent = isCorrect ? "Correct · +1 mark" : "Incorrect · −0.25 mark";
    const answer = document.createElement("p");
    answer.className = "feedback-answer";
    answer.textContent = `Correct answer: ${letters[correctIndex]}. ${options[correctIndex]}`;
    const detail = document.createElement("p");
    detail.className = "feedback-explanation";
    const topicLabel = document.createElement("strong");
    topicLabel.textContent = `${topic} · `;
    detail.append(topicLabel, document.createTextNode(explanation));
    feedback.append(heading, answer, detail);
  }

  function renderPalette() {
    const palette = byId("palette");
    palette.replaceChildren();
    questionBank.forEach((_, questionIndex) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "qdot";
      if (state.answers.has(questionIndex)) button.classList.add("answered");
      if (state.index === questionIndex) button.classList.add("current");
      if (state.marked.has(questionIndex)) button.classList.add("review");
      button.textContent = String(questionIndex + 1);
      button.setAttribute("aria-label", `Question ${questionIndex + 1}${state.answers.has(questionIndex) ? ", answered" : ", unanswered"}${state.marked.has(questionIndex) ? ", marked for review" : ""}${state.index === questionIndex ? ", current" : ""}`);
      button.setAttribute("aria-current", state.index === questionIndex ? "true" : "false");
      button.addEventListener("click", () => goTo(questionIndex));
      palette.append(button);
    });
  }

  function renderStats() {
    const answered = state.answers.size;
    const percent = Math.round(answered / questionBank.length * 100);
    byId("answered").textContent = answered;
    byId("remaining").textContent = questionBank.length - answered;
    byId("marked").textContent = state.marked.size;
    byId("progress").style.width = `${percent}%`;
    byId("progress-label").textContent = `${percent}%`;
  }

  function resetQuestionClock() {
    state.questionDeadline = Date.now() + questionDuration * 1000;
    byId("perq").textContent = formatTime(questionDuration);
  }

  function goTo(questionIndex) {
    if (state.finished || questionIndex < 0 || questionIndex >= questionBank.length) return;
    state.index = questionIndex;
    resetQuestionClock();
    renderQuestion();
  }

  function advance() {
    byId("confirm").classList.add("hidden");
    if (state.index < questionBank.length - 1) {
      goTo(state.index + 1);
    } else {
      finish(true);
    }
  }

  function tick() {
    if (state.finished) return;
    const overallLeft = remaining(state.overallDeadline);
    const questionLeft = remaining(state.questionDeadline);
    byId("overall").textContent = formatTime(overallLeft);
    byId("perq").textContent = formatTime(questionLeft);
    byId("overall").classList.toggle("time-critical", overallLeft <= 300);
    if (overallLeft <= 0) {
      finish(true);
      return;
    }
    if (questionLeft <= 0) advance();
  }

  function start() {
    if (state.started || state.finished) return;
    state.started = true;
    byId("welcome").classList.add("hidden");
    state.overallDeadline = Date.now() + totalDuration * 1000;
    resetQuestionClock();
    renderQuestion();
    tick();
    state.timer = window.setInterval(tick, 250);
  }

  function askSubmit() {
    if (state.finished) return;
    const unanswered = questionBank.length - state.answers.size;
    const marked = state.marked.size;
    const details = [];
    if (unanswered) details.push(`${unanswered} unanswered`);
    if (marked) details.push(`${marked} marked for review`);
    byId("confirmtext").textContent = details.length
      ? `You have ${details.join(" and ")}. You can continue reviewing or submit your answers now.`
      : "All questions have an answer. Are you ready to submit?";
    byId("confirm").classList.remove("hidden");
    byId("confirmSubmit").focus();
  }

  function finish(automatic = false) {
    if (state.finished) return;
    state.finished = true;
    window.clearInterval(state.timer);
    byId("confirm").classList.add("hidden");
    byId("exam").classList.add("hidden");
    byId("result").classList.remove("hidden");

    const correct = questionBank.reduce((count, item, questionIndex) =>
      count + (state.answers.get(questionIndex) === item[2] ? 1 : 0), 0);
    const attempted = state.answers.size;
    const wrong = attempted - correct;
    const unanswered = questionBank.length - attempted;
    const score = correct - wrong * 0.25;
    const formatMarks = (value) => value.toFixed(2).replace(/\.?0+$/, "");
    const percentage = score / questionBank.length * 100;
    byId("score").textContent = `${formatMarks(score)} / ${questionBank.length}`;
    byId("percentage").textContent = `${formatMarks(percentage)}% · Correct +1 / Wrong −0.25`;
    byId("right").textContent = correct;
    byId("wrong").textContent = wrong;
    byId("unanswered").textContent = unanswered;
    byId("attempted").textContent = attempted;
    const resultSummary = `${correct} correct, ${wrong} incorrect, ${unanswered} unanswered; net score ${formatMarks(score)} out of ${questionBank.length}.`;
    byId("summary").textContent = automatic
      ? `Your examination was submitted automatically. ${resultSummary}`
      : `You answered ${attempted} of ${questionBank.length} questions. ${resultSummary}`;
    renderReview();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderReview() {
    const filter = byId("review-filter").value;
    const list = byId("review");
    list.replaceChildren();
    questionBank.forEach(([text, options, correctIndex, explanation, topic], questionIndex) => {
      const selectedIndex = state.answers.get(questionIndex);
      const isCorrect = selectedIndex === correctIndex;
      const reviewClass = isCorrect ? "review-correct" : selectedIndex === undefined ? "review-unanswered" : "review-wrong";
      if (filter === "correct" && !isCorrect) return;
      if (filter === "incorrect" && isCorrect) return;

      const card = document.createElement("article");
      card.className = `review-card ${reviewClass}`;
      const top = document.createElement("div");
      top.className = "review-topline";
      const heading = document.createElement("h3");
      heading.textContent = `Q${questionIndex + 1}. ${text}`;
      const status = document.createElement("span");
      const isUnanswered = selectedIndex === undefined;
      status.className = `answer-status ${isCorrect ? "correct" : isUnanswered ? "unanswered" : "incorrect"}`;
      status.textContent = isCorrect ? "CORRECT · +1" : isUnanswered ? "UNANSWERED · 0" : "INCORRECT · −0.25";
      top.append(heading, status);

      const answers = document.createElement("div");
      answers.className = "review-answer";
      const yourAnswer = document.createElement("div");
      yourAnswer.textContent = `Your answer: ${selectedIndex === undefined ? "Not answered" : `${letters[selectedIndex]}. ${options[selectedIndex]}`}`;
      const correctAnswer = document.createElement("div");
      correctAnswer.className = "is-correct";
      correctAnswer.textContent = `Correct answer: ${letters[correctIndex]}. ${options[correctIndex]}`;
      answers.append(yourAnswer, correctAnswer);

      const detail = document.createElement("p");
      detail.className = "explanation";
      const topicLabel = document.createElement("strong");
      topicLabel.textContent = `${topic} · `;
      detail.append(topicLabel, document.createTextNode(explanation));
      card.append(top, answers, detail);
      list.append(card);
    });
    if (!list.childElementCount) {
      const empty = document.createElement("p");
      empty.className = "intro";
      empty.textContent = "No questions match this filter.";
      list.append(empty);
    }
  }

  function setImportedQuestions(items, fileName) {
    if (state.started) throw new Error("Import a PDF before starting the examination.");
    validateQuestionBank(items);
    questionBank = items;
    state.index = 0;
    state.answers.clear();
    state.marked.clear();
    byId("welcome-count").textContent = `${items.length} MCQs`;
    byId("palette-count").textContent = items.length;
    byId("qtotal").textContent = `/ ${String(items.length).padStart(2, "0")}`;
    byId("remaining").textContent = items.length;
    byId("progress").style.width = "0%";
    byId("progress-label").textContent = "0%";
    byId("pdf-status").className = "pdf-status success";
    byId("pdf-status").textContent = `${items.length} questions imported from ${fileName}. They will replace the sample paper for this attempt.`;
  }

  byId("welcome-count").textContent = `${questionBank.length} MCQs`;
  byId("palette-count").textContent = questionBank.length;
  byId("qtotal").textContent = `/ ${String(questionBank.length).padStart(2, "0")}`;
  byId("remaining").textContent = questionBank.length;
  byId("start").addEventListener("click", start);
  byId("prev").addEventListener("click", () => goTo(state.index - 1));
  byId("next").addEventListener("click", () => state.index === questionBank.length - 1 ? askSubmit() : goTo(state.index + 1));
  byId("mark").addEventListener("click", () => {
    if (state.marked.has(state.index)) state.marked.delete(state.index);
    else state.marked.add(state.index);
    renderQuestion();
  });
  byId("submit").addEventListener("click", askSubmit);
  byId("cancel").addEventListener("click", () => byId("confirm").classList.add("hidden"));
  byId("confirmSubmit").addEventListener("click", () => finish(false));
  byId("review-filter").addEventListener("change", renderReview);
  byId("retake").addEventListener("click", () => window.location.reload());
  byId("import-pdf").addEventListener("click", () => byId("pdf-file").click());
  byId("pdf-file").addEventListener("change", async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    const button = byId("import-pdf");
    const status = byId("pdf-status");
    button.disabled = true;
    status.className = "pdf-status loading";
    status.textContent = `Reading ${file.name} locally…`;
    try {
      const { importMcqPdf } = await import("./pdf-import.mjs");
      const imported = await importMcqPdf(file);
      setImportedQuestions(imported, file.name);
    } catch (error) {
      status.className = "pdf-status error";
      status.textContent = error instanceof Error ? error.message : "The PDF could not be imported.";
    } finally {
      button.disabled = false;
      input.value = "";
    }
  });
})();
