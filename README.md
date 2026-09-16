# ProfScore

A Chrome extension that looks up RateMyProfessors ratings from course-registration pages, with a BYU–Idaho-specific integration and configurable university detection. It brings rating information beside instructor names so students can inspect it while comparing sections.

## What is implemented

- Professor-name detection and in-page rating badges, with tooltips and links to RateMyProfessors.
- BYU–I I-Plan integration, including sorting section rows by professor rating.
- A background GraphQL client with local caching, request concurrency limits, timeouts, and retry handling.
- Settings and custom university configurations stored in the browser.

The registry contains **25 university configurations**. That is configuration coverage, not a verified compatibility guarantee. Page layouts, ambiguous names, missing ratings, and changes to the external API can affect results. Check that a result belongs to the intended instructor; ratings alone are not a complete assessment of teaching quality.

## Start with the code

| Area | Entry point |
|---|---|
| Page detection | [Detector](src/content/detector.js) and [university registry](src/config/universities.json) |
| Page integration | [Content script](src/content/content.js) and [BYU–I injector](src/content/injectors/byui-iplan.js) |
| Lookups and caching | [Background service worker](src/background/service-worker.js) |
| User controls | [Popup](src/popup) and [options](src/options) |
| Separate API | [Hono server](server/src/index.ts) and [routes](server/src/routes.ts) |
| Separate scheduler | [Next.js web app](webapp) and [schedule optimizer](webapp/src/lib/optimizer.ts) |

The extension sends lookups directly to RateMyProfessors. The repository also contains a proxy API and a separate scheduler web app; starting the proxy does not automatically route extension traffic through it.

## Try the extension locally

```bash
git clone https://github.com/ethantrent/ProfScore.git
cd ProfScore
```

1. Open `chrome://extensions` in Chrome and enable Developer mode.
2. Choose **Load unpacked** and select this repository's root folder, which contains `manifest.json`.
3. Open a registration page covered by the manifest and university configuration. Inspect detected names and returned ratings before relying on them.
4. After editing extension files, reload the extension and refresh the registration page.

The extension is plain JavaScript and does not need a build step. See [CONTRIBUTING.md](CONTRIBUTING.md) for configuration fields and manual checks. The local HTML fixture is not an end-to-end compatibility test.

## Separate API and scheduler

For the API, use Node 20 or later and run:

```bash
cd server
npm ci
npm run dev
```

The API defaults to `http://localhost:3001`. In another terminal, from the repository root:

```bash
cd webapp
npm ci
npm run dev
```

The scheduler runs at `http://localhost:3000`; its school search currently uses the local API on port 3001. Each package has its own lockfile and scripts. API typechecking is `npm run lint` from `server`; web-app linting is `npm run lint` from `webapp`. No cross-university compatibility or current passing test run is claimed by this documentation update.

## Data handling

Detection and caching run in the browser, but lookups are network requests. Professor/school names and identifiers are sent to RateMyProfessors. The extension modifies registration pages by adding interface elements and, for BYU–I, sorting rows. The optional server has separate request logging. Read the [privacy policy](PRIVACY_POLICY.md) for the scope and details.

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md) for adding a university and reporting a reproducible issue. MIT License; see [LICENSE](LICENSE).
