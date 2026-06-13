# ⭐ ProfScore

**The ultimate, universal RateMyProfessors integration for college registration portals.**

ProfScore is a Manifest V3 Chrome Extension that automatically finds professor names on your university's course registration page and instantly injects their RateMyProfessors rating, difficulty score, and "Would Take Again" percentage.

No more copying and pasting names into new tabs!

---

## 🚀 Features

- **Universal Detection Engine:** Works on over 70+ university portals natively using a combination of CSS selectors and contextual text analysis.
- **BYU-Idaho Deep Integration:** Includes native DOM sorting for BYU-I I-Plan. Easily sort section rows by the highest professor rating with one click.
- **In-Page Tooltips:** Hover over any injected rating badge to see detailed metrics and click straight through to the professor's RMP page.
- **Zero-Friction Privacy:** Runs entirely locally on your machine. Does not require an account.

## 🛠 Project Structure

This repository is a full-stack monorepo built in stages:

1. **`src/`, `popup/`, `icons/`**: The core Chrome Extension (Vanilla JS, no build step required).
2. **`server/`**: The High-Performance Backend API (Node.js, Hono, TypeScript). Acts as a proxy to the RateMyProfessors GraphQL API, implementing an LRU cache and rate-limiting to prevent server abuse.
3. **`webapp/`**: The Standalone Scheduler App (Next.js, CSS Modules). A premium glassmorphic web app that automatically generates optimal, conflict-free schedules maximizing average professor ratings.

---

## 💻 Installation

### 1. Chrome Extension (Developer Mode)
1. Download or clone this repository.
2. Open Google Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** in the top right corner.
4. Click **Load unpacked** and select the root folder of this repository (the folder containing `manifest.json`).
5. Open your university registration portal and watch the ratings appear!

### 2. Backend API
The extension by default points to the RateMyProfessors API. If you want to run the proxy server locally:
```bash
cd server
npm install
npm run dev
```
*(Runs on http://localhost:3001)*

### 3. Next.js Scheduler Web App
To use the standalone multi-schedule optimizer:
```bash
cd webapp
npm install
npm run dev
```
*(Runs on http://localhost:3000)*

---

## 🤝 Contributing

We rely on the community to expand support to more universities! 

If the extension isn't perfectly parsing your school's registration page, you can easily add support.
1. Open `src/config/universities.json`.
2. Add a new JSON block with your university's `domains` and `selectors`.
3. Submit a Pull Request!

```json
{
  "id": "yourschool",
  "name": "Your University Name",
  "domains": ["registration.yourschool.edu"],
  "injector": "generic",
  "selectors": {
    "professorName": ".instructor-column",
    "sectionCard": "tr.course-row"
  },
  "nameFormat": "Last, First"
}
```

## 📄 License
MIT License. See [LICENSE](LICENSE) for details.
