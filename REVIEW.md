# Review and learning log

## 27 December 2026 — Bilingual bonus calculator release

- Reworked the fictional demo so readers see why it was built and how the bonus is decided before loading sample data. Results explain eligibility, product routes, the AFYP and other-product breakdown of total NSC, and the next tier. Ineligible cards use a text label as well as colour.
- Added selectable, watermarked JPG reports with pagination and native file sharing where supported, plus Download JPG as a fallback. Single-agent reports omit other agents and team totals. The watermark discourages circulation; it does not prevent copying.
- Added Hong Kong Traditional Chinese with a shared glossary, fictional names, Noto Sans HK, and bilingual READMEs. Static Chinese copy can be edited in `index.html`; generated labels and messages live in `i18n.js`.
- Reviewed sample exports and refined line breaks, spacing, and prompts for mixed-eligibility reports. The merged README records 42 passing tests, including 2,400 generated records compared against an independent reference calculator. Those test results are separate from physical-device sharing and final font-rendering checks.
- Squash-merged PR #1 into `main` and confirmed Vercel marked the production deployment ready.

### What I learned

- Write the plain-English rules, expected outputs, and boundary cases before asking Copilot to implement. A separate reference calculation helps check the logic without relying on the code being tested.
- Review exports with concrete cases: one eligible agent, one ineligible agent, and a mixed selection. A passing test does not tell me whether Chinese text wraps well or whether a prompt makes sense for everyone in a report.
- Agree on terminology before translating, and keep editable page copy separate from generated messages. That makes small wording fixes easier without touching calculations.
- Treat a completed Copilot task, a pushed commit, a Vercel preview, and a production deployment as different milestones. For the next round, branch from `main`, review the diff and preview, then merge.

### Still to verify

Test native sharing on Samsung Chrome with WhatsApp, Gmail and Quick Share, and record which destinations actually work. Keep cross-browser, accessibility, and spreadsheet checks separate from the automated test results.

## Earlier review baseline

The earlier suite reported 14 passing tests. The eight-agent JPG export was checked in Chromium at 1440×900 and 390×844; physical-device, cross-browser, spreadsheet, and accessibility checks were not verified.
