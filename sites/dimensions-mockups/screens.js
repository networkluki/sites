// Review data: the screens, their annotations per device, the colour tokens and the
// stored view state. Pure: no DOM access.

export const VIEW_KEY = "sites.dimensions-mockups.view.v1";
export const DEVICES = ["phone", "desktop", "compare"];
export const THEMES = ["light", "dark"];
const MAX_VIEW_LENGTH = 500;

/**
 * Each annotation has a number, a pin position in percent of the screen (x from the left,
 * y from the top) and a short design rationale.
 */
export const SCREENS = [
  {
    id: "onboarding",
    label: "Onboarding",
    goal: "Explain the one idea of the app (copy and drag into a new direction) in three skippable steps before any controls appear.",
    notes: {
      phone: [
        { x: 92, y: 9, title: "The whole journey in one picture", text: "Point, segment, square and cube side by side show where the app is going before anyone has to touch a control." },
        { x: 38, y: 60, title: "Three short steps", text: "Progress dots plus the text “Step 1 of 3”, so the length is clear without relying on the dots alone." },
        { x: 91, y: 90, title: "Next sits in thumb reach", text: "The primary action is full width at the bottom and 48 px tall: Android's 48 dp touch-target guidance, well above WCAG 2.5.8's 24 px minimum." },
        { x: 29, y: 94, title: "Skip is always visible", text: "Never hidden behind a timer or a swipe; returning users go straight to the picker." },
      ],
      desktop: [
        { x: 47, y: 9, title: "Illustration gets the space", text: "On wide screens the picture moves to its own column instead of shrinking above the text." },
        { x: 63, y: 24, title: "Readable line length", text: "The text column is capped at about 60 characters per line." },
        { x: 70.5, y: 75, title: "Keyboard hints", text: "Enter continues and Esc skips; the hints are shown next to the buttons, not hidden in a help page." },
      ],
    },
  },
  {
    id: "picker",
    label: "Dimension picker",
    goal: "Let people choose where to start, show how far they have come, and preview what each shape contains.",
    notes: {
      phone: [
        { x: 31, y: 32, title: "Counts as a preview", text: "Each card shows vertices and edges, the numbers the viewer will explain, so the cards teach before they are opened." },
        { x: 5, y: 61, title: "Not colour alone", text: "The current shape has a thicker outline, a check mark and the word “Current” (WCAG 1.4.1, use of colour)." },
        { x: 95, y: 58.5, title: "Bonus, not locked", text: "5D is marked as a bonus instead of being locked, so curious people can jump ahead." },
        { x: 50, y: 90, title: "Bottom navigation", text: "Four destinations with icon and label; the active one is also marked for screen readers." },
      ],
      desktop: [
        { x: 19.5, y: 22, title: "Persistent sidebar", text: "On desktop the navigation becomes a sidebar, which frees the full height for content." },
        { x: 47, y: 53, title: "Three columns", text: "The same cards reflow into a 3 × 2 grid, so 0D to 5D read as one row of progress." },
        { x: 97, y: 14, title: "Continue where you left off", text: "A side panel offers the last visited shape, with its jump link and the next idea to try." },
      ],
    },
  },
  {
    id: "viewer",
    label: "Viewer",
    goal: "Watch the shape rotate and turn it yourself; every control should say which plane it turns.",
    live: "../dimensions/#d=4",
    notes: {
      phone: [
        { x: 92, y: 16, title: "Canvas first", text: "The shape gets the top half of the screen; the controls sit in a sheet below it that never covers the picture." },
        { x: 12, y: 72.5, title: "Planes named and colour coded", text: "Planes with W use the same orange as the W edges, and always carry the plane name as text." },
        { x: 95, y: 75, title: "Play and pause", text: "One large toggle. With reduced motion turned on, rotation starts paused and jumps are instant." },
        { x: 50, y: 87, title: "Step between dimensions", text: "The stepper names the neighbours (“3D cube”, “5D penteract”) instead of using bare arrows." },
      ],
      desktop: [
        { x: 23, y: 14, title: "Large canvas", text: "The picture takes most of the window, and the shape keeps its proportions at any window size." },
        { x: 68.6, y: 26, title: "Inspector with all six planes", text: "All six 4D planes are visible at once on desktop; on phones they sit behind “More planes”." },
        { x: 68.6, y: 63, title: "Counts update live", text: "The small table changes with the dimension, matching the counts on the live page." },
        { x: 77, y: 6, title: "Keyboard shortcuts", text: "0 to 5 jump directly, Space plays or pauses; the shortcuts are listed in the toolbar." },
      ],
    },
  },
  {
    id: "learn",
    label: "Learn card",
    goal: "Short explanations, one idea per card, clearly marked as mathematics rather than physics.",
    notes: {
      phone: [
        { x: 64, y: 16.7, title: "Mathematics, not physics", text: "Every lesson carries the same chip, so nobody mistakes a geometry exercise for a claim about the universe." },
        { x: 89, y: 26, title: "One picture per idea", text: "The Flatland lesson shows a sphere passing through a plane as a row of growing and shrinking circles." },
        { x: 80, y: 71, title: "Short text", text: "Each card stays under about 60 words; longer reading lives on the live page." },
        { x: 91, y: 81, title: "Try it in the viewer", text: "The primary action opens the viewer at the matching dimension instead of ending the lesson." },
      ],
      desktop: [
        { x: 43, y: 22, title: "Lesson list", text: "All five lessons are listed with a done state, so the order is visible but not forced." },
        { x: 72.5, y: 52, title: "Illustration beside the text", text: "Picture and text sit side by side, so the reader can compare them without scrolling." },
        { x: 70, y: 84, title: "Back and next", text: "Large buttons at the end of the card; the keyboard order follows the reading order." },
      ],
    },
  },
  {
    id: "settings",
    label: "Settings",
    goal: "Comfort and accessibility options that apply instantly, defaulting to the system settings.",
    notes: {
      phone: [
        { x: 96, y: 18, title: "Follows the system", text: "Reduced motion and theme start as “System”, so people who set them once never have to do it again." },
        { x: 57, y: 60, title: "Axis letters on edges", text: "A colour-independent cue for people with colour-vision deficiencies: X, Y, Z, W and V are labelled on the edges." },
        { x: 96, y: 66, title: "Switch states in words", text: "Each switch also shows On or Off, not only a coloured knob." },
        { x: 84, y: 80, title: "No save button", text: "Changes apply immediately and can be undone the same way." },
      ],
      desktop: [
        { x: 22, y: 12.6, title: "Grouped in cards", text: "Motion, display and accessibility each get a card; two columns on desktop, one on phones." },
        { x: 96, y: 45, title: "Text size preview", text: "The slider shows a live sample, so the effect is visible before leaving the page." },
        { x: 40, y: 42, title: "Segmented controls", text: "Three or fewer choices use a segmented control; longer lists use a select." },
      ],
    },
  },
  {
    id: "achievements",
    label: "Achievements",
    goal: "Light, optional motivation: badges for things worth discovering, with no streaks or timers.",
    notes: {
      phone: [
        { x: 40, y: 14, title: "Progress in words", text: "“3 of 6 badges” next to the bar, so the bar is never the only signal." },
        { x: 5, y: 20.5, title: "Earned badges", text: "Earned badges are filled in and carry a check mark plus the word “Earned”." },
        { x: 95, y: 58.5, title: "Locked badges explain themselves", text: "Each locked badge says how to earn it. No mystery boxes." },
        { x: 50, y: 84, title: "No streaks or timers", text: "No daily streaks and nothing expires: the app is for curiosity, not habit loops." },
      ],
      desktop: [
        { x: 46, y: 40.5, title: "Grid plus details", text: "Badges sit in a 3 × 2 grid; the selected one opens in a details panel." },
        { x: 97, y: 14, title: "Details panel", text: "Shows how the badge was earned and links back to the moment in the viewer." },
        { x: 92, y: 29, title: "Quiet celebration", text: "A static badge replaces confetti when reduced motion is on." },
      ],
    },
  },
];

export const SCREEN_IDS = SCREENS.map((s) => s.id);

export function screenById(id) {
  return SCREENS.find((s) => s.id === id) ?? null;
}

/**
 * Colour tokens of the app with the background they are checked against and how they
 * are used: "text" (needs 4.5:1), "ui" (components and graphics, 3:1) or "decorative".
 */
export const TOKENS = [
  { token: "--c-text", name: "Text", on: "--c-bg", use: "text", usage: "Body text and headings" },
  { token: "--c-muted", name: "Muted text", on: "--c-surface", use: "text", usage: "Secondary text, captions" },
  { token: "--c-primary", name: "Primary", on: "--c-surface", use: "text", usage: "Links, selected states, primary buttons" },
  { token: "--c-on-primary", name: "On primary", on: "--c-primary", use: "text", usage: "Text on primary buttons" },
  { token: "--c-focus", name: "Focus ring", on: "--c-bg", use: "ui", usage: "Keyboard focus outline" },
  { token: "--c-control", name: "Control outline", on: "--c-surface", use: "ui", usage: "Slider tracks, switch borders" },
  { token: "--c-danger", name: "Danger", on: "--c-surface", use: "text", usage: "Errors and destructive actions" },
  { token: "--c-success", name: "Success", on: "--c-surface", use: "text", usage: "Earned badges, confirmations" },
  { token: "--c-axis-x", name: "Axis X", on: "--c-canvas", use: "ui", usage: "Edges along X" },
  { token: "--c-axis-y", name: "Axis Y", on: "--c-canvas", use: "ui", usage: "Edges along Y" },
  { token: "--c-axis-z", name: "Axis Z", on: "--c-canvas", use: "ui", usage: "Edges along Z" },
  { token: "--c-axis-w", name: "Axis W", on: "--c-canvas", use: "ui", usage: "Edges along W, W planes" },
  { token: "--c-axis-v", name: "Axis V", on: "--c-canvas", use: "ui", usage: "Edges along V" },
  { token: "--c-border", name: "Border", on: "--c-surface", use: "decorative", usage: "Card outlines (decorative)" },
];

export const DEFAULT_VIEW = Object.freeze({ screen: "viewer", device: "phone", theme: "light", annotations: true });

/** Reads a stored view; every field is checked separately and falls back on its own. */
export function parseView(raw) {
  const view = { ...DEFAULT_VIEW };
  if (raw === null || raw === undefined) return { view, error: null };
  if (typeof raw !== "string" || raw.length > MAX_VIEW_LENGTH) return { view, error: "too long" };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { view, error: "not valid JSON" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { view, error: "not an object" };
  let error = null;
  if (SCREEN_IDS.includes(data.screen)) view.screen = data.screen;
  else if ("screen" in data) error = "unknown screen";
  if (DEVICES.includes(data.device)) view.device = data.device;
  else if ("device" in data) error = "unknown device";
  if (THEMES.includes(data.theme)) view.theme = data.theme;
  else if ("theme" in data) error = "unknown theme";
  if (typeof data.annotations === "boolean") view.annotations = data.annotations;
  else if ("annotations" in data) error = "annotations is not true/false";
  return { view, error };
}

export function serializeView(view) {
  return JSON.stringify(parseView(JSON.stringify(view ?? {})).view);
}

/** Next tab index for roving focus in the screen tabs. */
export function nextTabIndex(current, key, count) {
  if (!Number.isInteger(current) || count <= 0) return 0;
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (current + 1) % count;
    case "ArrowLeft":
    case "ArrowUp":
      return (current - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return current;
  }
}
