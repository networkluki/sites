// Templates: portfolio, blog, résumé/CV, documentation, photography gallery.

import { makeTemplate, palette } from "./kit.js";
import { bookArt, heroArt, landscapeArt, logoMark, patternArt, portraitArt } from "./art.js";

// --- Portfolio -----------------------------------------------------------------------------------
const pfP = palette("#364fc7", "#f76707", "#edf2ff", "#f8f9fa");
export const portfolio = makeTemplate({
  id: "portfolio",
  name: "Portfolio",
  description: "A designer's portfolio with a filterable project grid, an about page and contact details.",
  category: "Personal",
  brand: "Mira Okafor",
  vars: { colors: { primary: "#364fc7" }, fonts: { body: "system-ui", heading: "transitional" }, headingWeight: "600" },
  nav: [["Work", "index.html"], ["About", "about.html"], ["Contact", "contact.html"]],
  footer: { text: "Illustration and interface design.", links: [["About", "about.html"], ["Contact", "contact.html"]] },
  css: `
.project img { aspect-ratio: 8 / 5; object-fit: cover; width: 100%; }
`,
  js: `
// Filter the project grid by category.
const buttons = document.querySelectorAll("[data-filter]");
buttons.forEach((button) => button.addEventListener("click", () => {
  const value = button.dataset.filter;
  buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
  document.querySelectorAll("[data-kind]").forEach((card) => { card.hidden = value !== "all" && card.dataset.kind !== value; });
}));
`,
  assets: {
    "assets/logo.svg": logoMark("M", "#364fc7"),
    "assets/p1.svg": heroArt(pfP, "Poster with blue and orange shapes"),
    "assets/p2.svg": patternArt(3, pfP, "Repeating pattern of circles and triangles"),
    "assets/p3.svg": landscapeArt(5, pfP, "Book cover with hills"),
    "assets/p4.svg": patternArt(9, palette("#0ca678", "#fab005", "#e6fcf5", "#f8f9fa"), "Green and yellow pattern for an app icon set"),
    "assets/portrait.svg": portraitArt(225, "Illustrated portrait placeholder"),
  },
  pages: [
    {
      path: "index.html",
      title: "Mira Okafor – illustration and interface design",
      description: "Selected illustration and interface design projects by Mira Okafor, a fictional designer.",
      main: `    <section class="py-5">
      <div class="container">
        <h1 class="display-5">Illustration and interface design for thoughtful products.</h1>
        <p class="lead text-body-secondary">I help small teams explain complicated things with clear pictures and calm screens.</p>
        <div class="d-flex flex-wrap gap-2 my-4" role="group" aria-label="Filter projects">
          <button class="btn btn-outline-primary" type="button" data-filter="all" aria-pressed="true">All</button>
          <button class="btn btn-outline-primary" type="button" data-filter="illustration" aria-pressed="false">Illustration</button>
          <button class="btn btn-outline-primary" type="button" data-filter="interface" aria-pressed="false">Interface</button>
        </div>
        <div class="row g-4">
          <article class="col-md-6 project" data-kind="illustration"><img class="rounded-3" src="assets/p1.svg" alt="Poster with blue and orange shapes" width="800" height="560"><h2 class="h5 mt-2">Science festival posters</h2><p class="text-body-secondary">Illustration · 2026</p></article>
          <article class="col-md-6 project" data-kind="interface"><img class="rounded-3" src="assets/p2.svg" alt="Pattern of circles and triangles used in an app" width="640" height="400"><h2 class="h5 mt-2">Weather app redesign</h2><p class="text-body-secondary">Interface · 2025</p></article>
          <article class="col-md-6 project" data-kind="illustration"><img class="rounded-3" src="assets/p3.svg" alt="Book cover with layered hills" width="840" height="560"><h2 class="h5 mt-2">Hiking guide cover</h2><p class="text-body-secondary">Illustration · 2025</p></article>
          <article class="col-md-6 project" data-kind="interface"><img class="rounded-3" src="assets/p4.svg" alt="Green and yellow icon set" width="640" height="400"><h2 class="h5 mt-2">Icon set for a library</h2><p class="text-body-secondary">Interface · 2024</p></article>
        </div>
      </div>
    </section>`,
    },
    {
      path: "about.html",
      title: "About – Mira Okafor",
      description: "About Mira Okafor, a fictional illustrator and interface designer.",
      main: `    <section class="py-5">
      <div class="container">
        <div class="row g-5 align-items-center">
          <div class="col-md-4"><img class="img-fluid rounded-4" src="assets/portrait.svg" alt="Illustrated portrait placeholder" width="320" height="320"></div>
          <div class="col-md-8">
            <h1>About me</h1>
            <p class="lead">I draw diagrams, maps and the small pictures that make interfaces friendlier.</p>
            <p>Before going independent I worked in a newsroom graphics team. I like slow mornings, long walks and clear deadlines.</p>
            <h2 class="h5 mt-4">Clients include</h2>
            <p class="text-body-secondary">A university library, two museums and several small software companies (placeholder text).</p>
          </div>
        </div>
      </div>
    </section>`,
    },
    {
      path: "contact.html",
      title: "Contact – Mira Okafor",
      description: "Get in touch about illustration or interface design work.",
      main: `    <section class="py-5">
      <div class="container" style="max-width: 640px">
        <h1>Say hello</h1>
        <p class="lead">Available for new projects from next month.</p>
        <p><a class="btn btn-primary" href="mailto:hello@example.com">hello@example.com</a></p>
      </div>
    </section>`,
    },
  ],
});

// --- Blog --------------------------------------------------------------------------------------------
const blP = palette("#c92a2a", "#1971c2", "#fff5f5", "#fffaf5");
const post = (slug, title, date, excerpt, img, alt) => `          <article class="col-md-6">
            <div class="card h-100">
              <img class="card-img-top" src="assets/${img}" alt="${alt}" width="840" height="560">
              <div class="card-body">
                <p class="small text-body-secondary mb-1"><time datetime="${date}">${new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</time></p>
                <h2 class="h5 card-title"><a class="stretched-link text-body" href="${slug}">${title}</a></h2>
                <p class="card-text">${excerpt}</p>
              </div>
            </div>
          </article>`;
export const blog = makeTemplate({
  id: "blog",
  name: "Blog",
  description: "A writing blog with a post list, an article page with readable typography and an about page.",
  category: "Personal",
  brand: "Slow Notes",
  vars: { colors: { primary: "#c92a2a" }, fonts: { body: "transitional", heading: "transitional" }, fontSize: "1.0625rem", lineHeight: "1.7", headingWeight: "700" },
  nav: [["Posts", "index.html"], ["About", "about.html"]],
  footer: { text: "Written slowly, on purpose.", links: [["About", "about.html"], ["Feed (placeholder)", "#feed"]] },
  css: `
.article { max-width: 68ch; }
.article p { margin-bottom: 1.2em; }
.article blockquote { border-left: 4px solid var(--bs-primary); padding-left: 1rem; font-style: italic; }
`,
  assets: {
    "assets/logo.svg": logoMark("S", "#c92a2a"),
    "assets/post-1.svg": landscapeArt(31, blP, "Hills under a warm sun"),
    "assets/post-2.svg": landscapeArt(32, palette("#1971c2", "#4dabf7", "#d0ebff", "#f1f8ff"), "Blue hills under a pale sun"),
  },
  pages: [
    {
      path: "index.html",
      title: "Slow Notes – essays on doing less, better",
      description: "Short essays about focus, tools and taking your time. A fictional blog for this template.",
      main: `    <section class="py-5">
      <div class="container">
        <h1 class="mb-2">Slow Notes</h1>
        <p class="lead text-body-secondary mb-5">Essays about focus, tools and taking your time.</p>
        <div class="row g-4">
${post("post-quiet-tools.html", "In praise of quiet tools", "2026-11-02", "The best tools disappear while you work. Here is how to find them.", "post-1.svg", "Hills under a warm sun")}
${post("post-quiet-tools.html", "Notes on a walking habit", "2026-10-12", "Six months of daily walks, and what they changed.", "post-2.svg", "Blue hills under a pale sun")}
        </div>
      </div>
    </section>`,
    },
    {
      path: "post-quiet-tools.html",
      title: "In praise of quiet tools – Slow Notes",
      description: "The best tools disappear while you work. A short essay on choosing calm software.",
      main: `    <article class="py-5">
      <div class="container article">
        <p class="small text-body-secondary"><time datetime="2026-11-02">2 November 2026</time> · 4 minute read</p>
        <h1 class="mb-4">In praise of quiet tools</h1>
        <img class="img-fluid rounded-3 mb-4" src="assets/post-1.svg" alt="Hills under a warm sun" width="840" height="560">
        <p>Some tools ask for attention all day long. Others wait until you need them. This post is about the second kind.</p>
        <h2 class="h4">Fewer notifications</h2>
        <p>A quiet tool tells you what changed when you open it, not every minute in between.</p>
        <blockquote><p>Attention is the only budget that never grows.</p></blockquote>
        <h2 class="h4">Plain files</h2>
        <p>If you can open your work in another program, you are never locked in.</p>
        <p><a href="index.html">← All posts</a></p>
      </div>
    </article>`,
    },
    {
      path: "about.html",
      title: "About – Slow Notes",
      description: "About this fictional blog and its writer.",
      main: `    <section class="py-5">
      <div class="container article">
        <h1>About</h1>
        <p class="lead">Slow Notes is a placeholder blog for this template. Replace this text with your own story.</p>
        <p>New posts appear about once a month. There are no comments, but email is welcome.</p>
      </div>
    </section>`,
    },
  ],
});

// --- Résumé / CV -----------------------------------------------------------------------------------
export const resume = makeTemplate({
  id: "resume",
  name: "Résumé / CV",
  description: "A one-page CV with experience, skills and education, plus a projects page. Prints cleanly.",
  category: "Personal",
  brand: "Jonas Ekholm",
  vars: { colors: { primary: "#1864ab" }, fonts: { body: "system-ui", heading: "neogrotesque" } },
  nav: [["CV", "index.html"], ["Projects", "projects.html"]],
  footer: { text: "References available on request.", links: [["Email", "mailto:jonas@example.com"]] },
  css: `
.timeline { border-left: 3px solid var(--bs-primary-border-subtle); padding-left: 1.25rem; }
.timeline > li { position: relative; margin-bottom: 1.5rem; }
.timeline > li::before { content: ""; position: absolute; left: -1.75rem; top: .4rem; width: .8rem; height: .8rem; border-radius: 50%; background: var(--bs-primary); }
@media print { header, footer .list-inline, .btn { display: none !important; } }
`,
  assets: { "assets/logo.svg": logoMark("J", "#1864ab"), "assets/portrait.svg": portraitArt(205, "Illustrated portrait placeholder") },
  pages: [
    {
      path: "index.html",
      title: "Jonas Ekholm – frontend developer (CV)",
      description: "CV of Jonas Ekholm, a fictional frontend developer: experience, skills and education.",
      main: `    <section class="py-5">
      <div class="container">
        <div class="row g-4 align-items-center mb-4">
          <div class="col-auto"><img class="rounded-circle" src="assets/portrait.svg" alt="Illustrated portrait placeholder" width="120" height="120"></div>
          <div class="col">
            <h1 class="mb-1">Jonas Ekholm</h1>
            <p class="lead mb-1">Frontend developer · accessibility and performance</p>
            <p class="mb-0 text-body-secondary">Placeholder city · <a href="mailto:jonas@example.com">jonas@example.com</a></p>
          </div>
        </div>
        <div class="row g-5">
          <div class="col-lg-8">
            <h2 class="h4">Experience</h2>
            <ol class="timeline list-unstyled">
              <li><h3 class="h6 mb-0">Senior frontend developer, a public transport agency</h3><p class="small text-body-secondary mb-1">2023 – now</p><p>Rebuilt the journey planner for screen readers and slow phones.</p></li>
              <li><h3 class="h6 mb-0">Frontend developer, a news site</h3><p class="small text-body-secondary mb-1">2019 – 2023</p><p>Cut page weight by half and introduced a design system.</p></li>
              <li><h3 class="h6 mb-0">Junior developer, a web agency</h3><p class="small text-body-secondary mb-1">2017 – 2019</p><p>Built sites for museums and small shops.</p></li>
            </ol>
          </div>
          <div class="col-lg-4">
            <h2 class="h4">Skills</h2>
            <ul class="list-unstyled d-flex flex-wrap gap-2">
              <li class="badge text-bg-primary">HTML</li><li class="badge text-bg-primary">CSS</li><li class="badge text-bg-primary">JavaScript</li><li class="badge text-bg-primary">Accessibility</li><li class="badge text-bg-primary">Performance</li>
            </ul>
            <h2 class="h4 mt-4">Education</h2>
            <p>BSc Computer Science, a placeholder university, 2017</p>
            <h2 class="h4 mt-4">Languages</h2>
            <p>English, Swedish, some German</p>
          </div>
        </div>
      </div>
    </section>`,
    },
    {
      path: "projects.html",
      title: "Projects – Jonas Ekholm",
      description: "Side projects and open-source work by Jonas Ekholm (fictional).",
      main: `    <section class="py-5">
      <div class="container">
        <h1 class="mb-4">Projects</h1>
        <div class="list-group">
          <a class="list-group-item list-group-item-action" href="#p1"><h2 class="h6 mb-1">Contrast checker</h2><p class="mb-0 small">A tiny tool that checks colour pairs against WCAG.</p></a>
          <a class="list-group-item list-group-item-action" href="#p2"><h2 class="h6 mb-1">Offline timetable</h2><p class="mb-0 small">A timetable that works without a connection.</p></a>
        </div>
      </div>
    </section>`,
    },
  ],
});

// --- Documentation --------------------------------------------------------------------------------
const docsNav = (active) => `        <nav class="col-lg-3" aria-label="Documentation">
          <ul class="nav flex-column nav-pills">
${[["Getting started", "index.html"], ["Guide", "guide.html"], ["API reference", "api.html"]].map(([l, h]) => `            <li class="nav-item"><a class="nav-link${h === active ? " active" : ""}"${h === active ? ' aria-current="page"' : ""} href="${h}">${l}</a></li>`).join("\n")}
          </ul>
        </nav>`;
export const docs = makeTemplate({
  id: "docs",
  name: "Documentation",
  description: "Product documentation with a sidebar, getting started, a guide with code samples and an API page.",
  category: "Product",
  brand: "Pagelet Docs",
  vars: { colors: { primary: "#5f3dc4" }, fonts: { body: "system-ui", heading: "system-ui", mono: "monospace" } },
  nav: [["Docs", "index.html"], ["Guide", "guide.html"], ["API", "api.html"]],
  footer: { text: "Documentation for a fictional library.", links: [["Getting started", "index.html"], ["API", "api.html"]] },
  css: `
pre { background: var(--bs-tertiary-bg); padding: 1rem; border-radius: .5rem; overflow-x: auto; }
.doc-body { max-width: 72ch; }
`,
  assets: { "assets/logo.svg": logoMark("Q", "#5f3dc4"), "assets/book.svg": bookArt(palette("#5f3dc4", "#9775fa", "#e5dbff", "#f8f9fa"), "Open book with lines of text") },
  pages: [
    {
      path: "index.html",
      title: "Getting started – Pagelet Docs",
      description: "Install Pagelet, write your first note and learn the basic ideas in five minutes.",
      main: `    <div class="container py-5">
      <div class="row g-5">
${docsNav("index.html")}
        <div class="col-lg-9 doc-body">
          <h1>Getting started</h1>
          <p class="lead">Pagelet is a fictional library for writing structured notes. This page gets you from zero to a first note.</p>
          <img class="img-fluid rounded-3 my-3" src="assets/book.svg" alt="Open book with lines of text" width="640" height="400">
          <h2 class="h4">Install</h2>
          <pre><code>npm install pagelet-notes</code></pre>
          <h2 class="h4">Write a note</h2>
          <pre><code>import { note } from "pagelet-notes";
const n = note("Hello");
console.log(n.title);</code></pre>
          <div class="alert alert-info" role="note">Tip: every function is documented in the <a href="api.html">API reference</a>.</div>
        </div>
      </div>
    </div>`,
    },
    {
      path: "guide.html",
      title: "Guide – Pagelet Docs",
      description: "Concepts and recipes for organising notes with Pagelet.",
      main: `    <div class="container py-5">
      <div class="row g-5">
${docsNav("guide.html")}
        <div class="col-lg-9 doc-body">
          <h1>Guide</h1>
          <h2 class="h4">Notes and tags</h2>
          <p>A note has a title, a body and any number of tags.</p>
          <h2 class="h4">Searching</h2>
          <p>Search looks at titles first, then bodies.</p>
          <ol><li>Open the search box.</li><li>Type a word.</li><li>Press Enter to open the first result.</li></ol>
        </div>
      </div>
    </div>`,
    },
    {
      path: "api.html",
      title: "API reference – Pagelet Docs",
      description: "Every function in the fictional Pagelet library, with parameters and return values.",
      main: `    <div class="container py-5">
      <div class="row g-5">
${docsNav("api.html")}
        <div class="col-lg-9 doc-body">
          <h1>API reference</h1>
          <div class="table-responsive">
            <table class="table">
              <caption>Functions</caption>
              <thead><tr><th scope="col">Function</th><th scope="col">Returns</th><th scope="col">Description</th></tr></thead>
              <tbody>
                <tr><td><code>note(title)</code></td><td>Note</td><td>Create a note.</td></tr>
                <tr><td><code>tag(note, name)</code></td><td>Note</td><td>Add a tag.</td></tr>
                <tr><td><code>search(query)</code></td><td>Note[]</td><td>Find notes.</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>`,
    },
  ],
});

// --- Photography --------------------------------------------------------------------------------------
const phPalettes = [
  palette("#495057", "#868e96", "#ced4da", "#f1f3f5", { sun: "#ffd43b" }),
  palette("#0b7285", "#3bc9db", "#c5f6fa", "#e3fafc", { sun: "#ffa94d" }),
  palette("#862e9c", "#da77f2", "#f3d9fa", "#f8f0fc", { sun: "#ffe066" }),
  palette("#2b8a3e", "#69db7c", "#d3f9d8", "#ebfbee", { sun: "#ffd8a8" }),
  palette("#c92a2a", "#ff8787", "#ffe3e3", "#fff5f5", { sun: "#ffec99" }),
  palette("#1864ab", "#74c0fc", "#d0ebff", "#e7f5ff", { sun: "#fff3bf" }),
];
export const photography = makeTemplate({
  id: "photography",
  name: "Photography gallery",
  description: "A dark photo portfolio with a gallery grid, a series page and a contact page.",
  category: "Personal",
  brand: "Lenslight",
  vars: { colors: { primary: "#4dabf7" }, theme: "dark", dark: { bodyBg: "#101113", bodyColor: "#e9ecef" }, fonts: { body: "neogrotesque", heading: "neogrotesque" }, headingWeight: "300" },
  nav: [["Gallery", "index.html"], ["Series", "series.html"], ["Contact", "contact.html"]],
  darkNav: true,
  footer: { text: "All images in this template are illustrations.", links: [["Series", "series.html"], ["Contact", "contact.html"]], dark: true },
  css: `
.gallery img { width: 100%; aspect-ratio: 3 / 2; object-fit: cover; border-radius: .25rem; }
.gallery figure { margin: 0; }
`,
  assets: {
    "assets/logo.svg": logoMark("L", "#4dabf7", "#212529"),
    ...Object.fromEntries(phPalettes.map((p, i) => [`assets/photo-${i + 1}.svg`, landscapeArt(40 + i, p, `Illustrated landscape ${i + 1}`)])),
  },
  pages: [
    {
      path: "index.html",
      title: "Lenslight – landscape photography",
      description: "A gallery of landscape photographs (illustrated placeholders) by a fictional photographer.",
      main: `    <section class="py-5">
      <div class="container">
        <h1 class="display-6 mb-4">Light on quiet places</h1>
        <div class="row g-3 gallery">
${phPalettes.map((_, i) => `          <figure class="col-sm-6 col-lg-4"><img src="assets/photo-${i + 1}.svg" alt="Illustrated landscape ${i + 1}: hills in layered colours" width="840" height="560"><figcaption class="small text-body-secondary mt-1">Study ${i + 1}</figcaption></figure>`).join("\n")}
        </div>
      </div>
    </section>`,
    },
    {
      path: "series.html",
      title: "Series – Lenslight",
      description: "Photo series: coastlines, forests and winter light (illustrated placeholders).",
      main: `    <section class="py-5">
      <div class="container">
        <h1 class="display-6">Series</h1>
        <div class="row g-4 mt-2">
          <div class="col-md-6"><img class="img-fluid rounded" src="assets/photo-2.svg" alt="Teal coastline illustration" width="840" height="560"><h2 class="h5 mt-2">Coastlines</h2><p class="text-body-secondary">Twelve mornings by the sea.</p></div>
          <div class="col-md-6"><img class="img-fluid rounded" src="assets/photo-4.svg" alt="Green forest hills illustration" width="840" height="560"><h2 class="h5 mt-2">Forests</h2><p class="text-body-secondary">Paths, moss and fog.</p></div>
        </div>
      </div>
    </section>`,
    },
    {
      path: "contact.html",
      title: "Contact – Lenslight",
      description: "Book a shoot or ask about prints.",
      main: `    <section class="py-5">
      <div class="container" style="max-width: 640px">
        <h1 class="display-6">Contact</h1>
        <p>For prints and commissions: <a href="mailto:studio@example.com">studio@example.com</a></p>
      </div>
    </section>`,
    },
  ],
});
