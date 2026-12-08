# DevKit — Everyday Developer Utilities

DevKit is a small, dependency-free website for the text and data chores that show up while programming: formatting JSON, encoding Base64, generating IDs, hashing, converting timestamps, URLs, and colors, trying a regular expression, and reading a JWT. Everything runs in the browser. There is no build step, no backend, and no account.

It was built for **MLH Global Hack Week: Open Source Week 2026**, for the **Build a Mini App with Grok Build** challenge, using Grok Build.

## Screenshots

![JSON formatter in the dark theme, with a formatted object in the output pane](docs/screenshots/json-dark.png)

![JWT decoder showing the header, payload, and a warning that the signature was not checked](docs/screenshots/jwt-dark.png)

![Color converter in the light theme, with HEX, RGB, HSL, and a swatch](docs/screenshots/color-light.png)

![The same app on a narrow screen: the tool list stays above the workspace, and theme, privacy, and credits sit below it](docs/screenshots/mobile.png)

## Features

| Tool | What it does |
| --- | --- |
| JSON | Formats, minifies, and validates JSON. Errors include a line and column. Duplicate keys are kept as the later value and called out. Non-finite numbers are rejected. |
| Base64 | Encodes and decodes UTF-8 text, including characters outside ASCII. Decode accepts standard and URL-safe alphabets. Unpaired surrogates and non-UTF-8 bytes are rejected. |
| UUID | Generates version 4 UUIDs with Web Crypto, one at a time or up to 50. |
| Hash | Computes SHA-256 and SHA-512 of the UTF-8 bytes with `crypto.subtle.digest`. |
| Time | Converts Unix seconds or milliseconds to UTC and local time, and ISO 8601 back to Unix time. Sub-millisecond digits and values outside the `Date` range are reported. |
| URL | Percent-encodes and decodes a component or a full URI. Decoding can treat `+` as a space. Malformed `%` sequences are rejected. |
| JWT | Decodes a JSON-object header and payload only. Duplicate keys are rejected as ambiguous. The signature is never checked. |
| Regex | Tests a JavaScript regular expression, lists matches and groups, and stops a pattern that runs too long. |
| Text | Counts Unicode code points, words, lines, and UTF-8 bytes. An unpaired surrogate is reported, and its byte count uses the UTF-8 replacement character. |
| Color | Converts HEX, RGB, and HSL, including optional alpha, and shows a swatch. Named colors are left unchanged. |

Shared controls:

- Dark, light, and system themes. The choice is saved on this device.
- Sample, clear, and copy actions on each tool.
- Validation messages and empty states.
- Keyboard access: keys `1`–`9` and `0` open a tool while you are not typing. Arrow keys move through the tool list, and Enter opens the focused tool. Ctrl+Enter or Cmd+Enter formats JSON, encodes Base64, generates UUIDs, encodes a URL, decodes a JWT, and runs the regex test.

## Architecture

The site is static HTML, CSS, and ES modules.

```
index.html                Shell, theme control, and content security policy
css/styles.css            Theme tokens and layout
js/theme-init.js          Applies the saved theme before first paint
js/theme.js               Reads and stores the theme
js/app.js                 Hash routing, theme switching, keyboard shortcuts
js/ui.js                  DOM helpers that set text with textContent
js/limits.js              Shared input size limit (500,000 characters)
js/unicode.js             Detects unpaired UTF-16 surrogates before encoding
js/tools/*.js             One module per tool: pure functions plus a mount() view
js/tools/regex-worker.js  Runs regular expressions off the main thread
tests/*.test.js           node:test coverage of the pure functions and the page contract
```

Tool logic does not touch the DOM. `mount()` builds the view and calls those functions. Views never assign `innerHTML`, never call `eval`, and never send the text you paste anywhere.

Routes are hashes (`#json`, `#jwt`, …), and asset URLs are relative, so the same files work at the root of a domain or in a GitHub Pages project folder. `.nojekyll` keeps GitHub Pages from rewriting the site.

Hashing uses `crypto.subtle.digest`. UUID generation uses `crypto.randomUUID`, and falls back to `crypto.getRandomValues` if that method is missing. Both require a secure context: `https://` or `http://localhost` / `http://127.0.0.1`.

## Usage

From this directory, start any static file server and open the printed address. Python is enough:

```bash
python3 -m http.server 4173
```

Then open `http://127.0.0.1:4173/`.

Opening `index.html` as a `file://` URL is a poor fit. Web Crypto digests are not available in an insecure context, and module scripts may be blocked.

## Tests

No packages are installed. Node.js 20 or newer is enough:

```bash
node --test tests/*.test.js
```

`npm test` runs the same command. The suite checks published hash vectors, JWT decoding without verification, Unicode Base64, malformed input, and that the page does not call `eval`, inject HTML, or store anything except the theme.

GitHub Actions runs `npm test` on Node.js 20 and 22 for every push to `main` and every pull request (`.github/workflows/test.yml`). There is no install step: the project has no dependencies.

## Deploy

**GitHub Pages.** Push the repository, then in Settings → Pages choose “Deploy from a branch” and the root of `main`. No build command. The `.nojekyll` file is already included.

**Vercel.** Import the repository, leave the framework as Other, and leave the build command empty. The output is the repository root. `vercel.json` adds a content security policy, `nosniff`, and a referrer policy. The same policy is also in `index.html`, so GitHub Pages gets it too.

## Limitations

- JWT output is a decode. The signature is never checked, including when the header says `alg` is `none`. Treat every decoded token as untrusted.
- JSON with duplicate keys stays valid: formatting keeps the later value and the status says the document is ambiguous. A JWT with a repeated key in the header or payload is rejected, because the algorithm would be ambiguous.
- A JSON text may contain an unpaired surrogate escape such as `\uD800`. That is valid JSON. The same text is rejected by Base64 encode, hashing, and URL encode.
- Regular expressions run in a worker, stop after 800 milliseconds, and keep at most 500 matches. A pattern can still use a CPU core until that stop.
- Unix timestamps use JavaScript `Date`. Values outside about ±8.64×10¹⁵ milliseconds are rejected. Digits after the millisecond, and fractional seconds that do not survive conversion to milliseconds, are reported as dropped. `24:00:00` becomes the next midnight, and the result says so.
- Full-URI decoding leaves reserved encodings such as `%3A` in place. Component decoding turns them into characters. `%00` decodes to a null character in the output string and is not executed.
- The JSON error locator and the duplicate-key scan stop after 1,000 nested levels. Deeper documents can still format when `JSON.stringify` succeeds.
- Hashing and UUID generation need Web Crypto, so open the site over `https://` or from `localhost` / `127.0.0.1`.
- Copy uses the clipboard API when the browser allows it. When it does not, the status says to select the output and copy it manually.

## Privacy

- Inputs are processed only in the tab that has the page open.
- Tool inputs, outputs, tokens, and pasted text are not written to `localStorage`, cookies, or a server.
- The only saved preference is the theme, under the key `devkit.theme`.
- The page does not load analytics, fonts, or other third-party resources.
- Decoding a JWT does not verify its signature. A decoded header or payload is not evidence that the token is authentic.

## Acknowledgements

DevKit was created with **Grok Build** for **MLH Global Hack Week: Open Source Week 2026**, as an entry in the **Build a Mini App with Grok Build** challenge.

## License

[MIT](LICENSE) © 2026 bluebrabbit
