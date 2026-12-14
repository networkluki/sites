// Template catalogue: 14 complete multi-page Bootstrap sites (one single-page teaser).

import { saas, agency, app, comingSoon, nonprofit } from "./marketing.js";
import { portfolio, blog, resume, docs, photography } from "./content.js";
import { restaurant, shop, event, realestate } from "./commerce.js";

export const TEMPLATES = [saas, portfolio, blog, restaurant, agency, resume, event, shop, docs, comingSoon, photography, nonprofit, realestate, app];

export function templateById(id) {
  return TEMPLATES.find((t) => t.id === id) || null;
}
