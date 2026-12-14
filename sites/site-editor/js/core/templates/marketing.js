// Templates: landing/SaaS, agency, app download page, coming soon, non-profit.

import { makeTemplate, palette } from "./kit.js";
import { chartArt, deviceArt, heartArt, heroArt, landscapeArt, logoMark, patternArt, portraitArt, rocketArt, storeBadge } from "./art.js";

const check = '<svg class="text-success flex-shrink-0" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>';

// --- Landing / SaaS ----------------------------------------------------------------------------
const saasP = palette("#4c6ef5", "#15aabf", "#dbe4ff", "#f3f6ff", { ink: "#1b2040" });
export const saas = makeTemplate({
  id: "saas",
  name: "Landing page (SaaS)",
  description: "A product landing page with features, pricing, testimonials, FAQ and a contact page.",
  category: "Business",
  brand: "Brightloom",
  vars: { colors: { primary: "#3b5bdb", secondary: "#5c677d", success: "#2b8a3e", info: "#1098ad" }, fonts: { body: "system-ui", heading: "geometric" }, radius: { base: "0.6rem", lg: "0.9rem" } },
  nav: [["Home", "index.html"], ["Pricing", "pricing.html"], ["Contact", "contact.html"]],
  cta: ["Start free", "pricing.html"],
  footer: { text: "Made for calm teams.", links: [["Pricing", "pricing.html"], ["Contact", "contact.html"], ["Privacy", "#privacy"]] },
  css: `
.hero { background: linear-gradient(180deg, #f3f6ff, #ffffff); }
.logo-strip { filter: grayscale(1); opacity: .8; }
.feature-icon { width: 3rem; height: 3rem; }
`,
  js: `
// Show the current year in the footer.
document.querySelectorAll("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });
console.log("Brightloom template loaded");
`,
  assets: {
    "assets/logo.svg": logoMark("B", "#3b5bdb"),
    "assets/hero.svg": heroArt(saasP, "Dashboard shapes in blue and teal"),
    "assets/chart.svg": chartArt(saasP, "Bar chart showing steady growth"),
  },
  pages: [
    {
      path: "index.html",
      title: "Brightloom – planning for calm teams",
      description: "Brightloom keeps plans, notes and progress in one calm place, so small teams can focus on the work.",
      main: `    <section class="hero py-5">
      <div class="container py-lg-4">
        <div class="row align-items-center g-5">
          <div class="col-lg-6">
            <p class="badge text-bg-primary mb-3">New: shared roadmaps</p>
            <h1 class="display-5 fw-bold">Plan the work, not the meetings</h1>
            <p class="lead text-body-secondary">Brightloom keeps plans, notes and progress in one calm place, so small teams can focus on the work itself.</p>
            <div class="d-flex flex-wrap gap-2 mt-4">
              <a class="btn btn-primary btn-lg" href="pricing.html">Start free</a>
              <a class="btn btn-outline-primary btn-lg" href="#features">See features</a>
            </div>
          </div>
          <div class="col-lg-6">
            <img class="img-fluid" src="assets/hero.svg" alt="Abstract dashboard shapes in blue and teal" width="800" height="560">
          </div>
        </div>
      </div>
    </section>
    <section class="py-5" id="features">
      <div class="container">
        <h2 class="text-center mb-5">Everything in one quiet workspace</h2>
        <div class="row g-4">
          <div class="col-md-4">
            <h3 class="h5">Roadmaps that stay current</h3>
            <p class="text-body-secondary">Drag priorities into place and everyone sees the same plan, instantly.</p>
          </div>
          <div class="col-md-4">
            <h3 class="h5">Notes next to the task</h3>
            <p class="text-body-secondary">Decisions live where the work happens, not in a forgotten document.</p>
          </div>
          <div class="col-md-4">
            <h3 class="h5">Progress without status meetings</h3>
            <p class="text-body-secondary">A weekly summary writes itself from what changed.</p>
          </div>
        </div>
      </div>
    </section>
    <section class="py-5 bg-body-tertiary">
      <div class="container">
        <div class="row align-items-center g-5">
          <div class="col-lg-6 order-lg-2">
            <h2>See where the week went</h2>
            <p class="text-body-secondary">Charts show what moved, what is stuck and where help is needed. No setup, no spreadsheets.</p>
            <ul class="list-unstyled d-grid gap-2">
              <li class="d-flex gap-2">${check}<span>Weekly summaries by email</span></li>
              <li class="d-flex gap-2">${check}<span>Private by default</span></li>
              <li class="d-flex gap-2">${check}<span>Export everything at any time</span></li>
            </ul>
          </div>
          <div class="col-lg-6">
            <img class="img-fluid rounded-4 shadow-sm" src="assets/chart.svg" alt="Bar chart showing steady weekly growth" width="640" height="400">
          </div>
        </div>
      </div>
    </section>
    <section class="py-5">
      <div class="container">
        <h2 class="text-center mb-4">Teams who slowed down to speed up</h2>
        <div class="row g-4">
          <div class="col-md-6">
            <figure class="card h-100 p-4 mb-0">
              <blockquote class="mb-3"><p>“We cut our planning meeting from an hour to ten minutes.”</p></blockquote>
              <figcaption class="text-body-secondary">— Operations lead, a small design studio</figcaption>
            </figure>
          </div>
          <div class="col-md-6">
            <figure class="card h-100 p-4 mb-0">
              <blockquote class="mb-3"><p>“Finally a tool that does not shout at us.”</p></blockquote>
              <figcaption class="text-body-secondary">— Founder, a three-person shop</figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
    <section class="py-5 bg-body-tertiary" id="faq">
      <div class="container" style="max-width: 760px">
        <h2 class="mb-4">Questions</h2>
        <div class="accordion" id="faq">
          <div class="accordion-item">
            <h3 class="accordion-header"><button class="accordion-button" type="button" data-bs-toggle="collapse" data-bs-target="#q1" aria-expanded="true" aria-controls="q1">Is there a free plan?</button></h3>
            <div id="q1" class="accordion-collapse collapse show" data-bs-parent="#faq"><div class="accordion-body">Yes. The free plan covers one team of up to three people.</div></div>
          </div>
          <div class="accordion-item">
            <h3 class="accordion-header"><button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#q2" aria-expanded="false" aria-controls="q2">Can I export my data?</button></h3>
            <div id="q2" class="accordion-collapse collapse" data-bs-parent="#faq"><div class="accordion-body">At any time, as plain files you can open anywhere.</div></div>
          </div>
        </div>
      </div>
    </section>
    <section class="py-5">
      <div class="container">
        <div class="p-5 rounded-4 bg-primary text-white text-center">
          <h2 class="fw-bold">Try Brightloom with your team</h2>
          <p class="lead">Free for small teams. No card needed.</p>
          <a class="btn btn-light btn-lg" href="pricing.html">See plans</a>
        </div>
      </div>
    </section>`,
    },
    {
      path: "pricing.html",
      title: "Pricing – Brightloom",
      description: "Simple monthly plans for small teams. Start free and upgrade when you grow.",
      main: `    <section class="py-5">
      <div class="container">
        <h1 class="text-center">Simple, fair pricing</h1>
        <p class="lead text-center text-body-secondary mb-5">Start free. Upgrade when your team grows.</p>
        <div class="row g-4">
          <div class="col-md-4"><div class="card h-100"><div class="card-body d-flex flex-column"><h2 class="h5">Free</h2><p class="display-6 fw-bold">€0</p><ul class="list-unstyled mb-4"><li>3 people</li><li>1 roadmap</li><li>Community help</li></ul><a class="btn btn-outline-primary mt-auto" href="contact.html">Start free</a></div></div></div>
          <div class="col-md-4"><div class="card h-100 border-primary shadow"><div class="card-body d-flex flex-column"><h2 class="h5">Team</h2><p class="display-6 fw-bold">€8 <small class="fs-6 fw-normal text-body-secondary">per person / month</small></p><ul class="list-unstyled mb-4"><li>Unlimited roadmaps</li><li>Weekly summaries</li><li>Email help</li></ul><a class="btn btn-primary mt-auto" href="contact.html">Choose Team</a></div></div></div>
          <div class="col-md-4"><div class="card h-100"><div class="card-body d-flex flex-column"><h2 class="h5">Organisation</h2><p class="display-6 fw-bold">Let’s talk</p><ul class="list-unstyled mb-4"><li>Single sign-on</li><li>Audit log</li><li>Named contact</li></ul><a class="btn btn-outline-primary mt-auto" href="contact.html">Contact us</a></div></div></div>
        </div>
        <div class="table-responsive mt-5">
          <table class="table align-middle">
            <caption>What each plan includes</caption>
            <thead><tr><th scope="col">Feature</th><th scope="col">Free</th><th scope="col">Team</th><th scope="col">Organisation</th></tr></thead>
            <tbody>
              <tr><th scope="row">Roadmaps</th><td>1</td><td>Unlimited</td><td>Unlimited</td></tr>
              <tr><th scope="row">History</th><td>30 days</td><td>1 year</td><td>Unlimited</td></tr>
              <tr><th scope="row">Help</th><td>Forum</td><td>Email</td><td>Named contact</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>`,
    },
    {
      path: "contact.html",
      title: "Contact – Brightloom",
      description: "Questions about Brightloom or a plan for your organisation? Send us a message.",
      main: `    <section class="py-5">
      <div class="container" style="max-width: 680px">
        <h1>Talk to us</h1>
        <p class="lead text-body-secondary">We answer within one working day.</p>
        <form action="" method="post" class="mt-4">
          <div class="mb-3"><label class="form-label" for="c-name">Name</label><input class="form-control" id="c-name" name="name" autocomplete="name" required></div>
          <div class="mb-3"><label class="form-label" for="c-email">Work email</label><input class="form-control" id="c-email" name="email" type="email" autocomplete="email" required></div>
          <div class="mb-3"><label class="form-label" for="c-size">Team size</label><select class="form-select" id="c-size" name="size"><option>1–5</option><option>6–20</option><option>21 or more</option></select></div>
          <div class="mb-3"><label class="form-label" for="c-msg">Message</label><textarea class="form-control" id="c-msg" name="message" rows="5"></textarea></div>
          <button class="btn btn-primary" type="submit">Send</button>
        </form>
      </div>
    </section>`,
    },
  ],
});

// --- Agency --------------------------------------------------------------------------------------
const agP = palette("#e8590c", "#7048e8", "#ffe8cc", "#fff7f0", { ink: "#212529" });
export const agency = makeTemplate({
  id: "agency",
  name: "Creative agency",
  description: "A bold studio site with services, selected work, a process and a contact page.",
  category: "Business",
  brand: "Orbit & Ash",
  vars: { colors: { primary: "#c2410c", secondary: "#5f3dc4", dark: "#17171c" }, fonts: { body: "humanist", heading: "neogrotesque" }, headingWeight: "800", radius: { base: "0", lg: "0", sm: "0" } },
  nav: [["Studio", "index.html"], ["Services", "services.html"], ["Contact", "contact.html"]],
  darkNav: true,
  footer: { text: "Independent design studio.", links: [["Services", "services.html"], ["Contact", "contact.html"]], dark: true },
  css: `
.display-hero { font-size: clamp(2.5rem, 7vw, 5.5rem); line-height: .95; letter-spacing: -.02em; }
.work-card img { transition: transform .3s ease; }
@media (prefers-reduced-motion: no-preference) { .work-card:hover img { transform: scale(1.03); } }
`,
  assets: {
    "assets/logo.svg": logoMark("O", "#c2410c"),
    "assets/work-1.svg": patternArt(7, agP, "Pattern of orange and violet shapes"),
    "assets/work-2.svg": heroArt(agP, "Poster with circles and lines"),
    "assets/work-3.svg": landscapeArt(11, agP, "Stylised hills at sunset"),
  },
  pages: [
    {
      path: "index.html",
      title: "Orbit & Ash – independent design studio",
      description: "Orbit & Ash designs brands, websites and campaigns for people who make useful things.",
      main: `    <section class="py-5 bg-dark text-white">
      <div class="container py-5">
        <h1 class="display-hero fw-bold">We make useful things look as good as they work.</h1>
        <p class="lead col-lg-7 mt-4">Brand identities, websites and campaigns for small companies with big ideas.</p>
        <a class="btn btn-primary btn-lg mt-3" href="contact.html">Start a project</a>
      </div>
    </section>
    <section class="py-5">
      <div class="container">
        <h2 class="mb-4">Selected work</h2>
        <div class="row g-4">
          <div class="col-md-4"><a class="work-card d-block overflow-hidden text-decoration-none" href="services.html"><img class="img-fluid" src="assets/work-1.svg" alt="Pattern of orange and violet shapes for a packaging project" width="640" height="400"><p class="mt-2 mb-0 fw-semibold text-body">Packaging for a tea shop</p></a></div>
          <div class="col-md-4"><a class="work-card d-block overflow-hidden text-decoration-none" href="services.html"><img class="img-fluid" src="assets/work-2.svg" alt="Poster with circles and lines for a festival" width="800" height="560"><p class="mt-2 mb-0 fw-semibold text-body">Festival identity</p></a></div>
          <div class="col-md-4"><a class="work-card d-block overflow-hidden text-decoration-none" href="services.html"><img class="img-fluid" src="assets/work-3.svg" alt="Stylised hills at sunset for a travel guide" width="840" height="560"><p class="mt-2 mb-0 fw-semibold text-body">Travel guide website</p></a></div>
        </div>
      </div>
    </section>
    <section class="py-5 bg-body-tertiary">
      <div class="container">
        <h2 class="mb-4">How we work</h2>
        <ol class="row g-4 list-unstyled">
          <li class="col-md-4"><p class="h1 text-primary fw-bold mb-1">01</p><h3 class="h5">Listen</h3><p>We start with your customers, not with our favourite fonts.</p></li>
          <li class="col-md-4"><p class="h1 text-primary fw-bold mb-1">02</p><h3 class="h5">Sketch</h3><p>Quick rough ideas, shared early, so nothing surprises you.</p></li>
          <li class="col-md-4"><p class="h1 text-primary fw-bold mb-1">03</p><h3 class="h5">Ship</h3><p>We finish properly: files, guidelines and a launch plan.</p></li>
        </ol>
      </div>
    </section>`,
    },
    {
      path: "services.html",
      title: "Services – Orbit & Ash",
      description: "Brand identity, websites and campaigns, with clear prices and timelines.",
      main: `    <section class="py-5">
      <div class="container">
        <h1 class="mb-4">Services</h1>
        <div class="row g-4">
          <div class="col-lg-4"><div class="border p-4 h-100"><h2 class="h4">Brand identity</h2><p>Name checks, logo, colours, type and a short guide your team will actually read.</p><p class="fw-semibold">From four weeks</p></div></div>
          <div class="col-lg-4"><div class="border p-4 h-100"><h2 class="h4">Websites</h2><p>Fast, accessible sites that you can edit yourself after launch.</p><p class="fw-semibold">From six weeks</p></div></div>
          <div class="col-lg-4"><div class="border p-4 h-100"><h2 class="h4">Campaigns</h2><p>Posters, social posts and short films around one clear idea.</p><p class="fw-semibold">From three weeks</p></div></div>
        </div>
      </div>
    </section>`,
    },
    {
      path: "contact.html",
      title: "Contact – Orbit & Ash",
      description: "Tell us about your project and we will reply within two working days.",
      main: `    <section class="py-5">
      <div class="container" style="max-width: 680px">
        <h1>Start a project</h1>
        <form action="" method="post" class="mt-4">
          <div class="mb-3"><label class="form-label" for="a-name">Your name</label><input class="form-control" id="a-name" autocomplete="name" required></div>
          <div class="mb-3"><label class="form-label" for="a-email">Email</label><input class="form-control" id="a-email" type="email" autocomplete="email" required></div>
          <fieldset class="mb-3"><legend class="form-label fs-6">What do you need?</legend>
            <div class="form-check"><input class="form-check-input" type="checkbox" id="a-brand"><label class="form-check-label" for="a-brand">Brand identity</label></div>
            <div class="form-check"><input class="form-check-input" type="checkbox" id="a-web"><label class="form-check-label" for="a-web">Website</label></div>
          </fieldset>
          <div class="mb-3"><label class="form-label" for="a-msg">About the project</label><textarea class="form-control" id="a-msg" rows="5"></textarea></div>
          <button class="btn btn-primary" type="submit">Send</button>
        </form>
      </div>
    </section>`,
    },
  ],
});

// --- App download --------------------------------------------------------------------------------
const appP = palette("#12b886", "#228be6", "#d3f9d8", "#f1fbf6", { ink: "#14213d" });
export const app = makeTemplate({
  id: "app",
  name: "App download page",
  description: "A mobile app page with screenshots, features, download buttons and a privacy page.",
  category: "Product",
  brand: "Ripplet",
  vars: { colors: { primary: "#0b7285", success: "#2b8a3e" }, fonts: { body: "rounded", heading: "rounded" }, radius: { base: "1rem", lg: "1.5rem" } },
  nav: [["App", "index.html"], ["Privacy", "privacy.html"]],
  cta: ["Download", "#download"],
  footer: { text: "A calmer way to track habits.", links: [["Privacy", "privacy.html"], ["Support", "#support"]] },
  css: `
.app-hero { background: radial-gradient(circle at 80% 20%, #c5f6fa, transparent 55%), #f8f9fa; }
.screens img { max-height: 520px; width: auto; }
`,
  assets: {
    "assets/logo.svg": logoMark("T", "#0b7285"),
    "assets/screen-1.svg": deviceArt(appP, "App home screen with a habit list"),
    "assets/screen-2.svg": deviceArt(palette("#228be6", "#7950f2", "#d0ebff", "#f3f0ff", { ink: "#14213d" }), "App statistics screen"),
    "assets/badge-a.svg": storeBadge("Mobile store", appP),
    "assets/badge-b.svg": storeBadge("App market", appP),
  },
  pages: [
    {
      path: "index.html",
      title: "Ripplet – a calmer habit tracker",
      description: "Ripplet helps you build small daily habits without streak anxiety. Free on phones and tablets.",
      main: `    <section class="app-hero py-5">
      <div class="container">
        <div class="row align-items-center g-5">
          <div class="col-lg-6">
            <h1 class="display-5 fw-bold">Small habits, no pressure</h1>
            <p class="lead text-body-secondary">Ripplet helps you build tiny daily routines without streak anxiety. Miss a day? Your progress stays.</p>
            <div class="d-flex flex-wrap gap-3 mt-4" id="download">
              <a href="#download" aria-label="Download from the mobile store (placeholder)"><img src="assets/badge-a.svg" alt="" width="200" height="60"></a>
              <a href="#download" aria-label="Download from the app market (placeholder)"><img src="assets/badge-b.svg" alt="" width="200" height="60"></a>
            </div>
          </div>
          <div class="col-lg-6 text-center screens">
            <img class="img-fluid" src="assets/screen-1.svg" alt="Ripplet home screen showing a list of three habits" width="420" height="760">
          </div>
        </div>
      </div>
    </section>
    <section class="py-5">
      <div class="container">
        <h2 class="text-center mb-5">Built around how habits really work</h2>
        <div class="row g-4 text-center">
          <div class="col-md-4"><h3 class="h5">Gentle reminders</h3><p class="text-body-secondary">One nudge a day, at the time you choose.</p></div>
          <div class="col-md-4"><h3 class="h5">Weekly view</h3><p class="text-body-secondary">See patterns instead of broken streaks.</p></div>
          <div class="col-md-4"><h3 class="h5">Works offline</h3><p class="text-body-secondary">Your data stays on your phone unless you choose to sync.</p></div>
        </div>
      </div>
    </section>
    <section class="py-5 bg-body-tertiary">
      <div class="container">
        <div class="row align-items-center g-5">
          <div class="col-lg-6 text-center screens"><img class="img-fluid" src="assets/screen-2.svg" alt="Ripplet statistics screen with weekly cards" width="420" height="760"></div>
          <div class="col-lg-6">
            <h2>Progress you can feel</h2>
            <p class="text-body-secondary">Monthly summaries highlight what got easier. No badges, no leaderboards.</p>
            <a class="btn btn-primary btn-lg" href="#download">Get Ripplet</a>
          </div>
        </div>
      </div>
    </section>`,
    },
    {
      path: "privacy.html",
      title: "Privacy – Ripplet",
      description: "What Ripplet stores, where it stays and how to delete it.",
      main: `    <section class="py-5">
      <div class="container" style="max-width: 760px">
        <h1>Privacy</h1>
        <p class="lead">This is placeholder text for a privacy page. Replace it with your own policy.</p>
        <h2 class="h4 mt-4">What the app stores</h2>
        <p>Habit names, check-ins and reminder times, on your device.</p>
        <h2 class="h4 mt-4">Sync</h2>
        <p>Sync is optional. When you turn it on, your data is encrypted before it leaves the device.</p>
        <h2 class="h4 mt-4">Deleting your data</h2>
        <p>Delete the app, or use Settings → Delete everything.</p>
      </div>
    </section>`,
    },
  ],
});

// --- Coming soon ------------------------------------------------------------------------------------
const csP = palette("#9775fa", "#f783ac", "#e5dbff", "#1c1630", { ink: "#120f22", card: "#f8f9fa" });
export const comingSoon = makeTemplate({
  id: "comingsoon",
  name: "Coming soon",
  description: "A one-page teaser with a countdown and a newsletter signup.",
  category: "Single page",
  brand: "Skyfold",
  vars: { colors: { primary: "#7048e8" }, theme: "dark", dark: { bodyBg: "#151127", bodyColor: "#e9e6f5" }, fonts: { body: "geometric", heading: "geometric" } },
  nav: null,
  footer: { text: "Launching soon.", links: [["Contact", "mailto:hello@example.com"]] },
  css: `
.teaser { min-height: 80vh; }
.countdown span { min-width: 4.5rem; }
`,
  js: `
// Countdown to a placeholder launch date 30 days from the first visit.
const target = Date.now() + 30 * 24 * 3600 * 1000;
function tick() {
  const left = Math.max(0, target - Date.now());
  const parts = { days: Math.floor(left / 86400000), hours: Math.floor(left / 3600000) % 24, minutes: Math.floor(left / 60000) % 60 };
  for (const [k, v] of Object.entries(parts)) {
    const el = document.querySelector('[data-count="' + k + '"]');
    if (el) el.textContent = String(v).padStart(2, "0");
  }
}
tick();
setInterval(tick, 30000);
`,
  assets: { "assets/logo.svg": logoMark("N", "#7048e8"), "assets/rocket.svg": rocketArt(csP, "Rocket lifting off among stars") },
  pages: [
    {
      path: "index.html",
      header: "",
      title: "Skyfold – launching soon",
      description: "Skyfold is a night-sky field guide for curious beginners. Sign up to hear when it launches.",
      main: `    <section class="teaser d-flex align-items-center py-5">
      <div class="container text-center">
        <img class="mb-4" src="assets/rocket.svg" alt="Rocket lifting off among stars" width="180" height="180">
        <h1 class="display-4 fw-bold">Something new is on its way</h1>
        <p class="lead col-lg-7 mx-auto">Skyfold is a field guide to the night sky for curious beginners.</p>
        <div class="countdown d-flex justify-content-center gap-3 my-4" aria-label="Time until launch">
          <span class="p-3 rounded-3 bg-body-tertiary"><strong class="d-block fs-2" data-count="days">30</strong>days</span>
          <span class="p-3 rounded-3 bg-body-tertiary"><strong class="d-block fs-2" data-count="hours">00</strong>hours</span>
          <span class="p-3 rounded-3 bg-body-tertiary"><strong class="d-block fs-2" data-count="minutes">00</strong>minutes</span>
        </div>
        <form class="row g-2 justify-content-center" action="">
          <div class="col-sm-6 col-lg-4"><label class="visually-hidden" for="n-email">Email address</label><input class="form-control form-control-lg" id="n-email" type="email" autocomplete="email" placeholder="you@example.com"></div>
          <div class="col-auto"><button class="btn btn-primary btn-lg" type="submit">Notify me</button></div>
        </form>
      </div>
    </section>`,
    },
  ],
});

// --- Non-profit --------------------------------------------------------------------------------------
const npP = palette("#2f9e44", "#f08c00", "#d3f9d8", "#f4fbf3", { ink: "#1b3a24" });
export const nonprofit = makeTemplate({
  id: "nonprofit",
  name: "Non-profit",
  description: "A charity site with a mission, programmes, impact numbers, ways to help and an about page.",
  category: "Community",
  brand: "Plotshare Gardens",
  vars: { colors: { primary: "#2b7a38", warning: "#f59f00" }, fonts: { body: "humanist", heading: "old-style" }, headingWeight: "700" },
  nav: [["Home", "index.html"], ["Get involved", "get-involved.html"], ["About", "about.html"]],
  cta: ["Donate", "get-involved.html#donate"],
  footer: { text: "A registered charity (placeholder number 000000).", links: [["Get involved", "get-involved.html"], ["About", "about.html"]] },
  css: `
.impact strong { font-size: 2.5rem; }
`,
  assets: {
    "assets/logo.svg": logoMark("P", "#2b7a38"),
    "assets/hands.svg": heartArt(npP, "Two hands holding a green heart"),
    "assets/garden.svg": landscapeArt(21, npP, "Community garden on rolling hills"),
  },
  pages: [
    {
      path: "index.html",
      title: "Plotshare Gardens – community gardens for everyone",
      description: "Plotshare Gardens turns empty lots into shared gardens where neighbours grow food together.",
      main: `    <section class="py-5">
      <div class="container">
        <div class="row align-items-center g-5">
          <div class="col-lg-6">
            <h1 class="display-5 fw-bold">Gardens that grow neighbours</h1>
            <p class="lead text-body-secondary">We turn empty lots into shared gardens where people grow food, skills and friendships.</p>
            <a class="btn btn-primary btn-lg" href="get-involved.html">Get involved</a>
          </div>
          <div class="col-lg-6"><img class="img-fluid rounded-4" src="assets/garden.svg" alt="Illustrated community garden on rolling hills" width="840" height="560"></div>
        </div>
      </div>
    </section>
    <section class="py-5 bg-body-tertiary impact">
      <div class="container">
        <h2 class="text-center mb-4">This year, together</h2>
        <div class="row text-center g-4">
          <div class="col-6 col-md-3"><strong class="d-block">14</strong>gardens</div>
          <div class="col-6 col-md-3"><strong class="d-block">620</strong>volunteers</div>
          <div class="col-6 col-md-3"><strong class="d-block">9 t</strong>food grown</div>
          <div class="col-6 col-md-3"><strong class="d-block">48</strong>workshops</div>
        </div>
        <p class="small text-center text-body-secondary mt-3">Placeholder figures for this template.</p>
      </div>
    </section>
    <section class="py-5">
      <div class="container">
        <h2 class="mb-4">Our programmes</h2>
        <div class="row g-4">
          <div class="col-md-4"><div class="card h-100 p-3"><h3 class="h5">Grow together</h3><p>Shared plots with tools, seeds and a weekly mentor.</p></div></div>
          <div class="col-md-4"><div class="card h-100 p-3"><h3 class="h5">School gardens</h3><p>Lessons outdoors, from compost to cooking.</p></div></div>
          <div class="col-md-4"><div class="card h-100 p-3"><h3 class="h5">Harvest kitchen</h3><p>Monthly meals made from what the gardens produce.</p></div></div>
        </div>
      </div>
    </section>`,
    },
    {
      path: "get-involved.html",
      title: "Get involved – Plotshare Gardens",
      description: "Volunteer, donate or start a garden in your neighbourhood.",
      main: `    <section class="py-5">
      <div class="container">
        <h1>Get involved</h1>
        <div class="row g-4 mt-2">
          <div class="col-lg-6"><h2 class="h4">Volunteer</h2><p>Join a garden near you on Saturday mornings. No experience needed.</p><a class="btn btn-outline-primary" href="#volunteer">Find a garden</a></div>
          <div class="col-lg-6" id="donate"><h2 class="h4">Donate</h2><p>This template has no real payments. Link this button to your donation provider.</p><a class="btn btn-primary" href="#donate">Donate (placeholder)</a></div>
        </div>
        <img class="img-fluid mt-5 rounded-4" src="assets/hands.svg" alt="Two hands holding a green heart" width="640" height="440">
      </div>
    </section>`,
    },
    {
      path: "about.html",
      title: "About – Plotshare Gardens",
      description: "Who we are, how we started and how we spend every donation.",
      main: `    <section class="py-5">
      <div class="container" style="max-width: 760px">
        <h1>About us</h1>
        <p class="lead">Plotshare Gardens began when a few neighbours cleared one empty lot. Now we look after fourteen gardens.</p>
        <h2 class="h4 mt-4">How we spend donations</h2>
        <ul><li>Seeds, tools and water</li><li>Workshops and mentors</li><li>Accessible paths and raised beds</li></ul>
      </div>
    </section>`,
    },
  ],
});

export { portraitArt };
