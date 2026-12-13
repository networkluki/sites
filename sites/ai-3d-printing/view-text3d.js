// DOM and canvas for the keyword-based "text to 3D" toy. Logic lives in text3d.js.
import { $, el, managedCanvas } from "./dom.js";
import { num } from "./format.js";
import { MAX_PROMPT, parsePrompt, printability, sliceOutline } from "./text3d.js";
import { drawPlate, drawSlab, isoProjector } from "./view-printer.js";

const SLICES = 48;

export function initText3d(app) {
  const input = $("t3d-input");
  const state = { spec: null, report: null, started: false };
  const view = managedCanvas($("t3d-canvas"), draw, { aspect: 0.75, minHeight: 220, maxHeight: 400 });

  function generate() {
    const text = String(input.value ?? "").slice(0, MAX_PROMPT);
    state.spec = parsePrompt(text);
    state.report = state.spec.shape ? printability(state.spec) : null;
    render();
  }

  function draw(ctx, width, height, colors) {
    const spec = state.spec;
    if (!spec || !spec.shape) {
      ctx.fillStyle = colors.muted;
      ctx.font = "14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(app.ui().t3dCanvasEmpty, width / 2, height / 2);
      return;
    }
    const extent = state.report.width / 2;
    const iso = isoProjector(width, height, extent, spec.height);
    drawPlate(ctx, iso, colors);
    const dz = spec.height / SLICES;
    for (let i = 0; i < SLICES; i += 1) {
      const outline = sliceOutline(spec, (i + 1) / SLICES, 72);
      drawSlab(ctx, iso, outline, i * dz, (i + 1) * dz, colors["c-infill"], i % 2 ? 0.95 : 1);
    }
    if (spec.hollow) {
      // Open top: show the cavity.
      const top = sliceOutline(spec, 1, 72);
      const inner = top.map(([x, y]) => {
        const r = Math.hypot(x, y) || 1;
        const k = Math.max(0, r - Math.max(spec.wall, 0.6)) / r;
        return [x * k, y * k];
      });
      ctx.fillStyle = colors["surface-2"];
      ctx.beginPath();
      for (const [x, y] of inner) ctx.lineTo(...iso.project(x, y, spec.height));
      ctx.closePath();
      ctx.fill();
    }
  }

  function render() {
    const ui = app.ui();
    const lang = app.lang();
    const spec = state.spec;
    const shapeName = spec?.shape ? ui.shapeNames[spec.shape] : ui.t3dNone;
    const readings = [
      [ui.t3dShape, shapeName, "t3d-shape"],
      [ui.t3dSize, state.report ? ui.t3dSizeValue(num(state.report.width, lang), num(state.report.height, lang)) : ui.t3dNone, "t3d-size"],
      [ui.t3dUnderstood, spec?.recognised.length ? spec.recognised.join(", ") : ui.t3dNone, "t3d-understood"],
      [ui.t3dIgnored, spec?.ignored.length ? spec.ignored.join(", ") : ui.t3dNone, "t3d-ignored"],
    ];
    $("t3d-readings").replaceChildren(...readings.map(([dt, dd, id]) => el("div", {}, [el("dt", { text: dt }), el("dd", { id, text: dd })])));
    const notes = [...(spec?.notes ?? []), ...(spec?.truncated ? ["truncated"] : [])];
    $("t3d-notes").replaceChildren(...notes.map((n) => el("li", { text: ui.t3dNotes[n], dataset: { note: n } })));
    const checks = state.report?.checks ?? [];
    $("t3d-checks").replaceChildren(
      ...checks.map((c) => {
        const fn = ui.t3dCheckText[c.id];
        const text = c.id === "overhang" ? fn(c.ok, num(c.value, lang)) : c.id === "wall" ? fn(c.ok, num(c.value, lang, 1)) : fn(c.ok);
        return el("li", { className: c.ok ? "ok" : "fail", text, dataset: { check: c.id, ok: String(c.ok) } });
      }),
    );
    $("t3d-canvas").setAttribute("aria-label", spec?.shape ? ui.t3dCanvasLabel(shapeName) : ui.t3dCanvasEmpty);
    view.request();
  }

  $("t3d-form").addEventListener("submit", (e) => {
    e.preventDefault();
    generate();
  });

  return {
    setLang() {
      const ui = app.ui();
      $("t3d-examples").replaceChildren(
        ...ui.t3dExampleList.map((text) =>
          el("button", {
            type: "button",
            text,
            onclick: () => {
              input.value = text;
              generate();
            },
          }),
        ),
      );
      if (!state.started) {
        state.started = true;
        input.value = ui.t3dExampleList[0];
        generate();
      } else render();
    },
    state,
  };
}
