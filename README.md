# ProfScore

ProfScore is a Chrome extension for students comparing course sections. It looks up instructors on RateMyProfessors and puts a rating badge beside each matched name on the registration page. Hover over a badge to see the matched instructor, department, rating count, and difficulty before opening the full profile.

## How a registration-page lookup works

1. The content script identifies the school and finds instructor names on the page. The [BYU–Idaho I-Plan adapter](src/content/injectors/byui-iplan.js) also lets a student sort section rows by rating.
2. The [background service worker](src/background/service-worker.js) checks a local cache. On a cache miss it queries RateMyProfessors directly. It limits concurrent requests to three and normally reuses a successful result for 24 hours.
3. A [tooltip](src/content/ui/tooltip.js) shows whose ratings were returned. The matcher can fall back to the first search result when names are ambiguous. Check the instructor and department before using the rating to compare sections. The score reflects the students who chose to submit a review.

The [university registry](src/config/universities.json) has **25 configurations**. One uses the I-Plan adapter and the other 24 share the generic detector. Compatibility depends on each portal's current layout and the external ratings service. The repository does not include live validation for all 25 schools or a measured instructor-match accuracy rate.

## Start with the code

| Area | Entry point |
|---|---|
| Page detection | [Detector](src/content/detector.js) and [university registry](src/config/universities.json) |
| Page integration | [Content script](src/content/content.js) and [BYU–I injector](src/content/injectors/byui-iplan.js) |
| Lookups and caching | [Background service worker](src/background/service-worker.js) |
| User controls | [Popup](src/popup) and [options](src/options) |
| Separate API | [Hono server](server/src/index.ts) and [routes](server/src/routes.ts) |
| Separate scheduler | [Next.js web app](webapp) and [schedule optimizer](webapp/src/lib/optimizer.ts) |

The proxy API and the scheduler are separate applications. The extension runs on its own.

## Try the extension locally

```bash
git clone https://github.com/ethantrent/ProfScore.git
cd ProfScore
```

1. Open `chrome://extensions` in Chrome and enable Developer mode.
2. Choose **Load unpacked** and select this repository's root folder, which contains `manifest.json`.
3. Open a registration page covered by the manifest and university configuration. Inspect detected names and returned ratings before relying on them.
4. After editing extension files, reload the extension and refresh the registration page.

You can change the badge position in the extension's **Settings**. This screenshot shows the Display controls in a fresh local installation of version 1.0.0.

![ProfScore Display settings with badge position set to After professor name, minimum rating set to show all, and tooltip delay set to 200 milliseconds](docs/display-settings.png)

The extension loads directly from its JavaScript source. See [CONTRIBUTING.md](CONTRIBUTING.md) for configuration fields and manual checks. The [local HTML fixture](test/test-page.html) illustrates sample registration layouts. Live portal compatibility requires checking an actual registration page.

## Separate API and scheduler

For the API, use Node 20 or later and run the following commands.

```bash
cd server
npm ci
npm run dev
```

The API defaults to `http://localhost:3001`. Start the scheduler in a second terminal from the repository root.

```bash
cd webapp
npm ci
npm run dev
```

The scheduler runs at `http://localhost:3000` and uses the local API on port 3001 for school search. Each package has its own lockfile and scripts. Run `npm run lint` from `server` to type-check the API or from `webapp` to lint the scheduler.

## Data handling

Page detection and caching run in the browser. A network lookup sends professor or school names and identifiers to RateMyProfessors. The extension modifies registration pages by adding interface elements and, for BYU–I, sorting rows. The optional server has separate request logging. Read the [privacy policy](PRIVACY_POLICY.md) for the scope and details.

## Contributing and license

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to add a university or report a reproducible issue. The project uses the [MIT License](LICENSE).
