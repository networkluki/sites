// Small line drawings: the four ways of moving, the status icons and the person for the length
// scale. Pure: lists of [tag, attributes] with classes that style.css colours in both themes.

const body = (d, extra = {}) => ["path", { d, class: "d-body", ...extra }];
const arrow = (x, y, dx = 34) => ["path", { d: `M${x} ${y} h${dx} m-8 -6 l8 6 l-8 6`, class: "d-arrow" }];
const pebble = (cx, cy) => ["circle", { cx, cy, r: 5, class: "d-stone" }];

export const MOVE_VIEW = "0 0 240 120";
export const MOVE_SHAPES = Object.freeze({
  lateral: [
    pebble(52, 74), pebble(92, 46), pebble(132, 74), pebble(172, 46),
    body("M16 60 C28 30 42 30 52 60 S80 90 92 60 S120 30 132 60 S160 90 172 60 S196 36 208 52"),
    ["circle", { cx: 210, cy: 54, r: 6, class: "d-head" }],
    arrow(100, 106),
  ],
  rectilinear: [
    ["path", { d: "M10 84 H230", class: "d-ground" }],
    body("M18 70 C40 68 50 66 66 70 S96 74 112 70 S142 66 158 70 S190 72 206 70"),
    ["path", { d: "M58 80 l6 -6 l6 6 M106 80 l6 -6 l6 6 M154 80 l6 -6 l6 6", class: "d-mark" }],
    ["circle", { cx: 210, cy: 70, r: 6, class: "d-head" }],
    arrow(100, 106),
  ],
  concertina: [
    ["path", { d: "M8 26 H232 M8 86 H232", class: "d-ground" }],
    body("M16 56 C22 30 34 30 38 56 S54 82 60 56 S76 30 82 56 S98 82 104 56 C112 50 150 56 200 56"),
    ["circle", { cx: 206, cy: 56, r: 6, class: "d-head" }],
    arrow(140, 106),
  ],
  sidewinding: [
    ["path", { d: "M28 100 l34 -62 M74 100 l34 -62 M120 100 l34 -62", class: "d-track" }],
    body("M136 96 C160 104 168 84 160 66 S168 28 190 36 S206 66 214 58"),
    ["circle", { cx: 217, cy: 55, r: 6, class: "d-head" }],
    arrow(150, 14),
  ],
});

/** Status icons: a different shape for each status, so colour is never the only sign. */
export const ICON_VIEW = "0 0 24 24";
export const STATUS_ICONS = Object.freeze({
  dangerous: [["path", { d: "M8 2 H16 L22 8 V16 L16 22 H8 L2 16 V8 Z", class: "i-fill" }], ["path", { d: "M8 8 L16 16 M16 8 L8 16", class: "i-line" }]],
  venomous: [["path", { d: "M12 2.5 L22.5 21 H1.5 Z", class: "i-fill" }], ["path", { d: "M12 9 V14.5 M12 17.4 V18.2", class: "i-line" }]],
  mild: [["path", { d: "M12 2 L22 12 L12 22 L2 12 Z", class: "i-fill" }], ["path", { d: "M8 12 H16", class: "i-line" }]],
  none: [["circle", { cx: 12, cy: 12, r: 10, class: "i-fill" }], ["path", { d: "M7 12.5 L10.7 16 L17 8.8", class: "i-line" }]],
});

/** A person lying down, 180 units (cm) long, feet at x = 0. */
export const PERSON_VIEW = "0 4 180 32";
export const PERSON = Object.freeze([
  ["circle", { cx: 168, cy: 20, r: 12, class: "p-fill" }],
  ["path", { d: "M154 20 H86 M86 20 L3 13 M86 20 L3 27 M146 20 L96 32", class: "p-line" }],
]);
