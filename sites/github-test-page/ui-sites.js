// The live site list: loads the manifest, shows counts, search and filters.

import { h } from "./dom.js";
import { STATUSES, STATUS_LABELS, countBy, filterSites, siteUrl } from "./manifest.js";

const TAG_CLOUD_SIZE = 12;
const SELF = "github-test-page";

export function initSites({ load, rootUrl, onLoaded }) {
  const els = {
    error: document.getElementById("sites-error"),
    errorText: document.getElementById("sites-error-text"),
    retry: document.getElementById("sites-retry"),
    loading: document.getElementById("sites-loading"),
    body: document.getElementById("sites-body"),
    statusCounts: document.getElementById("status-counts"),
    tagCloud: document.getElementById("tag-cloud"),
    tagTotal: document.getElementById("tag-total"),
    form: document.getElementById("site-filter"),
    search: document.getElementById("site-search"),
    status: document.getElementById("site-status"),
    tag: document.getElementById("site-tag"),
    clear: document.getElementById("site-clear"),
    count: document.getElementById("site-count"),
    invalid: document.getElementById("sites-invalid"),
    list: document.getElementById("site-list"),
  };
  const state = { sites: [], query: "", status: "all", tag: "" };

  function buildCard(site) {
    const url = siteUrl(site, rootUrl);
    const self = site.slug === SELF;
    return h("li", { className: "site-card", dataset: { slug: site.slug, status: site.status } }, [
      h("div", { className: "site-head" }, [
        h("h3", { className: "site-title" }, [h("a", { href: url, text: site.title })]),
        h("span", { className: `badge badge-${site.status}`, text: STATUS_LABELS[site.status] }),
      ]),
      h("p", { className: "site-meta" }, [
        h("code", { text: site.path }),
        " · ",
        h("time", { datetime: site.created, text: site.created }),
        self ? h("span", { className: "self", text: " · this page" }) : null,
      ]),
      site.description ? h("p", { className: "site-desc", text: site.description }) : h("p", { className: "site-desc muted", text: "No description." }),
      site.tags.length
        ? h("ul", { className: "tags", "aria-label": `Tags of ${site.title}` }, site.tags.map((tag) =>
          h("li", {}, [h("button", { type: "button", className: "tag", dataset: { tag }, "aria-label": `Filter by tag ${tag}`, text: `#${tag}` })])))
        : null,
    ]);
  }

  function renderCounts() {
    const counts = countBy(state.sites);
    els.statusCounts.replaceChildren(
      h("div", { className: "count count-total" }, [h("dt", { text: "Total" }), h("dd", { text: String(counts.total) })]),
      ...STATUSES.map((status) => h("div", { className: `count count-${status}` }, [h("dt", { text: STATUS_LABELS[status] }), h("dd", { text: String(counts.status[status]) })])),
    );
    els.tagTotal.textContent = `(${counts.tags.length} different)`;
    els.tagCloud.replaceChildren(...counts.tags.slice(0, TAG_CLOUD_SIZE).map(([tag, n]) =>
      h("li", {}, [h("button", { type: "button", className: "tag", dataset: { tag }, "aria-label": `Filter by tag ${tag}, ${n} site${n === 1 ? "" : "s"}` }, [
        `#${tag} `, h("span", { className: "tag-count", text: String(n) }),
      ])])));

    els.status.replaceChildren(
      h("option", { value: "all", text: `All (${counts.total})` }),
      ...STATUSES.map((status) => h("option", { value: status, text: `${STATUS_LABELS[status]} (${counts.status[status]})` })),
    );
    els.tag.replaceChildren(
      h("option", { value: "", text: "Any tag" }),
      ...[...counts.tags].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([tag, n]) => h("option", { value: tag, text: `${tag} (${n})` })),
    );
    els.status.value = state.status;
    els.tag.value = state.tag;
  }

  function applyFilter() {
    const shown = new Set(filterSites(state.sites, state).map((site) => site.slug));
    for (const card of els.list.children) card.hidden = !shown.has(card.dataset.slug);
    const total = state.sites.length;
    if (total === 0) els.count.textContent = "The manifest lists no sites.";
    else if (shown.size === total) els.count.textContent = `${total} site${total === 1 ? "" : "s"}`;
    else if (shown.size === 0) els.count.textContent = `No sites match the filters (of ${total}).`;
    else els.count.textContent = `Showing ${shown.size} of ${total} sites`;
    els.clear.disabled = !state.query && state.status === "all" && !state.tag;
  }

  function setTag(tag) {
    state.tag = state.sites.some((site) => site.tags.includes(tag)) ? tag : "";
    els.tag.value = state.tag;
    applyFilter();
  }

  function showError(message) {
    els.loading.hidden = true;
    els.body.hidden = true;
    els.errorText.textContent = message;
    els.error.hidden = false;
  }

  async function refresh() {
    els.error.hidden = true;
    els.loading.hidden = false;
    els.retry.disabled = true;
    const result = await load();
    els.retry.disabled = false;
    onLoaded?.(result);
    if (!result.ok) {
      showError(result.error);
      return;
    }
    state.sites = result.sites;
    els.loading.hidden = true;
    els.body.hidden = false;
    if (result.invalid.length) {
      const names = result.invalid.map((item) => item.slug ?? `entry ${item.index + 1}`).join(", ");
      els.invalid.textContent = `${result.invalid.length} manifest entr${result.invalid.length === 1 ? "y was" : "ies were"} skipped as invalid: ${names}. The checks below list the reasons.`;
      els.invalid.hidden = false;
    } else {
      els.invalid.hidden = true;
    }
    if (state.tag && !state.sites.some((site) => site.tags.includes(state.tag))) state.tag = "";
    renderCounts();
    els.list.replaceChildren(...state.sites.map(buildCard));
    applyFilter();
  }

  els.form.addEventListener("submit", (event) => event.preventDefault());
  els.search.addEventListener("input", () => {
    state.query = els.search.value.slice(0, 200);
    applyFilter();
  });
  els.search.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && els.search.value) {
      els.search.value = "";
      state.query = "";
      applyFilter();
    }
  });
  els.status.addEventListener("change", () => {
    state.status = STATUSES.includes(els.status.value) ? els.status.value : "all";
    applyFilter();
  });
  els.tag.addEventListener("change", () => setTag(els.tag.value));
  els.clear.addEventListener("click", () => {
    state.query = "";
    state.status = "all";
    state.tag = "";
    els.search.value = "";
    els.status.value = "all";
    els.tag.value = "";
    applyFilter();
    els.search.focus();
  });
  const onTagClick = (event) => {
    const button = event.target.closest("button[data-tag]");
    if (!button) return;
    setTag(button.dataset.tag);
    els.tag.focus();
  };
  els.list.addEventListener("click", onTagClick);
  els.tagCloud.addEventListener("click", onTagClick);
  els.retry.addEventListener("click", refresh);

  return { refresh };
}
