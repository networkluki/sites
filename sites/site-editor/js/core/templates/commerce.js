// Templates: restaurant/café, product shop (static, no payments), event/conference, real estate.

import { makeTemplate, palette } from "./kit.js";
import { foodArt, houseArt, logoMark, portraitArt, productArt, stageArt } from "./art.js";

// --- Restaurant / café -------------------------------------------------------------------------
const rsP = palette("#b35c1e", "#5c940d", "#fff0e0", "#fdf6ec", { ink: "#3b2a1a" });
const dish = (name, desc, price) => `            <li class="d-flex justify-content-between gap-3 py-2 border-bottom"><span><strong>${name}</strong><br><span class="text-body-secondary">${desc}</span></span><span class="fw-semibold">${price}</span></li>`;
export const restaurant = makeTemplate({
  id: "restaurant",
  name: "Restaurant / café",
  description: "A warm café site with opening hours, a menu page and a reservation request form.",
  category: "Local business",
  brand: "Cedar & Crumb",
  vars: { colors: { primary: "#9c4221", success: "#5c940d" }, fonts: { body: "humanist", heading: "slab" }, light: { bodyBg: "#fffdf8", bodyColor: "#2b2118" }, headingWeight: "700" },
  nav: [["Home", "index.html"], ["Menu", "menu.html"], ["Reservations", "reservations.html"]],
  cta: ["Book a table", "reservations.html"],
  footer: { text: "Open daily from 8:00.", links: [["Menu", "menu.html"], ["Reservations", "reservations.html"]] },
  css: `
.hours dt { font-weight: 600; }
.menu-list { list-style: none; padding: 0; }
`,
  assets: {
    "assets/logo.svg": logoMark("C", "#9c4221"),
    "assets/plate.svg": foodArt(rsP, "Illustrated plate with seasonal vegetables"),
    "assets/plate-2.svg": foodArt(palette("#5c940d", "#e67700", "#ebfbee", "#f8f9f0", { ink: "#2b2118" }), "Illustrated plate with a green salad"),
  },
  pages: [
    {
      path: "index.html",
      title: "Cedar & Crumb – neighbourhood café and bakery",
      description: "Fresh bread, seasonal plates and good coffee in a fictional neighbourhood café.",
      main: `    <section class="py-5">
      <div class="container">
        <div class="row align-items-center g-5">
          <div class="col-lg-6">
            <h1 class="display-5 fw-bold">Bread from the oven, every morning</h1>
            <p class="lead text-body-secondary">A small café with seasonal plates, slow coffee and a long table for friends.</p>
            <a class="btn btn-primary btn-lg" href="menu.html">See the menu</a>
          </div>
          <div class="col-lg-6"><img class="img-fluid rounded-4" src="assets/plate.svg" alt="Illustrated plate with seasonal vegetables" width="640" height="480"></div>
        </div>
      </div>
    </section>
    <section class="py-5 bg-body-tertiary">
      <div class="container">
        <div class="row g-5">
          <div class="col-md-6">
            <h2>Opening hours</h2>
            <dl class="row hours">
              <dt class="col-6">Monday – Friday</dt><dd class="col-6">8:00 – 18:00</dd>
              <dt class="col-6">Saturday</dt><dd class="col-6">9:00 – 17:00</dd>
              <dt class="col-6">Sunday</dt><dd class="col-6">9:00 – 15:00</dd>
            </dl>
          </div>
          <div class="col-md-6">
            <h2>Find us</h2>
            <address>12 Placeholder Street<br>Old Town</address>
            <p>Step-free entrance and a quiet corner for prams.</p>
          </div>
        </div>
      </div>
    </section>`,
    },
    {
      path: "menu.html",
      title: "Menu – Cedar & Crumb",
      description: "Breakfast, lunch and bakes. Prices are placeholders.",
      main: `    <section class="py-5">
      <div class="container" style="max-width: 820px">
        <h1 class="mb-4">Menu</h1>
        <div class="row g-5">
          <div class="col-md-6">
            <h2 class="h4">Breakfast</h2>
            <ul class="menu-list">
${dish("Sourdough toast", "Butter, honey or jam", "€5")}
${dish("Porridge", "Oats, apple, cinnamon", "€6")}
${dish("Eggs on rye", "Herbs, pickled onion", "€9")}
            </ul>
          </div>
          <div class="col-md-6">
            <h2 class="h4">Lunch</h2>
            <ul class="menu-list">
${dish("Soup of the day", "With fresh bread", "€8")}
${dish("Green salad", "Seeds, feta, lemon", "€10")}
${dish("Roast vegetables", "Tahini, grains", "€12")}
            </ul>
          </div>
        </div>
        <img class="img-fluid rounded-4 mt-4" src="assets/plate-2.svg" alt="Illustrated plate with a green salad" width="640" height="480">
      </div>
    </section>`,
    },
    {
      path: "reservations.html",
      title: "Reservations – Cedar & Crumb",
      description: "Request a table. We confirm by email.",
      main: `    <section class="py-5">
      <div class="container" style="max-width: 640px">
        <h1>Book a table</h1>
        <p class="lead">Send a request and we will confirm by email.</p>
        <form action="" method="post">
          <div class="row g-3">
            <div class="col-sm-6"><label class="form-label" for="r-name">Name</label><input class="form-control" id="r-name" autocomplete="name" required></div>
            <div class="col-sm-6"><label class="form-label" for="r-email">Email</label><input class="form-control" id="r-email" type="email" autocomplete="email" required></div>
            <div class="col-sm-6"><label class="form-label" for="r-date">Date</label><input class="form-control" id="r-date" type="date" required></div>
            <div class="col-sm-6"><label class="form-label" for="r-people">People</label><select class="form-select" id="r-people"><option>2</option><option>3</option><option>4</option><option>5 or more</option></select></div>
          </div>
          <button class="btn btn-primary mt-4" type="submit">Request table</button>
        </form>
      </div>
    </section>`,
    },
  ],
});

// --- Shop (static) ------------------------------------------------------------------------------------
const shP = palette("#1c7ed6", "#f59f00", "#e7f5ff", "#f8f9fa");
const products = [
  ["mug", "Stoneware mug", "€18", "Glazed by hand, holds 300 ml."],
  ["lamp", "Desk lamp", "€64", "Warm light with a linen shade."],
  ["plant", "Potted fern", "€22", "Easy care, loves shade."],
  ["bag", "Canvas tote", "€24", "Heavy cotton, inside pocket."],
  ["chair", "Reading chair", "€240", "Oak frame, wool cushion."],
  ["clock", "Wall clock", "€45", "Silent sweep movement."],
];
export const shop = makeTemplate({
  id: "shop",
  name: "Product shop (static)",
  description: "A small home-goods shop with a product grid, a product page and a static basket. No real payments.",
  category: "Shop",
  brand: "Hearth Goods",
  vars: { colors: { primary: "#1864ab", warning: "#f59f00" }, fonts: { body: "system-ui", heading: "didone" }, headingWeight: "600" },
  nav: [["Shop", "index.html"], ["Product", "product.html"], ["Basket", "cart.html"]],
  footer: { text: "A demonstration shop; nothing is for sale.", links: [["Basket", "cart.html"], ["Delivery", "#delivery"]] },
  css: `
.product-card img { background: var(--bs-tertiary-bg); }
`,
  js: `
// A pretend basket counter for the static template (no payments).
let count = 0;
document.querySelectorAll("[data-add]").forEach((button) => button.addEventListener("click", () => {
  count += 1;
  document.querySelectorAll("[data-basket]").forEach((el) => { el.textContent = String(count); });
  console.info("Added to basket:", button.dataset.add);
}));
`,
  assets: {
    "assets/logo.svg": logoMark("H", "#1864ab"),
    ...Object.fromEntries(products.map(([kind]) => [`assets/${kind}.svg`, productArt(kind, shP)])),
  },
  pages: [
    {
      path: "index.html",
      title: "Hearth Goods – things for a calm home",
      description: "Mugs, lamps and plants for a calm home. A static demonstration shop.",
      main: `    <section class="py-5">
      <div class="container">
        <div class="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-4">
          <div><h1 class="mb-1">Things for a calm home</h1><p class="lead text-body-secondary mb-0">Made by small workshops. This shop is a demonstration.</p></div>
          <a class="btn btn-outline-primary" href="cart.html">Basket (<span data-basket>0</span>)</a>
        </div>
        <div class="row g-4">
${products.map(([kind, name, price, desc]) => `          <div class="col-sm-6 col-lg-4">
            <div class="card h-100 product-card">
              <img class="card-img-top" src="assets/${kind}.svg" alt="Illustration of a ${name.toLowerCase()}" width="640" height="480">
              <div class="card-body d-flex flex-column">
                <h2 class="h5 card-title">${name}</h2>
                <p class="card-text text-body-secondary">${desc}</p>
                <p class="fw-bold">${price}</p>
                <button class="btn btn-primary mt-auto" type="button" data-add="${name}">Add to basket</button>
              </div>
            </div>
          </div>`).join("\n")}
        </div>
      </div>
    </section>`,
    },
    {
      path: "product.html",
      title: "Stoneware mug – Hearth Goods",
      description: "A hand-glazed stoneware mug that holds 300 ml.",
      main: `    <section class="py-5">
      <div class="container">
        <nav aria-label="Breadcrumb"><ol class="breadcrumb"><li class="breadcrumb-item"><a href="index.html">Shop</a></li><li class="breadcrumb-item active" aria-current="page">Stoneware mug</li></ol></nav>
        <div class="row g-5">
          <div class="col-md-6"><img class="img-fluid rounded-4" src="assets/mug.svg" alt="Illustration of a blue stoneware mug" width="640" height="480"></div>
          <div class="col-md-6">
            <h1>Stoneware mug</h1>
            <p class="fs-4 fw-bold">€18</p>
            <p>Glazed by hand in a small workshop. Each one is slightly different. Holds 300 ml.</p>
            <label class="form-label" for="qty">Quantity</label>
            <input class="form-control mb-3" id="qty" type="number" min="1" value="1" style="max-width: 8rem">
            <button class="btn btn-primary btn-lg" type="button" data-add="Stoneware mug">Add to basket</button>
            <p class="small text-body-secondary mt-3">Demonstration only: nothing will be charged.</p>
          </div>
        </div>
      </div>
    </section>`,
    },
    {
      path: "cart.html",
      title: "Basket – Hearth Goods",
      description: "Your basket in the demonstration shop.",
      main: `    <section class="py-5">
      <div class="container" style="max-width: 760px">
        <h1>Basket</h1>
        <div class="table-responsive">
          <table class="table align-middle">
            <caption>Items in your basket (example)</caption>
            <thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col" class="text-end">Price</th></tr></thead>
            <tbody><tr><td>Stoneware mug</td><td>1</td><td class="text-end">€18</td></tr><tr><td>Potted fern</td><td>1</td><td class="text-end">€22</td></tr></tbody>
            <tfoot><tr><th scope="row" colspan="2">Total</th><td class="text-end fw-bold">€40</td></tr></tfoot>
          </table>
        </div>
        <div class="alert alert-warning" role="note">This is a static template. Connect a real shop system before taking payments.</div>
        <a class="btn btn-primary" href="index.html">Continue shopping</a>
      </div>
    </section>`,
    },
  ],
});

// --- Event / conference -------------------------------------------------------------------------------
const evP = palette("#e64980", "#7950f2", "#ffdeeb", "#1a1033", { ink: "#120b24", card: "#f8f0fc", sun: "#ffd43b" });
const speaker = (name, topic, hue) => `          <div class="col-6 col-md-3 text-center"><img class="img-fluid rounded-circle mb-2" src="assets/speaker-${hue}.svg" alt="Illustrated portrait placeholder for ${name}" width="320" height="320"><h3 class="h6 mb-0">${name}</h3><p class="small text-body-secondary">${topic}</p></div>`;
const speakers = [["Ada Lindqvist", "Design systems", 330], ["Tomás Reyes", "Web performance", 20], ["Yuki Sato", "Accessible forms", 200], ["Leila Nasser", "Typography", 280]];
export const event = makeTemplate({
  id: "event",
  name: "Event / conference",
  description: "A one-day conference with speakers, a schedule, venue details and tickets.",
  category: "Events",
  brand: "Gridline Day",
  vars: { colors: { primary: "#c2255c", secondary: "#6741d9" }, fonts: { body: "geometric", heading: "geometric" }, headingWeight: "800" },
  nav: [["Home", "index.html"], ["Schedule", "schedule.html"], ["Speakers", "speakers.html"]],
  cta: ["Tickets", "index.html#tickets"],
  footer: { text: "A fictional one-day web conference.", links: [["Schedule", "schedule.html"], ["Speakers", "speakers.html"]] },
  css: `
.event-hero { background: #1a1033; }
`,
  assets: {
    "assets/logo.svg": logoMark("F", "#c2255c"),
    "assets/stage.svg": stageArt(evP, "Conference stage with lights and an audience"),
    ...Object.fromEntries(speakers.map(([, , hue]) => [`assets/speaker-${hue}.svg`, portraitArt(hue)])),
  },
  pages: [
    {
      path: "index.html",
      title: "Gridline Day 2027 – a one-day web conference",
      description: "Talks on design systems, performance and accessibility. One day, one track, one city.",
      main: `    <section class="event-hero text-white py-5">
      <div class="container py-4">
        <div class="row align-items-center g-5">
          <div class="col-lg-6">
            <p class="text-uppercase fw-semibold mb-2">14 May 2027 · Placeholder City</p>
            <h1 class="display-4 fw-bold">Gridline Day</h1>
            <p class="lead">One day, one track, eight talks about building better websites.</p>
            <a class="btn btn-primary btn-lg" href="#tickets">Get tickets</a>
          </div>
          <div class="col-lg-6"><img class="img-fluid rounded-4" src="assets/stage.svg" alt="Conference stage with lights and an audience" width="840" height="480"></div>
        </div>
      </div>
    </section>
    <section class="py-5">
      <div class="container">
        <h2 class="mb-4">Speakers</h2>
        <div class="row g-4">
${speakers.map(([n, t, hue]) => speaker(n, t, hue)).join("\n")}
        </div>
        <p class="small text-body-secondary">Speakers are fictional placeholders.</p>
      </div>
    </section>
    <section class="py-5 bg-body-tertiary" id="tickets">
      <div class="container">
        <h2 class="mb-4">Tickets</h2>
        <div class="row g-4">
          <div class="col-md-6"><div class="card h-100 p-4"><h3 class="h5">Standard</h3><p class="display-6 fw-bold">€149</p><p>Talks, lunch and the evening social.</p><a class="btn btn-outline-primary" href="#tickets">Choose (placeholder)</a></div></div>
          <div class="col-md-6"><div class="card h-100 p-4 border-primary"><h3 class="h5">Student</h3><p class="display-6 fw-bold">€49</p><p>Same day, with a valid student card.</p><a class="btn btn-primary" href="#tickets">Choose (placeholder)</a></div></div>
        </div>
      </div>
    </section>`,
    },
    {
      path: "schedule.html",
      title: "Schedule – Gridline Day 2027",
      description: "The full day: talks, breaks and the evening social.",
      main: `    <section class="py-5">
      <div class="container" style="max-width: 860px">
        <h1 class="mb-4">Schedule</h1>
        <div class="table-responsive">
          <table class="table">
            <caption>14 May 2027 (times are local)</caption>
            <thead><tr><th scope="col">Time</th><th scope="col">Session</th></tr></thead>
            <tbody>
              <tr><td>09:00</td><td>Doors open and coffee</td></tr>
              <tr><td>09:30</td><td>Design systems that last</td></tr>
              <tr><td>10:30</td><td>Fast by default</td></tr>
              <tr><td>12:00</td><td>Lunch</td></tr>
              <tr><td>13:30</td><td>Forms everyone can use</td></tr>
              <tr><td>15:00</td><td>Type on screens</td></tr>
              <tr><td>18:00</td><td>Evening social</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>`,
    },
    {
      path: "speakers.html",
      title: "Speakers – Gridline Day 2027",
      description: "Meet the speakers of Gridline Day (fictional placeholders).",
      main: `    <section class="py-5">
      <div class="container">
        <h1 class="mb-4">Speakers</h1>
        <div class="row g-4">
${speakers.map(([n, t, hue]) => speaker(n, t, hue).replace("<h3", "<h2").replace("</h3>", "</h2>")).join("\n")}
        </div>
      </div>
    </section>`,
    },
  ],
});

// --- Real estate -----------------------------------------------------------------------------------------
const reP = palette("#2f9e44", "#1971c2", "#d3f9d8", "#eef7ff", { ink: "#1d2b3a" });
const listing = (seed, title, price, beds, area) => `          <div class="col-md-6 col-lg-4">
            <div class="card h-100">
              <img class="card-img-top" src="assets/house-${seed}.svg" alt="Illustration of ${title.toLowerCase()}" width="640" height="420">
              <div class="card-body">
                <p class="badge text-bg-success mb-2">For sale</p>
                <h2 class="h5 card-title"><a class="stretched-link text-body" href="listing.html">${title}</a></h2>
                <p class="fw-bold mb-1">${price}</p>
                <p class="small text-body-secondary mb-0">${beds} bedrooms · ${area} m²</p>
              </div>
            </div>
          </div>`;
export const realestate = makeTemplate({
  id: "realestate",
  name: "Real-estate listings",
  description: "An estate agent site with a search form, property listings, a listing page and contact.",
  category: "Local business",
  brand: "Lindenrow Homes",
  vars: { colors: { primary: "#1864ab", success: "#2b8a3e" }, fonts: { body: "system-ui", heading: "transitional" } },
  nav: [["Listings", "index.html"], ["Featured home", "listing.html"], ["Contact", "contact.html"]],
  cta: ["Book a viewing", "contact.html"],
  footer: { text: "A fictional estate agent.", links: [["Listings", "index.html"], ["Contact", "contact.html"]] },
  css: `
.search-box { background: var(--bs-body-bg); }
`,
  assets: {
    "assets/logo.svg": logoMark("K", "#1864ab"),
    ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((s) => [`assets/house-${s}.svg`, houseArt(s, reP)])),
  },
  pages: [
    {
      path: "index.html",
      title: "Lindenrow Homes – homes for sale",
      description: "Browse homes for sale near you. Placeholder listings for this template.",
      main: `    <section class="py-5 bg-body-tertiary">
      <div class="container">
        <h1 class="display-6 fw-bold">Find a home that fits</h1>
        <form class="row g-2 mt-3 p-3 rounded-3 shadow-sm search-box" action="" role="search" aria-label="Search homes">
          <div class="col-md-5"><label class="form-label" for="s-where">Area</label><input class="form-control" id="s-where" placeholder="Town or postcode"></div>
          <div class="col-md-3"><label class="form-label" for="s-beds">Bedrooms</label><select class="form-select" id="s-beds"><option>Any</option><option>1+</option><option>2+</option><option>3+</option></select></div>
          <div class="col-md-2"><label class="form-label" for="s-max">Max price</label><select class="form-select" id="s-max"><option>Any</option><option>€300k</option><option>€500k</option></select></div>
          <div class="col-md-2 d-flex align-items-end"><button class="btn btn-primary w-100" type="submit">Search</button></div>
        </form>
      </div>
    </section>
    <section class="py-5">
      <div class="container">
        <div class="row g-4">
${listing(1, "Garden cottage", "€285,000", 2, 74)}
${listing(2, "Family house", "€410,000", 4, 132)}
${listing(3, "Corner townhouse", "€350,000", 3, 98)}
${listing(4, "Lakeside cabin", "€199,000", 2, 56)}
${listing(5, "Modern villa", "€620,000", 5, 210)}
${listing(6, "Village home", "€240,000", 3, 88)}
        </div>
      </div>
    </section>`,
    },
    {
      path: "listing.html",
      title: "Family house, 4 bedrooms – Lindenrow Homes",
      description: "A bright four-bedroom family house with a large garden (placeholder listing).",
      main: `    <section class="py-5">
      <div class="container">
        <nav aria-label="Breadcrumb"><ol class="breadcrumb"><li class="breadcrumb-item"><a href="index.html">Listings</a></li><li class="breadcrumb-item active" aria-current="page">Family house</li></ol></nav>
        <div class="row g-5">
          <div class="col-lg-7"><img class="img-fluid rounded-4" src="assets/house-2.svg" alt="Illustration of a family house with a large garden" width="640" height="420"></div>
          <div class="col-lg-5">
            <h1>Family house</h1>
            <p class="fs-3 fw-bold">€410,000</p>
            <dl class="row">
              <dt class="col-6">Bedrooms</dt><dd class="col-6">4</dd>
              <dt class="col-6">Living area</dt><dd class="col-6">132 m²</dd>
              <dt class="col-6">Plot</dt><dd class="col-6">640 m²</dd>
              <dt class="col-6">Energy rating</dt><dd class="col-6">B (placeholder)</dd>
            </dl>
            <a class="btn btn-primary btn-lg" href="contact.html">Book a viewing</a>
          </div>
        </div>
      </div>
    </section>`,
    },
    {
      path: "contact.html",
      title: "Contact – Lindenrow Homes",
      description: "Book a viewing or ask for a free valuation.",
      main: `    <section class="py-5">
      <div class="container" style="max-width: 640px">
        <h1>Book a viewing</h1>
        <form action="" method="post">
          <div class="mb-3"><label class="form-label" for="k-name">Name</label><input class="form-control" id="k-name" autocomplete="name" required></div>
          <div class="mb-3"><label class="form-label" for="k-phone">Phone</label><input class="form-control" id="k-phone" type="tel" autocomplete="tel"></div>
          <div class="mb-3"><label class="form-label" for="k-msg">Which home?</label><textarea class="form-control" id="k-msg" rows="4"></textarea></div>
          <button class="btn btn-primary" type="submit">Send request</button>
        </form>
      </div>
    </section>`,
    },
  ],
});
