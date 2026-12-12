// Quiz UI: one question at a time in a form, so arrow keys move between the radio
// buttons and Enter answers. Feedback is announced through a live region.
import { QUIZ } from "./content.js";
import { Quiz } from "./quiz.js";
import { el } from "./dom.js";

export function createQuizUI(t) {
  const body = document.getElementById("quiz-body");
  const quiz = new Quiz(QUIZ);

  function focusLater(selector) {
    const node = body.querySelector(selector);
    if (node) node.focus();
  }

  function renderQuestion(focusSelector) {
    const q = quiz.current;
    const ui = t.ui();
    const answered = quiz.phase === "answered";
    const last = quiz.lastAnswer;
    const options = t.tr(q.options);
    const name = `quiz-q${quiz.index}`;

    const fieldset = el("fieldset", { className: "quiz-options", disabled: answered }, [
      el("legend", { className: "quiz-question", text: t.tr(q.q) }),
      ...options.map((text, i) => {
        const mark = answered ? (i === q.answer ? " correct" : i === last.choice ? " wrong" : "") : "";
        return el("label", { className: `quiz-option${mark}` }, [
          el("input", { type: "radio", name, value: String(i), checked: answered && i === last.choice }),
          el("span", { text }),
        ]);
      }),
    ]);

    const status = el("div", { className: "quiz-feedback", role: "status" });
    const actions = el("div", { className: "quiz-actions" });
    if (answered) {
      status.append(
        el("p", { className: `quiz-verdict ${last.correct ? "is-correct" : "is-wrong"}`, text: last.correct ? ui.quizCorrect : ui.quizWrong(options[q.answer]) }),
        el("p", { text: t.tr(q.explain) }),
      );
      actions.append(
        el("button", { type: "button", className: "quiz-next", text: quiz.index + 1 < quiz.length ? ui.quizNext : ui.quizFinish }),
        el("button", { type: "button", className: "text-btn quiz-show", dataset: { depth: q.ref }, text: ui.quizShow(t.metres(q.ref)) }),
      );
    } else {
      actions.append(el("button", { type: "submit", className: "quiz-submit", text: ui.quizAnswer }));
    }

    const form = el("form", { className: "quiz-form", novalidate: true }, [
      el("p", { className: "quiz-progress", tabindex: "-1", text: ui.quizProgress(quiz.index + 1, quiz.length) }),
      fieldset,
      actions,
      status,
    ]);
    body.replaceChildren(form);
    if (focusSelector) focusLater(focusSelector);
  }

  function renderResult(focus) {
    const ui = t.ui();
    body.replaceChildren(
      el("div", { className: "quiz-result" }, [
        el("p", { className: "quiz-score", tabindex: "-1", role: "status", text: ui.quizScore(quiz.score, quiz.length) }),
        el("button", { type: "button", className: "quiz-restart", text: ui.quizRestart }),
      ]),
    );
    if (focus) focusLater(".quiz-score");
  }

  function render(focusSelector) {
    if (quiz.finished) renderResult(Boolean(focusSelector));
    else renderQuestion(focusSelector);
  }

  body.addEventListener("submit", (event) => {
    event.preventDefault();
    const checked = body.querySelector("input[type=radio]:checked");
    if (!checked) {
      const status = body.querySelector(".quiz-feedback");
      status.replaceChildren(el("p", { className: "quiz-verdict is-wrong", text: t.ui().quizPick }));
      return;
    }
    if (quiz.answer(Number(checked.value))) render(".quiz-next");
  });
  body.addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (!target) return;
    if (target.classList.contains("quiz-next")) {
      quiz.next();
      render(quiz.finished ? ".quiz-score" : ".quiz-progress");
    } else if (target.classList.contains("quiz-restart")) {
      quiz.restart();
      render(".quiz-progress");
    } else if (target.classList.contains("quiz-show")) {
      t.jump(Number(target.dataset.depth));
    }
  });

  return { render: () => render(null), quiz };
}
