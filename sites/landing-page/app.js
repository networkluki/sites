// DOM behaviour for the Tidelark landing page: mobile menu, theme toggle,
// pricing toggle, scroll reveals and the demo signup form (which sends nothing).
import { CYCLES, PLANS, YEARLY_DISCOUNT_PCT, billingNote, formatCents, parseSeats, priceFor } from "./pricing.js";
import { validateEmail } from "./email.js";

const NS = "sites.landing-page";
const KEY_THEME = `${NS}.theme`;
const MOBILE_QUERY = "(max-width: 52rem)";

const $ = (id) => document.getElementById(id);

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked or full: the theme still applies for this visit.
  }
}

// --- mobile menu (disclosure pattern) --------------------------------------

function setupMenu() {
  const nav = $("primary-nav");
  const toggle = $("menu-toggle");
  const menu = $("primary-menu");
  const mobile = window.matchMedia(MOBILE_QUERY);

  const isOpen = () => toggle.getAttribute("aria-expanded") === "true";
  function setOpen(open, { returnFocus = false } = {}) {
    toggle.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("is-open", open);
    if (!open && returnFocus) toggle.focus();
  }

  toggle.addEventListener("click", () => {
    const open = !isOpen();
    setOpen(open);
    if (open) menu.querySelector("a")?.focus();
  });

  // Choosing a link closes the menu; the browser then scrolls to the target.
  menu.addEventListener("click", (event) => {
    if (event.target.closest("a") && mobile.matches) setOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) {
      event.preventDefault();
      setOpen(false, { returnFocus: true });
    }
  });

  // Close when focus or a click moves outside the navigation.
  nav.addEventListener("focusout", (event) => {
    if (isOpen() && event.relatedTarget && !nav.contains(event.relatedTarget)) setOpen(false);
  });
  document.addEventListener("pointerdown", (event) => {
    if (isOpen() && !nav.contains(event.target)) setOpen(false);
  });

  // Growing to the desktop layout resets the disclosure.
  mobile.addEventListener("change", () => {
    if (!mobile.matches) setOpen(false);
  });
}

// --- theme -----------------------------------------------------------------

function setupTheme() {
  const button = $("theme-toggle");
  const root = document.documentElement;
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  const stored = readStorage(KEY_THEME);
  let explicit = stored === "light" || stored === "dark";

  function apply(theme) {
    root.setAttribute("data-theme", theme);
    button.setAttribute("aria-pressed", String(theme === "dark"));
  }

  apply(explicit ? stored : system.matches ? "dark" : "light");

  button.addEventListener("click", () => {
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    explicit = true;
    writeStorage(KEY_THEME, next);
    apply(next);
  });

  system.addEventListener("change", () => {
    if (!explicit) apply(system.matches ? "dark" : "light");
  });
}

// --- pricing ---------------------------------------------------------------

function setupPricing() {
  const radios = document.querySelectorAll('input[name="cycle"]');
  const status = $("pricing-status");
  const seatsInput = $("seats");
  const seatsError = $("seats-error");
  const team = PLANS.find((p) => p.id === "team");
  let seats = parseSeats(seatsInput.value, team).ok ? Number(seatsInput.value) : team.minSeats;

  $("save-badge").textContent = `save ${YEARLY_DISCOUNT_PCT}%`;

  const currentCycle = () => {
    const checked = document.querySelector('input[name="cycle"]:checked');
    return checked && CYCLES.includes(checked.value) ? checked.value : "monthly";
  };

  function render() {
    const cycle = currentCycle();
    for (const plan of PLANS) {
      const card = document.querySelector(`.plan[data-plan="${plan.id}"]`);
      if (!card) continue;
      const price = priceFor(plan, cycle, plan.perSeat ? seats : 1);
      card.querySelector("[data-amount]").textContent = formatCents(price.perMonthCents);
      card.querySelector("[data-period]").textContent = plan.perSeat ? "per seat / month" : "/ month";
      card.querySelector("[data-note]").textContent = billingNote(price);
      card.dataset.cycle = cycle;
    }
    status.textContent = cycle === "yearly" ? "Showing yearly prices." : "Showing monthly prices.";
  }

  function setSeats(raw, { fromTyping = false } = {}) {
    const result = parseSeats(raw, team);
    if (!result.ok) {
      seatsInput.setAttribute("aria-invalid", "true");
      seatsError.textContent = result.error;
      seatsError.hidden = false;
      return;
    }
    seats = result.value;
    if (!fromTyping) seatsInput.value = String(seats);
    seatsInput.removeAttribute("aria-invalid");
    seatsError.hidden = true;
    seatsError.textContent = "";
    render();
  }

  for (const radio of radios) radio.addEventListener("change", render);
  seatsInput.addEventListener("input", () => setSeats(seatsInput.value, { fromTyping: true }));
  seatsInput.addEventListener("blur", () => {
    if (seatsInput.getAttribute("aria-invalid") !== "true") seatsInput.value = String(seats);
  });
  $("seats-down").addEventListener("click", () => setSeats(String(Math.max(team.minSeats, seats - 1))));
  $("seats-up").addEventListener("click", () => setSeats(String(Math.min(team.maxSeats, seats + 1))));

  render();
  status.textContent = "";
}

// --- reveal on scroll --------------------------------------------------------

function setupReveal() {
  const items = document.querySelectorAll(".reveal");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduce.matches || !("IntersectionObserver" in window)) {
    for (const item of items) item.classList.add("is-visible");
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
  );
  for (const item of items) observer.observe(item);
  // If the visitor switches to reduced motion mid-visit, show everything.
  reduce.addEventListener("change", () => {
    if (!reduce.matches) return;
    observer.disconnect();
    for (const item of items) item.classList.add("is-visible");
  });
}

// --- signup form (no network) --------------------------------------------------

function setupSignup() {
  const form = $("signup-form");
  const input = $("email");
  const error = $("email-error");
  const success = $("signup-success");
  let submitted = false;

  function showError(message) {
    input.setAttribute("aria-invalid", "true");
    error.textContent = message;
    error.hidden = false;
  }

  function clearError() {
    input.removeAttribute("aria-invalid");
    error.textContent = "";
    error.hidden = true;
  }

  form.addEventListener("submit", (event) => {
    // Never let the browser navigate or send anything.
    event.preventDefault();
    submitted = true;
    const result = validateEmail(input.value);
    if (!result.ok) {
      showError(result.error);
      input.focus();
      return;
    }
    clearError();
    $("success-email").textContent = result.value;
    form.hidden = true;
    success.hidden = false;
    $("success-title").focus();
  });

  // After the first attempt, re-check as the visitor types so errors clear promptly.
  input.addEventListener("input", () => {
    if (!submitted) return;
    const result = validateEmail(input.value);
    if (result.ok) clearError();
    else showError(result.error);
  });

  $("signup-reset").addEventListener("click", () => {
    submitted = false;
    form.reset();
    clearError();
    success.hidden = true;
    form.hidden = false;
    input.focus();
  });
}

setupMenu();
setupTheme();
setupPricing();
setupReveal();
setupSignup();
