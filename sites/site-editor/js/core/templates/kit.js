// Helpers for building template sites: page shell (lang, title, description, skip link,
// landmarks), navbars, a global footer component, and the template record.

import { escapeHTML } from "../html.js";
import { normalizeVars } from "../css-gen.js";

export const esc = escapeHTML;

export function navbar({ brand, logo = "assets/logo.svg", items, active, cta = null, dark = false, expand = "lg", id = "nav" }) {
  const links = items.map(([label, href]) => {
    const current = href === active;
    return `          <li class="nav-item"><a class="nav-link${current ? " active" : ""}"${current ? ' aria-current="page"' : ""} href="${href}">${esc(label)}</a></li>`;
  }).join("\n");
  return `  <header>
    <nav class="navbar navbar-expand-${expand} ${dark ? "navbar-dark bg-dark" : "bg-body"} border-bottom" aria-label="Main">
      <div class="container">
        <a class="navbar-brand d-flex align-items-center gap-2 fw-bold" href="index.html"><img src="${logo}" alt="" width="32" height="32">${esc(brand)}</a>
        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#${id}-links" aria-controls="${id}-links" aria-expanded="false" aria-label="Toggle navigation">
          <span class="navbar-toggler-icon"></span>
        </button>
        <div class="collapse navbar-collapse" id="${id}-links">
          <ul class="navbar-nav ms-auto mb-2 mb-${expand}-0">
${links}
          </ul>${cta ? `\n          <a class="btn btn-primary ms-${expand}-3" href="${cta[1]}">${esc(cta[0])}</a>` : ""}
        </div>
      </div>
    </nav>
  </header>`;
}

export function footer({ gid, brand, text, links = [], dark = false }) {
  const items = links.map(([label, href]) => `          <li><a class="${dark ? "link-light" : "link-body-emphasis"}" href="${href}">${esc(label)}</a></li>`).join("\n");
  return `<footer class="py-4 mt-auto ${dark ? "bg-dark text-white" : "bg-body-tertiary border-top"}" data-se-global="${gid}">
    <div class="container d-flex flex-wrap justify-content-between align-items-center gap-3">
      <p class="mb-0">© 2026 ${esc(brand)}. ${esc(text)}</p>
      <nav aria-label="Footer">
        <ul class="list-inline mb-0 d-flex flex-wrap gap-3">
${items}
        </ul>
      </nav>
    </div>
  </footer>`;
}

export function pageHTML({ lang = "en", title, description, header, main, footerHTML, scripts = [], bodyClass = "d-flex flex-column min-vh-100" }) {
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="stylesheet" href="css/style.css">
</head>
<body class="${bodyClass}">
  <a class="visually-hidden-focusable position-absolute top-0 start-0 m-2 p-2 bg-body border rounded" href="#main">Skip to content</a>
${header}
  <main id="main">
${main}
  </main>
  ${footerHTML}
${scripts.map((s) => `  <script src="${s}"></script>`).join("\n")}
</body>
</html>
`;
}

/**
 * Build a template record. def: { id, name, description, category, vars, brand, nav, cta, dark,
 * footer: { text, links }, pages: [{ path, title, description, main, scripts }], css, js, assets }
 */
export function makeTemplate(def) {
  const gid = `g-${def.id.replace(/[^a-z0-9]/g, "")}foot`;
  const footerHTML = footer({ gid, brand: def.brand, text: def.footer.text, links: def.footer.links, dark: def.footer.dark });
  const files = {};
  for (const p of def.pages) {
    const header = p.header ?? (def.nav ? navbar({ brand: def.brand, items: def.nav, active: p.path, cta: def.cta, dark: def.darkNav }) : "");
    files[p.path] = pageHTML({
      title: p.title,
      description: p.description,
      header,
      main: p.main,
      footerHTML,
      scripts: p.scripts || (def.js ? ["js/main.js"] : []),
    });
  }
  files["css/style.css"] = `/* Images keep their proportions when the width and height attributes are set. */\nimg { max-width: 100%; height: auto; }\n\n${def.css.trim()}\n`;
  if (def.js) files["js/main.js"] = def.js.trim() + "\n";
  for (const [path, svg] of Object.entries(def.assets || {})) files[path] = svg;
  return {
    id: def.id,
    name: def.name,
    description: def.description,
    category: def.category,
    pages: def.pages.map((p) => p.path),
    files,
    settings: {
      vars: normalizeVars(def.vars),
      globals: { [gid]: { name: "Footer", html: footerHTML } },
      defaults: { lang: "en", author: def.brand, themeColor: def.vars?.colors?.primary || "", favicon: "", robots: "index, follow", twitterCard: "summary_large_image", ogImage: "" },
    },
  };
}

/** Common palette shape for the art helpers. */
export function palette(a, b, c, bg, extra = {}) {
  return { a, b, c, bg, card: "#ffffff", ink: "#1f2430", sun: "#ffd166", ...extra };
}
