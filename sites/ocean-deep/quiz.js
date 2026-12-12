// Quiz state machine. Pure: no DOM, no language; the UI renders the current state.
//
// Questions have { options: { <lang>: string[] }, answer: <index> }. A quiz moves through
// "question" (waiting for an answer) and "answered" for each question, then "finished".

export class Quiz {
  #questions;
  #index = 0;
  #answers = [];

  constructor(questions) {
    if (!Array.isArray(questions) || questions.length === 0) throw new TypeError("a quiz needs questions");
    this.#questions = questions;
  }

  get length() {
    return this.#questions.length;
  }

  get index() {
    return this.#index;
  }

  get current() {
    return this.finished ? null : this.#questions[this.#index];
  }

  get phase() {
    if (this.finished) return "finished";
    return this.#answers.length > this.#index ? "answered" : "question";
  }

  get finished() {
    return this.#index >= this.#questions.length;
  }

  get score() {
    return this.#answers.filter((a) => a.correct).length;
  }

  // The answer given to the current question, if any.
  get lastAnswer() {
    return this.#answers[this.#index] ?? null;
  }

  // Record an answer to the current question. Returns null if the choice is invalid or
  // the question was already answered, so a double click cannot score twice.
  answer(choice) {
    const question = this.current;
    if (!question || this.phase !== "question") return null;
    const count = Object.values(question.options)[0].length;
    if (!Number.isInteger(choice) || choice < 0 || choice >= count) return null;
    const result = { choice, correct: choice === question.answer, correctIndex: question.answer };
    this.#answers.push(result);
    return result;
  }

  next() {
    if (this.phase !== "answered") return false;
    this.#index += 1;
    return true;
  }

  restart() {
    this.#index = 0;
    this.#answers = [];
  }
}
