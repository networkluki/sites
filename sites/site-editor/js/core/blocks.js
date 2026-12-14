// Block library: Bootstrap 5 snippets to drag or tap onto a page. Images are small inline
// SVG data URIs so blocks work offline and in the export without extra files.

const svg = (body, w = 400, h = 250) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`).replace(/%20/g, " ").replace(/%3D/g, "=").replace(/%3A/g, ":").replace(/%2F/g, "/").replace(/%2C/g, ",")}`;

const picture = (hue, w = 400, h = 250) => svg(`<rect width="${w}" height="${h}" fill="hsl(${hue} 60% 88%)"/><circle cx="${w * 0.72}" cy="${h * 0.3}" r="${h * 0.12}" fill="hsl(${hue} 70% 70%)"/><path d="M0 ${h} L${w * 0.35} ${h * 0.45} L${w * 0.6} ${h * 0.75} L${w * 0.78} ${h * 0.55} L${w} ${h * 0.85} V${h} Z" fill="hsl(${hue} 45% 55%)"/>`, w, h);

const avatar = (hue) => svg(`<rect width="96" height="96" rx="48" fill="hsl(${hue} 55% 85%)"/><circle cx="48" cy="38" r="17" fill="hsl(${hue} 40% 45%)"/><path d="M18 84c4-17 16-25 30-25s26 8 30 25" fill="hsl(${hue} 40% 45%)"/>`, 96, 96);

const ICONS = {
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  shield: '<path d="M12 2 4 5v6c0 5 3.5 9.5 8 11 4.5-1.5 8-6 8-11V5z"/>',
  heart: '<path d="M12 21s-8-5.3-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.7-8 11-8 11z"/>',
  star: '<path d="m12 2 3 6.5 7 .8-5.2 4.7 1.5 7L12 17.5 5.7 21l1.5-7L2 9.3l7-.8z"/>',
  check: '<path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/>',
  chat: '<path d="M4 4h16v12H8l-4 4z"/>',
};

export const iconSVG = (name, cls = "") => `<svg class="${cls}" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[name] || ICONS.star}</svg>`;

export const BLOCK_CATEGORIES = ["Basic", "Layout", "Navigation", "Hero", "Content", "Marketing", "Media", "Forms", "Components", "Footer"];

const B = [];
const add = (id, name, category, icon, html, tag = null) => B.push({ id, name, category, icon, html: `${html.trim()}\n`, tag });

// --- basic elements -------------------------------------------------------------------------
add("h1", "Heading 1", "Basic", "type", "<h1>Main heading</h1>");
add("h2", "Heading 2", "Basic", "type", "<h2>Section heading</h2>");
add("h3", "Heading 3", "Basic", "type", "<h3>Subheading</h3>");
add("h4", "Heading 4", "Basic", "type", "<h4>Small heading</h4>");
add("h5", "Heading 5", "Basic", "type", "<h5>Minor heading</h5>");
add("h6", "Heading 6", "Basic", "type", "<h6>Label heading</h6>");
add("p", "Paragraph", "Basic", "text", "<p>Write something people will want to read. Short paragraphs are easier to scan.</p>");
add("lead", "Lead text", "Basic", "text", '<p class="lead">A larger introduction that sets the scene for the section.</p>');
add("blockquote", "Blockquote", "Basic", "chat", `<figure>
  <blockquote class="blockquote">
    <p>Good design is as little design as possible.</p>
  </blockquote>
  <figcaption class="blockquote-footer">A thoughtful designer</figcaption>
</figure>`);
add("ul", "List", "Basic", "format", `<ul>
  <li>First item</li>
  <li>Second item</li>
  <li>Third item</li>
</ul>`);
add("ol", "Numbered list", "Basic", "format", `<ol>
  <li>Plan</li>
  <li>Build</li>
  <li>Launch</li>
</ol>`);
add("link", "Link", "Basic", "link", '<a href="#">A link</a>', "a");
add("button", "Button", "Basic", "box", '<a class="btn btn-primary" href="#" role="button">Get started</a>', "a");
add("image", "Image", "Basic", "image", `<img class="img-fluid rounded" src="${picture(210, 800, 450)}" alt="Placeholder landscape illustration" width="800" height="450">`, "img");
add("icon", "Icon", "Basic", "star", iconSVG("star", "text-primary"), "svg");
add("hr", "Divider", "Basic", "minus", '<hr class="my-4">');
add("spacer", "Spacer", "Basic", "spacing", '<div class="py-4" aria-hidden="true"></div>');
add("custom", "Custom HTML", "Basic", "code", "<div>Custom HTML</div>");

// --- layout --------------------------------------------------------------------------------
add("container", "Container", "Layout", "layout", `<div class="container py-4">
  <p>Content inside a centred container.</p>
</div>`);
add("row2", "Row, 2 columns", "Layout", "layout", `<div class="row g-4">
  <div class="col-md-6">
    <p>First column</p>
  </div>
  <div class="col-md-6">
    <p>Second column</p>
  </div>
</div>`);
add("row3", "Row, 3 columns", "Layout", "layout", `<div class="row g-4">
  <div class="col-md-4"><p>One</p></div>
  <div class="col-md-4"><p>Two</p></div>
  <div class="col-md-4"><p>Three</p></div>
</div>`);
add("col", "Column", "Layout", "layout", '<div class="col"><p>Column</p></div>');
add("section", "Section", "Layout", "layout", `<section class="py-5">
  <div class="container">
    <h2>New section</h2>
    <p>Add blocks inside this section.</p>
  </div>
</section>`);
add("flexrow", "Flex row", "Layout", "layout", `<div class="d-flex flex-wrap gap-3 align-items-center">
  <span class="badge text-bg-primary">One</span>
  <span class="badge text-bg-secondary">Two</span>
  <span class="badge text-bg-success">Three</span>
</div>`);

// --- navigation ------------------------------------------------------------------------------
add("navbar", "Navbar", "Navigation", "menu", `<nav class="navbar navbar-expand-lg bg-body-tertiary" aria-label="Main">
  <div class="container">
    <a class="navbar-brand fw-bold" href="index.html">Brand</a>
    <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#nav-main" aria-controls="nav-main" aria-expanded="false" aria-label="Toggle navigation">
      <span class="navbar-toggler-icon"></span>
    </button>
    <div class="collapse navbar-collapse" id="nav-main">
      <ul class="navbar-nav ms-auto mb-2 mb-lg-0">
        <li class="nav-item"><a class="nav-link active" aria-current="page" href="index.html">Home</a></li>
        <li class="nav-item"><a class="nav-link" href="#features">Features</a></li>
        <li class="nav-item"><a class="nav-link" href="#pricing">Pricing</a></li>
      </ul>
      <a class="btn btn-primary ms-lg-3" href="#contact">Contact</a>
    </div>
  </div>
</nav>`);
add("navbar-dark", "Navbar, dark", "Navigation", "menu", `<nav class="navbar navbar-expand-md navbar-dark bg-dark" aria-label="Main">
  <div class="container">
    <a class="navbar-brand" href="index.html">Brand</a>
    <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#nav-dark" aria-controls="nav-dark" aria-expanded="false" aria-label="Toggle navigation">
      <span class="navbar-toggler-icon"></span>
    </button>
    <div class="collapse navbar-collapse" id="nav-dark">
      <ul class="navbar-nav me-auto">
        <li class="nav-item"><a class="nav-link active" aria-current="page" href="index.html">Home</a></li>
        <li class="nav-item"><a class="nav-link" href="#about">About</a></li>
        <li class="nav-item"><a class="nav-link" href="#work">Work</a></li>
      </ul>
    </div>
  </div>
</nav>`);
add("navbar-centered", "Navbar, centred", "Navigation", "menu", `<header class="py-3 border-bottom">
  <div class="container d-flex flex-wrap justify-content-center align-items-center gap-3">
    <a class="fs-4 fw-bold text-body text-decoration-none me-md-auto" href="index.html">Brand</a>
    <nav aria-label="Main">
      <ul class="nav nav-pills">
        <li class="nav-item"><a class="nav-link active" aria-current="page" href="index.html">Home</a></li>
        <li class="nav-item"><a class="nav-link" href="#features">Features</a></li>
        <li class="nav-item"><a class="nav-link" href="#faq">FAQ</a></li>
      </ul>
    </nav>
  </div>
</header>`);
add("breadcrumb", "Breadcrumbs", "Navigation", "chevron", `<nav aria-label="Breadcrumb">
  <ol class="breadcrumb">
    <li class="breadcrumb-item"><a href="index.html">Home</a></li>
    <li class="breadcrumb-item"><a href="#">Library</a></li>
    <li class="breadcrumb-item active" aria-current="page">Data</li>
  </ol>
</nav>`);
add("pagination", "Pagination", "Navigation", "chevron", `<nav aria-label="Pages">
  <ul class="pagination">
    <li class="page-item disabled"><span class="page-link">Previous</span></li>
    <li class="page-item active" aria-current="page"><span class="page-link">1</span></li>
    <li class="page-item"><a class="page-link" href="#">2</a></li>
    <li class="page-item"><a class="page-link" href="#">3</a></li>
    <li class="page-item"><a class="page-link" href="#">Next</a></li>
  </ul>
</nav>`);

// --- hero ----------------------------------------------------------------------------------------
add("hero-centered", "Hero, centred", "Hero", "star", `<section class="py-5 text-center bg-body-tertiary">
  <div class="container py-lg-5">
    <h1 class="display-4 fw-bold">Build something people love</h1>
    <p class="lead col-lg-8 mx-auto text-body-secondary">A clear promise in one or two sentences. Say who it is for and what changes for them.</p>
    <div class="d-flex flex-wrap justify-content-center gap-2 mt-4">
      <a class="btn btn-primary btn-lg px-4" href="#">Get started</a>
      <a class="btn btn-outline-secondary btn-lg px-4" href="#">Learn more</a>
    </div>
  </div>
</section>`);
add("hero-split", "Hero with image", "Hero", "image", `<section class="py-5">
  <div class="container">
    <div class="row align-items-center g-5">
      <div class="col-lg-6">
        <h1 class="display-5 fw-bold lh-1 mb-3">Your work, beautifully organised</h1>
        <p class="lead">Plan, share and ship in one calm place. No clutter, no noise.</p>
        <div class="d-flex flex-wrap gap-2">
          <a class="btn btn-primary btn-lg" href="#">Try it free</a>
          <a class="btn btn-link btn-lg" href="#">See how it works</a>
        </div>
      </div>
      <div class="col-lg-6">
        <img class="img-fluid rounded-4 shadow" src="${picture(230, 700, 480)}" alt="Abstract illustration of hills under a sun" width="700" height="480">
      </div>
    </div>
  </div>
</section>`);
add("hero-dark", "Hero, dark", "Hero", "star", `<section class="py-5 text-white bg-dark">
  <div class="container py-5">
    <p class="text-uppercase fw-semibold small mb-2">New release</p>
    <h1 class="display-4 fw-bold">Fast. Focused. Yours.</h1>
    <p class="lead col-lg-7">Everything you need to launch, nothing you do not.</p>
    <a class="btn btn-light btn-lg mt-3" href="#">Download</a>
  </div>
</section>`);

// --- content / marketing ------------------------------------------------------------------------------
const feature = (icon, title, text) => `    <div class="col-md-4">
      <div class="d-inline-flex align-items-center justify-content-center bg-primary text-white rounded-3 p-2 mb-3">${iconSVG(icon)}</div>
      <h3 class="h5">${title}</h3>
      <p class="text-body-secondary">${text}</p>
    </div>`;
add("features", "Features", "Marketing", "grid", `<section class="py-5" id="features">
  <div class="container">
    <h2 class="mb-4">Why people choose us</h2>
    <div class="row g-4">
${feature("bolt", "Quick to start", "Set up in minutes with sensible defaults you can change later.")}
${feature("shield", "Private by design", "Your data stays yours. Clear settings, no surprises.")}
${feature("heart", "Made with care", "Small details, steady improvements and friendly support.")}
    </div>
  </div>
</section>`);
add("feature-list", "Feature checklist", "Marketing", "check", `<ul class="list-unstyled d-grid gap-2">
  <li class="d-flex gap-2">${iconSVG("check", "text-success flex-shrink-0")}<span>Unlimited projects</span></li>
  <li class="d-flex gap-2">${iconSVG("check", "text-success flex-shrink-0")}<span>Works offline</span></li>
  <li class="d-flex gap-2">${iconSVG("check", "text-success flex-shrink-0")}<span>Export anytime</span></li>
</ul>`);
const tier = (name, price, items, featured = false) => `      <div class="col-md-4">
        <div class="card h-100${featured ? " border-primary shadow" : ""}">
          <div class="card-body d-flex flex-column">
            <h3 class="h5 card-title">${name}</h3>
            <p class="display-6 fw-bold mb-3">${price}<small class="fs-6 fw-normal text-body-secondary"> / month</small></p>
            <ul class="list-unstyled mb-4">
${items.map((i) => `              <li>${i}</li>`).join("\n")}
            </ul>
            <a class="btn ${featured ? "btn-primary" : "btn-outline-primary"} mt-auto" href="#">Choose ${name}</a>
          </div>
        </div>
      </div>`;
add("pricing", "Pricing", "Marketing", "box", `<section class="py-5" id="pricing">
  <div class="container">
    <h2 class="text-center mb-4">Simple pricing</h2>
    <div class="row g-4">
${tier("Starter", "€0", ["1 project", "Community help", "Basic themes"])}
${tier("Pro", "€12", ["Unlimited projects", "Priority help", "All themes"], true)}
${tier("Team", "€29", ["Everything in Pro", "5 seats", "Shared library"])}
    </div>
  </div>
</section>`);
const quote = (text, name, role, hue) => `      <div class="col-md-4">
        <figure class="card h-100 p-4 mb-0">
          <blockquote class="mb-3"><p>“${text}”</p></blockquote>
          <figcaption class="d-flex align-items-center gap-3">
            <img class="rounded-circle" src="${avatar(hue)}" alt="" width="48" height="48">
            <span><strong class="d-block">${name}</strong><small class="text-body-secondary">${role}</small></span>
          </figcaption>
        </figure>
      </div>`;
add("testimonials", "Testimonials", "Marketing", "chat", `<section class="py-5 bg-body-tertiary">
  <div class="container">
    <h2 class="text-center mb-4">What people say</h2>
    <div class="row g-4">
${quote("We shipped our new site in a weekend.", "Sam Rivera", "Studio owner", 20)}
${quote("Clear, calm and quick. Exactly what we needed.", "Jordan Lee", "Product lead", 200)}
${quote("Our visitors find what they need much faster now.", "Alex Morgan", "Librarian", 280)}
    </div>
  </div>
</section>`);
add("faq", "FAQ accordion", "Content", "help", `<section class="py-5" id="faq">
  <div class="container">
    <h2 class="mb-4">Frequently asked questions</h2>
    <div class="accordion" id="faq-list">
      <div class="accordion-item">
        <h3 class="accordion-header">
          <button class="accordion-button" type="button" data-bs-toggle="collapse" data-bs-target="#faq-1" aria-expanded="true" aria-controls="faq-1">How do I get started?</button>
        </h3>
        <div id="faq-1" class="accordion-collapse collapse show" data-bs-parent="#faq-list">
          <div class="accordion-body">Create an account, pick a template and edit the text. You can publish when you are ready.</div>
        </div>
      </div>
      <div class="accordion-item">
        <h3 class="accordion-header">
          <button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#faq-2" aria-expanded="false" aria-controls="faq-2">Can I cancel at any time?</button>
        </h3>
        <div id="faq-2" class="accordion-collapse collapse" data-bs-parent="#faq-list">
          <div class="accordion-body">Yes. There are no contracts; you keep access until the end of the period.</div>
        </div>
      </div>
      <div class="accordion-item">
        <h3 class="accordion-header">
          <button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#faq-3" aria-expanded="false" aria-controls="faq-3">Do you offer support?</button>
        </h3>
        <div id="faq-3" class="accordion-collapse collapse" data-bs-parent="#faq-list">
          <div class="accordion-body">Our team answers questions by email on weekdays.</div>
        </div>
      </div>
    </div>
  </div>
</section>`);
const member = (name, role, hue) => `      <div class="col-6 col-lg-3 text-center">
        <img class="rounded-circle mb-3 img-fluid" src="${avatar(hue)}" alt="Illustrated portrait placeholder for ${name}" width="96" height="96">
        <h3 class="h6 mb-0">${name}</h3>
        <p class="small text-body-secondary">${role}</p>
      </div>`;
add("team", "Team", "Content", "grid", `<section class="py-5">
  <div class="container">
    <h2 class="text-center mb-4">Meet the team</h2>
    <div class="row g-4">
${member("Robin Hart", "Founder", 15)}
${member("Kai Ono", "Design", 170)}
${member("Noor Haddad", "Engineering", 260)}
${member("Elin Berg", "Support", 320)}
    </div>
  </div>
</section>`);
add("gallery", "Gallery", "Media", "image", `<section class="py-5">
  <div class="container">
    <h2 class="mb-4">Gallery</h2>
    <div class="row g-3">
${[10, 50, 130, 190, 240, 300].map((h, i) => `      <div class="col-6 col-md-4"><img class="img-fluid rounded" src="${picture(h, 600, 400)}" alt="Gallery placeholder image ${i + 1}" width="600" height="400"></div>`).join("\n")}
    </div>
  </div>
</section>`);
const stat = (n, label) => `      <div class="col-6 col-md-3"><p class="display-6 fw-bold mb-0">${n}</p><p class="text-body-secondary">${label}</p></div>`;
add("stats", "Stats", "Content", "sliders", `<section class="py-5 text-center">
  <div class="container">
    <div class="row g-4">
${stat("120+", "Projects")}
${stat("98%", "Happy clients")}
${stat("24", "Countries")}
${stat("7", "Years")}
    </div>
  </div>
</section>`);
add("cta", "Call to action", "Marketing", "bolt", `<section class="py-5">
  <div class="container">
    <div class="p-5 rounded-4 bg-primary text-white text-center">
      <h2 class="fw-bold">Ready to begin?</h2>
      <p class="lead mb-4">Start today. It takes less than a minute.</p>
      <a class="btn btn-light btn-lg" href="#">Create your site</a>
    </div>
  </div>
</section>`);
add("contact", "Contact form", "Forms", "chat", `<section class="py-5" id="contact">
  <div class="container" style="max-width: 640px">
    <h2 class="mb-4">Contact us</h2>
    <form action="" method="post">
      <div class="mb-3">
        <label class="form-label" for="contact-name">Name</label>
        <input class="form-control" id="contact-name" name="name" type="text" autocomplete="name" required>
      </div>
      <div class="mb-3">
        <label class="form-label" for="contact-email">Email</label>
        <input class="form-control" id="contact-email" name="email" type="email" autocomplete="email" required>
      </div>
      <div class="mb-3">
        <label class="form-label" for="contact-message">Message</label>
        <textarea class="form-control" id="contact-message" name="message" rows="5" required></textarea>
      </div>
      <button class="btn btn-primary" type="submit">Send message</button>
      <p class="form-text mt-2">This form has no backend yet: set the form's action to your form service.</p>
    </form>
  </div>
</section>`);
add("newsletter", "Newsletter signup", "Forms", "chat", `<form class="row g-2 align-items-end" action="">
  <div class="col-sm">
    <label class="form-label" for="news-email">Email address</label>
    <input class="form-control" id="news-email" type="email" autocomplete="email" placeholder="you@example.com">
  </div>
  <div class="col-sm-auto"><button class="btn btn-primary" type="submit">Subscribe</button></div>
</form>`);

// --- footers ---------------------------------------------------------------------------------------------
add("footer", "Footer", "Footer", "layout", `<footer class="py-4 border-top">
  <div class="container d-flex flex-wrap justify-content-between align-items-center gap-3">
    <p class="mb-0 text-body-secondary">© 2026 Brand. All rights reserved.</p>
    <ul class="nav">
      <li class="nav-item"><a class="nav-link px-2 text-body-secondary" href="#">Privacy</a></li>
      <li class="nav-item"><a class="nav-link px-2 text-body-secondary" href="#">Terms</a></li>
      <li class="nav-item"><a class="nav-link px-2 text-body-secondary" href="#contact">Contact</a></li>
    </ul>
  </div>
</footer>`);
add("footer-columns", "Footer, columns", "Footer", "layout", `<footer class="pt-5 pb-3 bg-dark text-white">
  <div class="container">
    <div class="row g-4">
      <div class="col-md-4">
        <p class="fs-5 fw-bold">Brand</p>
        <p class="text-white-50">Short line about what you do.</p>
      </div>
      <div class="col-6 col-md-4">
        <p class="fw-semibold">Company</p>
        <ul class="list-unstyled">
          <li><a class="link-light" href="#">About</a></li>
          <li><a class="link-light" href="#">Careers</a></li>
        </ul>
      </div>
      <div class="col-6 col-md-4">
        <p class="fw-semibold">Help</p>
        <ul class="list-unstyled">
          <li><a class="link-light" href="#">Support</a></li>
          <li><a class="link-light" href="#">Contact</a></li>
        </ul>
      </div>
    </div>
    <p class="small text-white-50 border-top border-secondary pt-3 mt-3 mb-0">© 2026 Brand</p>
  </div>
</footer>`);

// --- components ----------------------------------------------------------------------------------------
const card = (title, hue) => `    <div class="col-md-4">
      <div class="card h-100">
        <img class="card-img-top img-fluid" src="${picture(hue, 600, 340)}" alt="Placeholder image for ${title}" width="600" height="340">
        <div class="card-body">
          <h3 class="h5 card-title">${title}</h3>
          <p class="card-text">A short description that helps people decide.</p>
          <a class="btn btn-outline-primary" href="#">Read more</a>
        </div>
      </div>
    </div>`;
add("cards", "Cards", "Components", "grid", `<div class="row g-4">
${card("First card", 200)}
${card("Second card", 140)}
${card("Third card", 30)}
</div>`);
add("card", "Card", "Components", "box", `<div class="card">
  <div class="card-body">
    <h3 class="h5 card-title">Card title</h3>
    <p class="card-text">Some quick example text for the card.</p>
    <a class="btn btn-primary" href="#">Go somewhere</a>
  </div>
</div>`);
add("tabs", "Tabs", "Components", "layout", `<div>
  <ul class="nav nav-tabs" role="tablist">
    <li class="nav-item" role="presentation"><button class="nav-link active" id="tab-a" data-bs-toggle="tab" data-bs-target="#pane-a" type="button" role="tab" aria-controls="pane-a" aria-selected="true">Overview</button></li>
    <li class="nav-item" role="presentation"><button class="nav-link" id="tab-b" data-bs-toggle="tab" data-bs-target="#pane-b" type="button" role="tab" aria-controls="pane-b" aria-selected="false">Details</button></li>
  </ul>
  <div class="tab-content border border-top-0 p-3">
    <div class="tab-pane fade show active" id="pane-a" role="tabpanel" aria-labelledby="tab-a" tabindex="0">Overview content.</div>
    <div class="tab-pane fade" id="pane-b" role="tabpanel" aria-labelledby="tab-b" tabindex="0">More detailed content.</div>
  </div>
</div>`);
add("carousel", "Carousel", "Media", "image", `<div id="carousel-main" class="carousel slide" data-bs-ride="false" aria-label="Featured images">
  <div class="carousel-inner rounded">
${[200, 30, 140].map((h, i) => `    <div class="carousel-item${i === 0 ? " active" : ""}"><img class="d-block w-100 h-auto" src="${picture(h, 1200, 500)}" alt="Slide ${i + 1} placeholder" width="1200" height="500"></div>`).join("\n")}
  </div>
  <button class="carousel-control-prev" type="button" data-bs-target="#carousel-main" data-bs-slide="prev"><span class="carousel-control-prev-icon" aria-hidden="true"></span><span class="visually-hidden">Previous</span></button>
  <button class="carousel-control-next" type="button" data-bs-target="#carousel-main" data-bs-slide="next"><span class="carousel-control-next-icon" aria-hidden="true"></span><span class="visually-hidden">Next</span></button>
</div>`);
add("modal", "Modal trigger", "Components", "box", `<div>
  <button type="button" class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#info-modal">Open details</button>
  <div class="modal fade" id="info-modal" tabindex="-1" aria-labelledby="info-modal-title" aria-hidden="true">
    <div class="modal-dialog">
      <div class="modal-content">
        <div class="modal-header">
          <h2 class="modal-title fs-5" id="info-modal-title">Details</h2>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
        </div>
        <div class="modal-body"><p>Extra information appears here.</p></div>
        <div class="modal-footer"><button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button></div>
      </div>
    </div>
  </div>
</div>`);
add("alert", "Alert", "Components", "info", '<div class="alert alert-info" role="status">Heads up: this is an informational message.</div>');
add("badges", "Badges", "Components", "box", `<p>
  <span class="badge text-bg-primary">New</span>
  <span class="badge text-bg-success">Ready</span>
  <span class="badge text-bg-warning">Beta</span>
</p>`);
add("table", "Table", "Content", "grid", `<div class="table-responsive">
  <table class="table table-striped align-middle">
    <caption>Plans compared</caption>
    <thead>
      <tr><th scope="col">Plan</th><th scope="col">Projects</th><th scope="col">Price</th></tr>
    </thead>
    <tbody>
      <tr><td>Starter</td><td>1</td><td>€0</td></tr>
      <tr><td>Pro</td><td>Unlimited</td><td>€12</td></tr>
      <tr><td>Team</td><td>Unlimited</td><td>€29</td></tr>
    </tbody>
  </table>
</div>`);
add("map", "Map placeholder", "Media", "pin", `<figure class="mb-0">
  <a class="d-block ratio ratio-21x9 rounded overflow-hidden" href="https://www.openstreetmap.org/" aria-label="Open the map (OpenStreetMap)">
    <img src="${svg('<rect width="840" height="360" fill="#e8f0e3"/><path d="M0 250 C200 200 300 300 520 230 S800 180 840 200" stroke="#9ec5fe" stroke-width="22" fill="none"/><path d="M120 0 L220 360 M600 0 L540 360 M0 120 L840 90" stroke="#fff" stroke-width="10"/><circle cx="420" cy="160" r="18" fill="#dc3545"/><circle cx="420" cy="160" r="7" fill="#fff"/>', 840, 360)}" alt="Map placeholder showing a marked location" width="840" height="360">
  </a>
  <figcaption class="small text-body-secondary mt-2">Replace the link with your address on OpenStreetMap.</figcaption>
</figure>`);
add("video", "Video (click to load)", "Media", "play", `<div class="ratio ratio-16x9 rounded overflow-hidden bg-dark" data-youtube="" data-title="Product tour">
  <button type="button" class="btn btn-dark w-100 h-100 d-flex flex-column align-items-center justify-content-center gap-2" data-video-play>
    <svg width="64" height="64" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
    <span>Play video: Product tour</span>
    <small class="text-white-50">Loads from youtube-nocookie.com when you press play</small>
  </button>
</div>`);
add("progress", "Progress bar", "Components", "sliders", `<div class="progress" role="progressbar" aria-label="Project progress" aria-valuenow="60" aria-valuemin="0" aria-valuemax="100">
  <div class="progress-bar" style="width: 60%">60%</div>
</div>`);
add("list-group", "List group", "Components", "format", `<ul class="list-group">
  <li class="list-group-item active" aria-current="true">Selected item</li>
  <li class="list-group-item">Second item</li>
  <li class="list-group-item">Third item</li>
</ul>`);
add("positioned", "Positioned box", "Layout", "box", `<div class="position-relative border rounded bg-body-tertiary" style="height: 260px">
  <div class="position-absolute p-3 bg-primary text-white rounded shadow" style="left: 24px; top: 24px; width: 180px">Drag me</div>
  <div class="position-absolute p-3 bg-success text-white rounded shadow" style="left: 240px; top: 120px; width: 160px">Snap to me</div>
</div>`);

export const BLOCKS = B;

export function blockById(id) {
  return BLOCKS.find((b) => b.id === id) || null;
}

/** Root tag of a block's markup (for drop targeting). */
export function rootTag(html) {
  const m = /^\s*(?:<!--[\s\S]*?-->\s*)*<([a-zA-Z][\w-]*)/.exec(String(html));
  return m ? m[1].toLowerCase() : "div";
}

/** Script for the click-to-load video facade (written to js/generated/video.js when used). */
export const VIDEO_JS = `// Generated by Site editor: load a YouTube (youtube-nocookie.com) video only when asked.
(function () {
  document.querySelectorAll("[data-youtube]").forEach(function (box) {
    var button = box.querySelector("[data-video-play]");
    var id = box.getAttribute("data-youtube") || "";
    if (!button) return;
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) { button.disabled = true; return; }
    button.addEventListener("click", function () {
      var frame = document.createElement("iframe");
      frame.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1";
      frame.title = box.getAttribute("data-title") || "Video";
      frame.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture";
      frame.allowFullscreen = true;
      frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      box.replaceChildren(frame);
    });
  });
})();
`;
