# Contributing to ProfScore

Thanks for helping ProfScore support more universities! 🎓

## Adding Your University

The easiest way to contribute is to add your university to the config registry. No coding experience needed — just edit a JSON file.

### Step 1: Find the Info You Need

1. **University name on RMP**: Go to [ratemyprofessors.com](https://www.ratemyprofessors.com), search for your school, and note the **exact name** as it appears on RMP.

2. **Registration page domain**: Go to your university's course registration or schedule builder. Note the domain (e.g., `schedule.myuniversity.edu`).

3. **Professor name CSS selector** (optional but helpful):
   - On your registration page, right-click a professor's name → "Inspect"
   - Note the CSS class or element type (e.g., `.instructor-name`, `td.faculty`)
   - If you can't find one, that's OK — the generic detector will try to find names automatically

### Step 2: Edit the Config

Add a new entry to [`src/config/universities.json`](src/config/universities.json):

```json
{
  "id": "your-school-id",
  "name": "Your University Name",
  "rmpSchoolName": "Your University Name (exactly as on RMP)",
  "domains": ["registration.yourschool.edu", "yourschool.edu"],
  "injector": "generic",
  "selectors": {
    "professorName": ".instructor-name",
    "sectionCard": ".section-card, tr",
    "courseTitle": ".course-title"
  },
  "nameFormat": "First Last"
}
```

**Field reference:**

| Field | Description | Required |
|-------|-------------|----------|
| `id` | Short unique identifier (lowercase, dashes) | Yes |
| `name` | Full university name | Yes |
| `rmpSchoolName` | Name exactly as listed on RateMyProfessors | Yes |
| `domains` | Array of domain patterns to match | Yes |
| `injector` | Always `"generic"` unless building a custom injector | Yes |
| `selectors.professorName` | CSS selector for professor name elements | Recommended |
| `selectors.sectionCard` | CSS selector for section/row containers | Optional |
| `selectors.courseTitle` | CSS selector for course title elements | Optional |
| `nameFormat` | `"First Last"` or `"Last, First"` | Yes |

### Step 3: Test It

1. Load the extension in developer mode (`chrome://extensions/` → "Load unpacked")
2. Navigate to your university's registration page
3. Check if badges appear next to professor names
4. Open the console (F12) and look for `[ProfScore]` log messages

### Step 4: Submit

1. Fork this repository
2. Create a branch: `git checkout -b add-university-yourschool`
3. Commit your change: `git commit -m "Add Your University Name"`
4. Push and open a Pull Request

---

## Reporting Issues

If the extension doesn't work correctly on your university's page:

1. Open the browser console (F12 → Console tab)
2. Look for `[ProfScore]` error messages
3. Prepare a screenshot showing where professor names appear; redact student names, IDs, schedules, and other private information before sharing.
4. Open an issue with:
   - Your university name
   - The URL of the registration page
   - Console errors (if any)
   - Screenshot of the page

---

## Development Setup

1. Clone the repo
2. Open `chrome://extensions/` → Enable Developer Mode
3. Click "Load unpacked" → select the project directory
4. Make changes → click the reload icon on the extension card
5. Use a registration page matching the manifest to check actual detection. Record the browser version, page layout, expected instructor match, and observed result.

`test/test-page.html` is a layout fixture. The current manifest does not match `file://` or localhost URLs, so opening that file and clicking Rescan Page does not establish that the extension ran. A configuration entry alone is not a passing compatibility test.

### Project Structure

```
src/
├── background/service-worker.js   # RMP API, caching, message routing
├── config/universities.json       # University registry (edit this!)
├── content/
│   ├── content.js                 # Main entry point
│   ├── detector.js                # Universal name detection
│   ├── ui/badge.js                # Rating badge component
│   ├── ui/tooltip.js              # Hover tooltip component
│   ├── ui/styles.css              # Injected styles
│   └── injectors/byui-iplan.js    # BYU-I specific integration
├── popup/                         # Toolbar popup
└── options/                       # Settings page
```

### Key Principles

- **No build step** — edit, reload, test. Plain vanilla JS.
- **Don't break host pages** — all CSS is scoped with `rmp-ext-` prefix, all JS uses IIFE namespaces.
- **Cache aggressively** — 24-hour TTL on all RMP data. Never hammer the API.
- **Fail gracefully** — if a professor isn't found, show nothing (or a gray "N/A" badge). Never crash the page.

---

## Code of Conduct

Be respectful and constructive. We're all students trying to make registration less painful. 🤝
