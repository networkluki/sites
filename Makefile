# Shortcuts for scripts/sites.py and the test suites. Run `make help`.

PYTHON ?= python3
NODE   ?= node
HOST   ?= 127.0.0.1
PORT   ?= 8000

SITES := $(PYTHON) scripts/sites.py

.DEFAULT_GOAL := help
.PHONY: help new list build check serve unit smoke e2e test

help: ## Show this help
	@awk 'BEGIN {FS = ":.*## "} /^[a-z0-9-]+:.*## / {printf "  %-8s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

new: ## Create a site: make new SLUG=my-site [TITLE="My site"] [TAGS=css,grid]
	@test -n "$(SLUG)" || { echo "usage: make new SLUG=my-site [TITLE=\"My site\"] [TAGS=css,grid]" >&2; exit 2; }
	$(SITES) new '$(SLUG)' $(if $(TITLE),--title '$(TITLE)') $(if $(TAGS),--tags '$(TAGS)')

list: ## List all sites
	$(SITES) list

build: ## Regenerate sites/manifest.json
	$(SITES) build

check: ## Static checks: all sites, or one with SLUG=my-site
	$(SITES) check $(SLUG)

serve: ## Dev server, default http://127.0.0.1:8000/ (HOST=, PORT= to change)
	$(SITES) serve --host '$(HOST)' --port '$(PORT)'

unit: ## Unit tests for scripts/sites.py
	$(PYTHON) -m unittest discover -s tests

smoke: ## Browser smoke test: all pages, or one with SLUG=my-site (needs npm ci)
	$(NODE) tests/smoke.mjs $(SLUG)

e2e: ## Per-site end-to-end tests (sites/*/tests/*.spec.mjs), or one with SLUG=my-site
	npx playwright test $(if $(SLUG),sites/$(SLUG)/)

test: unit check smoke e2e ## Run everything
