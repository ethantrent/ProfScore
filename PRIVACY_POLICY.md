# ProfScore Privacy Policy

**Last updated:** June 2026

## Overview

ProfScore ("the Extension") is a browser extension that displays RateMyProfessors ratings on university registration pages. This privacy policy explains what data the Extension accesses and how it is handled.

## Data Collection

**ProfScore does NOT collect, store, or transmit any personal data.**

Specifically:
- ❌ No user accounts or authentication
- ❌ No browsing history tracking
- ❌ No personal information collection
- ❌ No analytics or telemetry
- ❌ No cookies set by the Extension
- ❌ No data sent to any server controlled by ProfScore

## Data the Extension Accesses

### Page Content (Read-Only)
The Extension reads the text content of university registration pages to identify professor names. It does NOT modify, copy, or transmit the page content to any external service.

### RateMyProfessors API
When a professor name is detected, the Extension queries the RateMyProfessors website (ratemyprofessors.com) to retrieve publicly available rating information. This query is:
- Sent directly from your browser to ratemyprofessors.com
- Contains only the professor's name and university name
- Subject to RateMyProfessors' own privacy policy

### Local Storage
The Extension stores the following data locally on your device using Chrome's `chrome.storage.local` API:
- **Cached professor ratings** (rating, difficulty, tags) — expires after 24 hours
- **Extension settings** (display preferences, selected university)
- **Custom university configurations** you create

This data:
- Never leaves your device
- Can be cleared at any time via the Extension's settings
- Is deleted when you uninstall the Extension

## Permissions Explained

| Permission | Why It's Needed |
|-----------|----------------|
| `storage` | Save cached ratings and settings locally |
| `activeTab` | Read the current page to find professor names |
| `scripting` | Inject rating badges into the page |
| `host_permissions: ratemyprofessors.com` | Fetch rating data from RMP |

## Third-Party Services

The Extension communicates only with:
- **RateMyProfessors (ratemyprofessors.com)** — to retrieve publicly available professor rating data

No other third-party services are contacted.

## Children's Privacy

The Extension does not knowingly collect data from children under 13.

## Changes

This privacy policy may be updated. Changes will be noted in the Extension's changelog.

## Contact

For privacy-related questions, please open an issue on the project's GitHub repository.
