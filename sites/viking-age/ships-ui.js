// The ships to scale, and the hull that is built step by step. Our own drawings, in metres.
import { claimsAt } from "./claims.js?v=655997b2db";
import { $, h, s } from "./dom.js?v=655997b2db";
import { fill, fixed, span } from "./format.js?v=655997b2db";
import { UI } from "./i18n.js?v=655997b2db";
import { BUILD_STEPS, SHIPS } from "./ships.js?v=655997b2db";
import { claimItem, fillClaims } from "./view.js?v=655997b2db";

const n1 = (v) => v.toFixed(2);
/** Side view of a ship in a box 32 m wide; y is up from the keel as negative numbers. */
function sideView(ship) {
  const L = ship.length;
  const x0 = (31 - L) / 2;
  const x1 = x0 + L;
  const mid = (x0 + x1) / 2;
  const top = -ship.side;
  const tip = -(ship.side + ship.curl);
  const box = [0, -15, 32, 16.4];
  const svg = s("svg", { class: "ship-svg", viewBox: box.join(" "), role: "img" });
  for (let x = 1; x <= 31; x += 5) svg.append(s("path", { class: "g-line", d: `M${x} -15V1.4` }));
  for (let y = 0; y >= -15; y -= 5) svg.append(s("path", { class: "g-line", d: `M1 ${y}H31` }));
  svg.append(s("path", { class: "g-water", d: "M0 -0.75H32V1.4H0Z" }));
  const edge = (lift) => `M${n1(x0 + 0.25 * lift)} ${n1(tip + lift * 0.9)}Q${n1(x0 + L * 0.13)} ${n1(top + lift)} ${n1(mid)} ${n1(top + lift)}T${n1(x1 - 0.25 * lift)} ${n1(tip + lift * 0.9)}`;
  svg.append(s("path", { class: "g-hull", d: `M${n1(x0)} ${n1(tip)}Q${n1(x0 + L * 0.13)} ${n1(top)} ${n1(mid)} ${n1(top)}T${n1(x1)} ${n1(tip)}Q${n1(x1 - 0.2)} ${n1(-0.4)} ${n1(x1 - L * 0.16)} 0H${n1(x0 + L * 0.16)}Q${n1(x0 + 0.2)} ${n1(-0.4)} ${n1(x0)} ${n1(tip)}Z` }));
  const strakes = Math.round(ship.side / 0.28);
  for (let i = 1; i < strakes; i += 1) svg.append(s("path", { class: "g-strake", d: edge((ship.side * i) / strakes) }));
  // Oar holes: half of the oars are on this side.
  if (ship.oars) for (let i = 0; i < ship.oars / 2; i += 1) svg.append(s("circle", { class: "g-oar", cx: n1(mid + (i - (ship.oars / 2 - 1) / 2) * ((L * 0.66) / (ship.oars / 2))), cy: n1(top + 0.42), r: 0.11 }));
  // Mast and sail. A dashed sail means that nobody knows how large it was.
  svg.append(s("path", { class: "g-mast", d: `M${n1(mid)} ${n1(top)}V${n1(-ship.mast)}` }));
  const area = ship.sail ? (ship.sail[0] + ship.sail[1]) / 2 : 90;
  const height = Math.min(ship.mast - ship.side - 1.2, Math.sqrt(area) * 0.9);
  const width = area / height;
  const sailTop = -(ship.mast - 0.5);
  svg.append(s("path", { class: ship.sail ? "g-sail" : "g-sail unknown", d: `M${n1(mid - width / 2)} ${n1(sailTop)}H${n1(mid + width / 2)}Q${n1(mid + width / 2 + 0.5)} ${n1(sailTop + height / 2)} ${n1(mid + width / 2)} ${n1(sailTop + height)}Q${n1(mid)} ${n1(sailTop + height - 0.5)} ${n1(mid - width / 2)} ${n1(sailTop + height)}Q${n1(mid - width / 2 + 0.5)} ${n1(sailTop + height / 2)} ${n1(mid - width / 2)} ${n1(sailTop)}Z` }));
  // A person of 1.7 m on the shore, for size.
  svg.append(s("path", { class: "g-shore", d: "M29.6 1.4L29.9 -0.75H32V1.4Z" }), s("path", { class: "g-person", d: "M30.65 -0.8L30.95 -1.6L31.25 -0.8M30.95 -1.6V-2.1M30.5 -1.7L30.95 -2.05L31.4 -1.7" }), s("circle", { class: "g-head", cx: 30.95, cy: -2.3, r: 0.15 }));
  return svg;
}

export function drawShips({ lang, only }) {
  const t = UI[lang];
  $("ship-list").replaceChildren(
    ...SHIPS.map((ship) => {
      const picture = sideView(ship);
      picture.setAttribute("aria-label", fill(t.shipsPicture, { name: t.shipNames[ship.id], length: fixed(ship.length, lang, 1) }));
      const facts = [
        `${fixed(ship.length, lang, 1)}\u00a0m`,
        `${fixed(ship.beam, lang, 1)}\u00a0m`,
        ship.oars ? fixed(ship.oars, lang) : t.shipFewOars,
        ship.crew ? `${ship.crew[0]}–${ship.crew[1]}` : fill(t.shipOarsCrew, { n: ship.oars }),
        ship.cargo ? fill(t.shipCargoTons, { a: `${ship.cargo[0]}–${ship.cargo[1]}` }) : t.shipNoCargo,
        ship.sail ? span(String(ship.sail[0]), String(ship.sail[1]), "m²") : t.shipUnknown,
      ];
      return h("article", { class: "card ship", attrs: { "data-ship": ship.id } },
        h("h3", { text: t.shipNames[ship.id] }), h("p", { class: "note", text: t.shipKinds[ship.kind] }), picture,
        h("dl", { class: "facts" }, ...facts.flatMap((value, i) => [h("dt", { text: t.shipFacts[i] }), h("dd", { text: value })])),
        h("ul", { class: "claims" }, ...claimsAt(`ship-${ship.id}`).filter((c) => !only || c.near).map((c) => claimItem(c, lang))));
    }),
    h("p", { class: "note", text: t.shipScale }),
  );
  fillClaims($("ship-claims"), claimsAt("ship-more"), { lang, only });
}

// The hull from the end: planks as [x, y] of their edges, from the keel out and up.
const EDGE = [[4, 88], [22, 84], [41, 76], [58, 63], [70, 47], [78, 29]];
function hull(step) {
  const svg = s("svg", { class: "build-svg", viewBox: "0 0 240 150", role: "img" });
  const add = (tag, attrs) => svg.append(s(tag, attrs));
  if (step === 1) {
    add("circle", { class: "b-log", cx: 78, cy: 75, r: 55 });
    for (let i = 0; i < 16; i += 1) add("path", { class: "b-split", d: `M78 75L${n1(78 + 55 * Math.cos((i * Math.PI) / 8))} ${n1(75 + 55 * Math.sin((i * Math.PI) / 8))}` });
    add("path", { class: "b-plank", d: "M160 118L214 108V114L160 126Z" });
    add("path", { class: "b-plank", d: "M160 88L214 78V84L160 96Z" });
    add("path", { class: "b-arrow", d: "M140 75H156M150 69L156 75L150 81" });
    return svg;
  }
  add("path", { class: "b-ground", d: "M10 138H230" });
  // A stem behind the hull, seen from the end.
  add("path", { class: "b-stem", d: "M116 100L117 14Q120 8 123 14L124 100Z" });
  add("path", { class: "b-keel", d: "M114 92H126L124 118H116Z" });
  const planks = step === 2 ? 0 : step === 3 ? 3 : 5;
  if (step >= 5) add("path", { class: "b-rib", d: "M42 40L50 40Q56 84 120 88Q184 84 190 40L198 40Q188 98 120 99Q52 98 42 40Z" });
  for (let i = 0; i < planks; i += 1) {
    for (const side of [-1, 1]) {
      const [ax, ay] = EDGE[i];
      const [bx, by] = EDGE[i + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const long = Math.hypot(dx, dy);
      const [nx, ny] = [(-dy / long) * 5, (dx / long) * 5];
      const over = 0.16;
      const p = [[ax - dx * over, ay - dy * over], [bx, by], [bx + nx, by + ny], [ax - dx * over + nx, ay - dy * over + ny]].map(([x, y]) => `${n1(120 + side * (x + i * 0.4))} ${n1(y + 8 + i * 0.6)}`);
      add("path", { class: "b-plank", d: `M${p.join("L")}Z` });
      if (step >= 4) add("path", { class: "b-rivet", d: `M${n1(120 + side * (ax - nx * 0.5))} ${n1(ay + 7 - ny * 0.9)}L${n1(120 + side * (ax + nx * 1.9))} ${n1(ay + 8 + ny * 2.1)}` });
    }
  }
  if (step >= 6) {
    add("path", { class: "b-keelson", d: "M104 74H136L132 94H108Z" });
    add("path", { class: "b-beam", d: "M56 58H184V64H56Z" });
    add("path", { class: "b-mast", d: "M117 82V6H123V82Z" });
  }
  if (step >= 7) {
    add("path", { class: "b-sail", d: "M40 6H200V34Q120 42 40 34Z" });
    add("path", { class: "b-rudder", d: "M204 40L210 40L212 126L198 126L200 96Z" });
  }
  return svg;
}

export function makeBuilder({ state, changed }) {
  let step = 1;
  function draw(speak) {
    const t = UI[state.lang];
    const picture = hull(step);
    picture.setAttribute("aria-label", fill(t.buildLabel, { n: step }));
    $("build-picture").replaceChildren(picture);
    $("build-step").textContent = fill(t.buildStep, { n: step, all: BUILD_STEPS });
    $("build-text").replaceChildren(claimItem(claimsAt("build")[step - 1], state.lang, "div"));
    $("build-back").disabled = step === 1;
    $("build-next").disabled = step === BUILD_STEPS;
    $("build").dataset.step = String(step);
    if (speak) changed("build", { step, last: step === BUILD_STEPS });
  }
  const move = (by, other) => {
    step = Math.min(BUILD_STEPS, Math.max(1, step + by));
    draw(true);
    if (document.activeElement === document.body || document.activeElement?.disabled) $(other).focus();
  };
  $("build-next").addEventListener("click", () => move(1, "build-back"));
  $("build-back").addEventListener("click", () => move(-1, "build-next"));
  return { draw: () => draw(false) };
}
