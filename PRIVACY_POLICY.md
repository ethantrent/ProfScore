# ProfScore Privacy Policy

**Last updated:** September 16, 2026

## Scope

ProfScore's browser extension displays RateMyProfessors information on registration pages. This document describes the extension's current source behavior and distinguishes it from the separate API and scheduler included in this repository.

## Page access and changes

Content scripts read matching pages to detect professor names and identify the university. They add rating badges and tooltips; the BYU–I integration can reorder section rows. The extension therefore both reads and modifies page content.

The manifest includes broad page-match patterns such as `*.edu`, `*.ac.uk`, `*.edu.au`, and `*.ca`, as well as specific university domains, with execution in matching frames. Detection is not limited to a page on which the toolbar button was clicked.

## Outbound lookups

The background service worker sends HTTPS GraphQL requests directly to `www.ratemyprofessors.com`. Depending on the lookup, query values include school names, professor names, school IDs, or professor IDs. Professor names can come from the page being viewed. RateMyProfessors also receives normal network-request information, such as the originating IP address, and handles requests under its own policies.

The extension does not upload the full registration page through this lookup flow. It does transmit the names and identifiers needed for a lookup, so it does not operate entirely offline or keep all accessed information on the device.

## Local storage

The extension uses `chrome.storage.local` for cached lookup responses, settings, and custom university configurations. Cached responses default to a 24-hour validity check, with a shorter six-hour cache for some not-found results. An expired entry can remain in storage until it is accessed or the cache is cleared; expiry is not an automatic deletion guarantee.

The extension provides a cache-clearing control. That control does not promise to erase settings, custom configurations, or information already received by RateMyProfessors. The reviewed extension code does not include user accounts or analytics/telemetry collection.

## Permissions

| Permission or declaration | Purpose and scope |
|---|---|
| `storage` | Store lookup cache, settings, and custom configurations locally. |
| `activeTab`, `scripting` | Declared tab/script capabilities. These do not restrict the separately declared content-script page matches. |
| RateMyProfessors host permission | Allow rating requests to the external service. |
| Content-script matches | Run detection and inject interface elements on matching pages and frames. See [manifest.json](manifest.json) for the complete list. |

## Separate API and scheduler

The extension's current service worker uses RateMyProfessors directly; it does not use the repository's Hono server by default. The separate scheduler's school-search interface calls that server at `localhost:3001`.

If the server is used, it forwards lookup requests to RateMyProfessors and caches responses in memory. Its request logger records method, path, query string, status, and duration. Query strings may include searched names. Its rate limiter also uses client-address information. Log storage and retention depend on how that server is operated; this document does not promise local-only processing or a retention period for a separately hosted instance.

## Questions and changes

For questions about the code's data handling, [open an issue](https://github.com/ethantrent/ProfScore/issues). Avoid including private registration details in a public issue. Changes to this document are recorded in the repository's commit history.
