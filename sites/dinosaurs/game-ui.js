// The two games on the page. The rules are in games.js.
import { getAnimal, nameOf } from "./animals.js?v=f4486934cb";
import { $, h } from "./dom.js?v=f4486934cb";
import { figure, picture, s } from "./figure.js?v=f4486934cb";
import { ageRange, fill, lengthRange, metres } from "./format.js?v=f4486934cb";
import { GUESS_ROUNDS, ORDER_ROUNDS, ORDER_SIZE, fromSlider, guessDeck, guessPoints, moved, orderRound, rightOrder, rightPlaces } from "./games.js?v=f4486934cb";
import { drawing } from "./plans.js?v=f4486934cb";
import { MAX_GUESS, MAX_ORDER } from "./storage.js?v=f4486934cb";

/** onBest(game, points) is called when a game is finished. best: { guess, order } as stored. */
export function makeGames(random, getBest, onBest) {
  const guess = { deck: guessDeck(random), round: 0, points: 0, last: null, value: 500 };
  const order = { ids: orderRound(random), round: 0, points: 0, checked: false };
  let lang = "en";
  let t = null;
  const best = (n, all) => (n === null ? t.bestNone : fill(t.best, { n, all }));

  // --- Guess the size
  function guessPicture() {
    const animal = getAnimal(guess.deck[guess.round]);
    const size = guess.last ? (animal.size[0] + animal.size[1]) / 2 : fromSlider(guess.value);
    const [w, high] = [320, 190];
    const { outer } = drawing(animal.id);
    const long = (outer.right - outer.left) * size;
    const k = Math.min((w - 24) / (long + 0.9), (high - 22) / Math.max(1.75, outer.top * size));
    const body = figure(animal.id);
    body.setAttribute("transform", `translate(${16 + 0.7 * k - outer.left * size * k} ${high - 12}) scale(${size * k})`);
    const human = figure("human");
    human.setAttribute("transform", `translate(8 ${high - 12}) scale(${1.7 * k})`);
    $("guess-stage").replaceChildren(picture(w, high, fill(t.guessStage, { name: nameOf(animal, lang) }), s("rect", { class: "sky", width: w, height: high - 12 }), s("rect", { class: "soil", y: high - 12, width: w, height: 12 }), human, body));
  }
  function drawGuess() {
    const animal = getAnimal(guess.deck[guess.round]);
    const name = nameOf(animal, lang);
    const over = guess.last && guess.round === GUESS_ROUNDS - 1;
    $("guess-round").textContent = fill(t.guessRound, { n: guess.round + 1, all: GUESS_ROUNDS, points: guess.points });
    $("guess-label").textContent = fill(t.guessLabel, { name, what: t.guessWhat[drawing(animal.id).by] });
    $("guess-value").textContent = metres(fromSlider(guess.value), lang);
    $("guess-size").setAttribute("aria-valuetext", $("guess-value").textContent);
    $("guess-size").value = String(guess.value);
    $("guess-size").disabled = Boolean(guess.last);
    $("guess-go").textContent = over ? t.guessAgain : guess.last ? t.guessNext : t.guessGo;
    $("guess-text").textContent = guess.last ? [fill(t.guessResult, { points: guess.last.points, range: lengthRange(animal.size, lang), guess: metres(guess.last.value, lang) }), t.guessTruth, over ? fill(t.guessDone, { points: guess.points, all: MAX_GUESS }) : null].filter(Boolean).join(" ") : "";
    $("guess-best").textContent = best(getBest().guess, MAX_GUESS);
    $("guess").dataset.animal = animal.id;
    guessPicture();
  }
  $("guess-size").addEventListener("input", (event) => { guess.value = Number(event.target.value); drawGuess(); });
  $("guess-go").addEventListener("click", () => {
    if (!guess.last) {
      const value = fromSlider(guess.value);
      const points = guessPoints(value, getAnimal(guess.deck[guess.round]).size);
      guess.last = { value, points };
      guess.points += points;
      if (guess.round === GUESS_ROUNDS - 1) onBest("guess", guess.points);
    } else {
      if (guess.round === GUESS_ROUNDS - 1) Object.assign(guess, { deck: guessDeck(random), round: 0, points: 0 });
      else guess.round += 1;
      Object.assign(guess, { last: null, value: 500 });
    }
    drawGuess();
  });

  // --- Who came first
  function drawOrder(focus = null) {
    const right = rightOrder(order.ids);
    const over = order.checked && order.round === ORDER_ROUNDS - 1;
    $("order-round").textContent = fill(t.orderRound, { n: order.round + 1, all: ORDER_ROUNDS, points: order.points });
    $("order-list").replaceChildren(...order.ids.map((id, i) => {
      const animal = getAnimal(id);
      const name = nameOf(animal, lang);
      const place = right.indexOf(id);
      const button = (step, text, sign) => h("button", { type: "button", class: "btn square", disabled: order.checked || i + step < 0 || i + step >= ORDER_SIZE, attrs: { "data-step": String(step), "aria-label": fill(text, { name }) } }, h("span", { text: sign, attrs: { "aria-hidden": "true" } }));
      return h("li", { attrs: { "data-animal": id } },
        h("span", { class: "order-name" }, h("strong", { text: name }), order.checked ? h("span", { class: place === i ? "ok" : "bad", text: ` ${place === i ? `✓ ${t.orderRight}` : `✗ ${fill(t.orderWrong, { n: place + 1 })}`}` }) : null, order.checked ? h("span", { class: "note", text: ` ${fill(t.orderAge, { range: ageRange(animal.age, lang) })}` }) : null),
        button(-1, t.orderUp, "▲"), button(1, t.orderDown, "▼"));
    }));
    $("order-go").textContent = over ? t.orderAgain : order.checked ? t.orderNext : t.orderGo;
    $("order-best").textContent = best(getBest().order, MAX_ORDER);
    if (focus) {
      const row = $("order-list").querySelector(`[data-animal="${focus.id}"]`);
      (row.querySelector(`[data-step="${focus.step}"]:not(:disabled)`) ?? row.querySelector("button:not(:disabled)"))?.focus();
    }
  }
  const orderText = () => {
    const n = rightPlaces(order.ids);
    return [fill(t.orderResult, { n }), order.round === ORDER_ROUNDS - 1 ? fill(t.orderDone, { points: order.points, all: MAX_ORDER }) : null].filter(Boolean).join(" ");
  };
  $("order-list").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || order.checked) return;
    const id = button.closest("li").dataset.animal;
    const step = Number(button.dataset.step);
    order.ids = moved(order.ids, id, step);
    drawOrder({ id, step });
    $("order-text").textContent = fill(t.orderMoved, { name: nameOf(getAnimal(id), lang), n: order.ids.indexOf(id) + 1 });
  });
  $("order-go").addEventListener("click", () => {
    if (!order.checked) {
      order.checked = true;
      order.points += rightPlaces(order.ids);
      if (order.round === ORDER_ROUNDS - 1) onBest("order", order.points);
      drawOrder();
      $("order-text").textContent = orderText();
      return;
    }
    if (order.round === ORDER_ROUNDS - 1) Object.assign(order, { round: 0, points: 0 });
    else order.round += 1;
    Object.assign(order, { ids: orderRound(random), checked: false });
    drawOrder();
    $("order-text").textContent = "";
  });

  return {
    render(nextLang, nextT) {
      [lang, t] = [nextLang, nextT];
      drawGuess();
      drawOrder();
      $("order-text").textContent = order.checked ? orderText() : "";
    },
  };
}
