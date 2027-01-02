# Security Policy — GeoLeaf

## Supported Versions

Versioning is **independent per package**; the supported line is each package's current major.
Published versions are printed by `npm run versions:check` — they are deliberately not copied
here, this table having already sat a whole major behind (it read `2.x` while the core shipped
`3.0.0`).

| Version                       | Supported          |
| ----------------------------- | ------------------ |
| Current major of each package | :white_check_mark: |
| Any earlier major             | :x:                |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

### Contact

Preferred channel: **GitHub private vulnerability reporting** — the "Report a vulnerability"
button of the repository's
[Security tab](https://github.com/geoleaf/geoleaf-js/security/advisories/new). The report stays
private between you and the maintainers until a fix is published.

Alternatively, send your report to: **contact@geoleaf.dev**

Include in your report:

- A description of the vulnerability and its potential impact
- Steps to reproduce the issue
- Affected version(s)
- Any suggested mitigation or fix (optional)

### Response Timeline

| Step                          | Timeframe        |
| ----------------------------- | ---------------- |
| Acknowledgement of receipt    | Within 48 hours  |
| Initial triage and assessment | Within 5 days    |
| Status update                 | Every 7 days     |
| Fix or workaround             | Within 30 days   |
| Public disclosure             | After fix is out |

We follow a **coordinated disclosure** model. We ask that you give us reasonable time to address the vulnerability before any public disclosure.

### Third-Party Components

A dependency with a published vulnerability is updated, replaced or worked around within these times, counted from the
day the advisory is public. They apply to what ships in a package and to what builds it.

| Severity of the advisory          | Timeframe                 |
| --------------------------------- | ------------------------- |
| Critical, or exploited in attacks | Within 7 days             |
| High                              | Within 30 days            |
| Medium and low                    | Within 90 days            |
| No known vulnerability            | Reviewed at least monthly |

An advisory that does not apply — the vulnerable code is never reached — is recorded with its reason instead. A new
version waits seven days before it is installed (`min-release-age` in `.npmrc`), except when it fixes one of the above.

## Scope

This policy covers the whole `GeoLeaf-Js` monorepo — every package it publishes to npmjs:

| Package                   | Scope                                                                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@geoleaf/core`           | The engine — `packages/core/src/`                                                                                                                                                  |
| `@geoleaf-plugins/*`      | All published plugins                                                                                                                                                              |
| `@geoleaf/field-renderer` | The published shared library. The other libraries of `packages/libs/` are private and ship **inside** the packages that use them: report against the package that carries the flaw |
| `@geoleaf/mcp`            | The MCP server — `packages/mcp/`. A Node program that runs on the user's machine, reads and writes one folder, calls the network and serves a local preview                        |
| Claude plugin             | `integrations/claude-plugin/` and the marketplace manifest that serves it                                                                                                          |
| Build pipeline            | `scripts/`, `.github/workflows/`, deployment build chain                                                                                                                           |

### In scope

- Cross-Site Scripting (XSS) vulnerabilities in the security module
- Prototype pollution
- Unsafe HTML injection via the DOM
- URL validation bypass allowing dangerous protocol execution
- Dependency vulnerabilities with direct exploit paths

For the MCP server and the Claude plugin, which run in Node on the user's machine:

- Reading or writing outside the folder the server was started on
- Making the server, or the preview page it serves, reach a private or local network address
- Command or code execution through a tool argument, a profile file or a data file
- Disclosure of the HTTP token, of a key carried by an address, or of a file's content
- Third-party text (data values, file names, profile content) returned to the model without
  being cleaned and quoted, so that it can pass for an instruction
- Bypass of the local HTTP transport or of the preview server (token, `Origin`, `Host`)
- A file that hangs the server or exhausts its memory when it is inspected or prepared

### Out of scope

- Vulnerabilities in MapLibre GL or other peer dependencies (please report to those projects directly)
- Issues that require physical access to the user's device
- Social engineering attacks
- Issues in outdated, unsupported versions (any major below the current one)
- Denial of service attacks against a deployed instance (a file that hangs the MCP server is in scope, see above)
- A language model that follows an instruction its own user typed: the server enforces its limits whatever the model asks, and that enforcement is what is in scope

## Security Architecture

GeoLeaf implements multiple layers of protection:

All paths below are relative to `packages/core/src/` and were re-verified against the code on
31/07/2026. They previously all named a `modules/` root **since dissolved** — six dead paths
in the policy GitHub renders in its own Security tab, invisible to every gate because this file
sat outside their perimeter until that date.

- **XSS protection**: `kernel/security/escaping.ts` — `escapeHtml()`, `escapeAttribute()` ·
  `kernel/security/sanitizers.ts` — `sanitizeHTML()`, `sanitizeSvgContent()`
- **DOM security**: `kernel/security/dom-security.ts` and `kernel/security/trusted-parse.ts` — the
  functions markup enters the DOM through; no shipped source assigns a string to `innerHTML`,
  and a new site is refused at lint (`no-unsanitized`)
- **Input validation**: `kernel/security/validators.ts` — URL whitelist and the exact `data:`
  MIME allow-list. `https:`, `http:` and image `data:` URLs pass by default; `validateUrl()`
  takes an `httpsOnly` option that rejects `http:`, but see Known Limitations — one call site
  of the library passes it, and no setting does
- **Fetch security**: `utils/general/fetch-helper.ts` — URL validation + rate limiting
  (`maxPerDomain: 50` / `windowMs: 10000`, i.e. 50 req/10 s/domain)
- **Error sanitization**: `utils/errors/errors.ts` — `sanitizeErrorMessage()` escapes HTML in error messages

## Deployment Security Recommendations

See [`packages/core/docs/SECURITY.md`](../packages/core/docs/SECURITY.md) and [`packages/core/docs/security/`](../packages/core/docs/security/) for recommended HTTP headers, CSP configuration, and security architecture guidance.

## Known Limitations

- `data:` URLs for images are permitted by design, restricted to an **exact** MIME whitelist —
  not a `startsWith("image/")` prefix test. The canonical source is `ALLOWED_DATA_URL_TYPES` in
  `kernel/security/validators.ts`; as of 31/07/2026 it holds six entries (`image/png`,
  `image/jpeg`, `image/jpg`, `image/gif`, `image/svg+xml`, `image/webp`). ⚠️ This line listed
  **five** and omitted `image/jpg` — read the constant rather than this copy.
- The library accepts both `http:` and `https:` protocols, and **there is no configuration
  setting to change that — by decision, not by omission**. ⚠️ This line promised a
  `security.httpsOnly` configuration option until 31/07/2026; measured, it never was one: the
  key was **removed from every JSON schema** on 26/06/2026 as a 0-consumer key, and its
  TypeScript type followed on 04/10/2026. `httpsOnly` is a **call-site option** of
  `validateUrl()` (`kernel/security/validators.ts`): it hardens the call that passes it, and
  **one call site of the library does** — the reader of a joined table, for an address that
  names its scheme (`capabilities/join/table-fetch.ts`). Every other address goes without it:
  an integrator cannot turn it on, and it will not be wired to a setting. ⚠️ Until 24/12/2026
  this line said no call site passed it. ⚠️ Until 04/10/2026 this line and the one above named the function
  `isValidUrl()`, which does not exist. Enforce HTTPS at the deployment layer (CSP
  `upgrade-insecure-requests`, HSTS); see
  [`packages/core/docs/SECURITY.md`](../packages/core/docs/SECURITY.md).
- The Service Worker does not implement authentication checks — it handles only static/cacheable resources.

## Bug Bounty

There is currently **no formal bug bounty program**. Responsible disclosure is always appreciated and credited in the changelog (with your permission).
