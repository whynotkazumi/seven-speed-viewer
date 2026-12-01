# Security model and deployment requirements

## Protections implemented in this static viewer

- The camera stream and MediaPipe hand landmarks are processed in the visitor's browser. No camera frames are posted to an application server.
- Theme, language, camera placement/size, performance and accessibility options are stored locally. Theme, language and accessibility preferences are shared across pages and synchronized between tabs. Values are read through allow-lists; arbitrary objects from browser storage are never merged into application state.
- The only user-adjustable controls are enumerated `<select>` values and boolean accessibility/consent switches. Every persisted value is validated against an explicit schema before it is applied.
- Cookie-consent flags are encrypted with AES-256-GCM through Web Crypto where a secure context and IndexedDB are available. The generated key is non-extractable and held by the browser's IndexedDB implementation. A non-sensitive fallback is used only when that API is unavailable.
- DOM updates for status messages use `textContent`; there are no HTML injection points or free-text input fields.
- The development server and the Vercel/Netlify deployment examples set a Content Security Policy, anti-framing, MIME-sniffing, referrer, permissions, and opener-policy headers. `style-src-elem` permits only same-origin stylesheets. `style-src-attr` is not relaxed; the public HTML pages contain no inline style blocks or style attributes. Runtime rendering changes use CSSOM properties and are covered by static checks and HTTP smoke tests; a full browser automation run remains part of the release checklist. HSTS is configured for HTTPS hosting.
- The camera permission is restricted to the same origin by `Permissions-Policy`.

## Limits of a static front-end

This project has no application API, login, database, checkout, contact form, server-issued session, or SQL query. Consequently:

- **Parameterized queries:** there are no database queries to parameterize. If a database/API is added, use prepared statements or parameter binding for every query; never concatenate values into SQL.
- **Mass assignment:** settings are applied from an explicit field allow-list, not by spreading an arbitrary request body into an application object. Any future API must repeat this rule on the server and map accepted fields individually.
- **Input validation:** current controls are validated against fixed enumerations/booleans. Server-side schema validation is required if user-submitted data or endpoints are introduced.
- **Bot protection:** a static page cannot securely identify or rate-limit bots on its own. Enable Cloudflare Bot Fight Mode / managed WAF rules at the host. Add per-route rate limits and Turnstile or an equivalent challenge only to future public forms/API endpoints. Do not rely on a client-side challenge as the security boundary.
- **Cookies:** this version does not create authentication or tracking cookies. Consent choices are stored locally, not in a browser cookie. If server sessions are introduced, issue cookies server-side with `Secure; HttpOnly; SameSite=Lax` (or `Strict` where compatible), `Path=/`, short lifetimes, and preferably the `__Host-` prefix. JavaScript must never set session cookies.
- **Encryption:** AES-GCM in this project protects the local consent record against casual inspection of localStorage; it does not protect against malicious same-origin JavaScript, browser extensions, or a compromised device. No personal or confidential business data is stored. Production APIs must use HTTPS/TLS in transit and authenticated encryption such as AES-256-GCM at rest for any sensitive server-side data, with keys managed outside the application repository.

## Hosting checklist

1. Deploy only over HTTPS. Vercel and Netlify provide managed TLS; preserve the security headers in `vercel.json` or `_headers` / `netlify.toml`.
2. At Cloudflare or another edge provider, enable managed WAF and bot controls. Use managed challenges and rate limits for any future API/form routes. The current project has no such routes.
3. Keep the CSP allow-list narrow. The current page loads Three.js and MediaPipe from `cdn.jsdelivr.net`; pin versions and update the CSP if the dependency host changes.
4. Do not add analytics or advertising tags until the relevant consent category is granted. The present analytics and marketing checkboxes only record a preference; no such vendor is active.
5. Reassess the CSP, cookie attributes, data retention, logging, encryption, and bot controls whenever a backend or form is introduced.

## Cookie consent storage note

The consent manager always treats essential storage as enabled. Analytics and marketing default to false. The user can grant or reject each category and reopen the panel from Configurações → Privacidade using the gear menu. The panel is not rendered in the footer. No non-essential tag is loaded by this version, even when a category is granted; an actual vendor integration must check the saved category before initializing.
