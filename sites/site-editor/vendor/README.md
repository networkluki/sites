# Vendored files

Third-party files used by the Site editor, copied unmodified from the packages' npm
tarballs. Each tarball was downloaded from registry.npmjs.org and checked against the
registry's `dist.integrity` value (shown below, from `npm view <package>@<version> dist.integrity`).

| Package | Version | Tarball | dist.integrity (SHA-512) | Licence |
|---|---|---|---|---|
| bootstrap | 5.3.9 | https://registry.npmjs.org/bootstrap/-/bootstrap-5.3.9.tgz | `sha512-20cU0rcfw8WdxtVbmfU+xT2EjvVTw9Ror/h1Qvd7DXCujRg8OO9mdBCsmTHdJFf3BuadmBNJtgIuUXsBqSkk/w==` | MIT (`bootstrap/LICENSE`) |
| codemirror | 5.65.21 | https://registry.npmjs.org/codemirror/-/codemirror-5.65.21.tgz | `sha512-6teYk0bA0nR3QP0ihGMoxuKzpl5W80FpnHpBJpgy66NK3cZv5b/d/HY8PnRvfSsCG1MTfr92u2WUl+wT0E40mQ==` | MIT (`codemirror/LICENSE`) |
| js-beautify | 2.0.3 | https://registry.npmjs.org/js-beautify/-/js-beautify-2.0.3.tgz | `sha512-cyFbh3tkPhknnTD/0bLf0T0yy2ZIbqL05mttzbt4y1Zfr7NxqXQZ62dkBLKs3oHH/lpjmDRAnciJiSUyOy8XwQ==` | MIT (`js-beautify/LICENSE`) |
| alpinejs | 3.17.6 | https://registry.npmjs.org/alpinejs/-/alpinejs-3.17.6.tgz | `sha512-cUjW/G/rjIUy9o/XKnwHFOeQ3+k00p4gs+coaKMxA68Zhs3ZNpMsjTANA0ibsY3hP+9ZnvGVumQzsO1SUQeTRA==` | MIT (declared in its package.json; the tarball has no LICENSE file) |
| aos | 2.3.4 | https://registry.npmjs.org/aos/-/aos-2.3.4.tgz | `sha512-zh/ahtR2yME4I51z8IttIt4lC1Nw0ktsFtmeDzID1m9naJnWXhCoARaCgNOGXb5CLy3zm+wqmRAEgMYB5E2HUw==` | MIT (`aos/LICENSE`) |

## How each is used

- **Bootstrap 5.3.9** (`dist/css/bootstrap.min.css`, `dist/js/bootstrap.bundle.min.js`, `LICENSE`):
  loaded by the sandboxed preview (`preview.html`) from this folder, and copied into an
  export when a project bundles Bootstrap instead of using the CDN.
- **CodeMirror 5.65.21**: the code editor. Only `lib/`, the `xml`, `css`, `javascript` and
  `htmlmixed` modes and the hint, closetag, closebrackets, matchbrackets, matchtags/xml-fold and
  searchcursor addons are included. The `dialog`/`search` addons are left out on purpose: they
  build their UI with `style` attributes in HTML strings, which the editor's CSP blocks; the
  editor has its own find bar on top of `searchcursor`. CodeMirror itself only sets styles
  through the CSSOM (`element.style`), which the strict CSP allows.
- **js-beautify 2.0.3** (`js/lib/beautifier.min.js`): the code formatter (HTML, CSS, JS).
- **Alpine.js 3.17.6** (`dist/cdn.min.js`) and **AOS 2.3.4** (`dist/aos.js`, `dist/aos.css`):
  optional libraries in the dependency catalogue that can be bundled into an export. They are
  also the local copies the SRI unit test re-hashes (see `data/sri-sources.json`).

Bootstrap Icons 1.13.2 and Chart.js 4.6.3 are in the catalogue as CDN-only entries; their
SRI hashes were computed from the same kind of tarball and are documented in
`data/sri-sources.json` (tarball URL, tarball integrity, file path, size) instead of keeping
large copies here.

## SHA-256 of every vendored file

| File | Bytes | SHA-256 |
|---|---:|---|
| `alpinejs/cdn.min.js` | 55,969 | `ec12bbfe1107631b4947819a300ba3a10d648ce440902b66e791f97c044c23fe` |
| `aos/LICENSE` | 1,083 | `4d1f9c2c1c7597f1d3bb3c29aaa4e832cfc264737bccac42543486f6d202ea28` |
| `aos/aos.css` | 26,053 | `1aa8845fd06e475aefe733d4e55b36a92fcd487975049c8172341827ac9cc03e` |
| `aos/aos.js` | 14,690 | `a5005b2e414770fd5ccb40bc221a12771966d02b5c1f9c89da48bd8e3811d377` |
| `bootstrap/LICENSE` | 1,093 | `bc0cd18d94c028f1c0b62ec9fdaddcb9921c1e07c29cf52dc7df8cca9daf2488` |
| `bootstrap/bootstrap.bundle.min.js` | 80,669 | `4ad2ad30a7df1fa0a615c4cfeb1aeffbe92019a8dff0262c99464acbd56dca5c` |
| `bootstrap/bootstrap.min.css` | 232,360 | `9caac977a0af0c2229abd397eee3345899c4020da2a1a0b711c1cc543fe3719d` |
| `codemirror/LICENSE` | 1,113 | `168a4becc968f5001e2ee2e0291b6e4daabafc1894a11ade1e11d56e96096e07` |
| `codemirror/addon/edit/closebrackets.js` | 7,123 | `143c3014c29254f3531cc30be6d90205084bcfc36cffa6f9b2a46fd42a40be20` |
| `codemirror/addon/edit/closetag.js` | 8,544 | `6fbe2b93cc1744d9e14ad1d613449f7e16df4c2aa2842f658efc17abf662f850` |
| `codemirror/addon/edit/matchbrackets.js` | 6,815 | `9d23a177f1e4d07e3acc37c210ffbe4c1c2eb4d55bbe54c16d3e7ad3d04d0401` |
| `codemirror/addon/edit/matchtags.js` | 2,358 | `263d752f850b20890f0506fcb277b094b474138692a58b45d7b9bb03e20aa00c` |
| `codemirror/addon/fold/xml-fold.js` | 6,702 | `4ad0fdc2f93882174c9071e9a3c2324d15d4deb0c43fe607f9efe01dda1af9b4` |
| `codemirror/addon/hint/css-hint.js` | 2,580 | `0e22d6efa1ea084e8316ec6d5e4c809534f0e36f363bbc4156609201d95c6601` |
| `codemirror/addon/hint/html-hint.js` | 11,458 | `64d3ef9293ed8917e40ed4e8196da6919379a3b4970c007785c7ed27ab9a0478` |
| `codemirror/addon/hint/javascript-hint.js` | 6,855 | `e4dfa3414b3b9535514737074cec2fb0cbf0bfea7e765307122295c98c5137fb` |
| `codemirror/addon/hint/show-hint.css` | 649 | `9058c1c14fcdae199b490bb6214f36a216b9ce84d7df2084830ebb6a60337651` |
| `codemirror/addon/hint/show-hint.js` | 19,792 | `6d940e45a07c13abd1e872802ba20f91f809d4b583afcd58a8058e25c7f0cfce` |
| `codemirror/addon/hint/xml-hint.js` | 5,705 | `6b78f04d2137358d5a01e9fa2b3a8f069acc70f925cc7efc39448ebe9599a805` |
| `codemirror/addon/search/searchcursor.js` | 12,234 | `2c0b8cd8fe7ca5ca2253f4aacc914b390bff5b3cac3475df66c43a9ea8c8ccbe` |
| `codemirror/lib/codemirror.css` | 8,720 | `eb494ea972d2661ef86f7f6ac656dd6786d721e49c9c1b46e1eb967e4b6f9bf3` |
| `codemirror/lib/codemirror.js` | 402,055 | `e98aac5ffa07bae58acd4ff07c4293059f8921c0ae0eba506929d8c6f41c9288` |
| `codemirror/mode/css/css.js` | 40,492 | `60f0689e5c6af7f36c341e8e1341a4f10b4f0a04cebfb7341bcbedba9b572b32` |
| `codemirror/mode/htmlmixed/htmlmixed.js` | 5,688 | `fe5912e1d10f8fecb98bd31e2f957c0bbc9abf6b505d11b6dbcd27542d0fdcad` |
| `codemirror/mode/javascript/javascript.js` | 38,894 | `1311c73c66308ba6f78512b4c2e770a6900c80c3629683763329668ee6111163` |
| `codemirror/mode/xml/xml.js` | 13,353 | `dc7e44d410399326f802e2924573cbf6f942a79f647fd0b97f0b607973bc9a09` |
| `js-beautify/LICENSE` | 1,119 | `2829716775dfdac45467d7384d8eb1bcaa1ae186994eedca0f513fb09038c134` |
| `js-beautify/beautifier.min.js` | 100,130 | `921fbb92e4042e4cf07985d402c26e1f577c109f9b19ccf7e98005cc3d461212` |
