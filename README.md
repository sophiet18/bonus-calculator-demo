# Bonus, Explained.

**A fictional bonus-calculation prototype** · Plain HTML, CSS, and ES-module JavaScript · No build step

[Open the live demo](https://bonus-calculator-demo.vercel.app/). Use only its fictional sample team; do not enter real employee or company information.

[繁體中文（香港）](README.zh-HK.md)

## Why I built this

I first made a version of this as an internal tool for a commission-based insurance sales team, before the administration team released its own official calculator. It was for team internal use only. The real scheme had several moving parts, so working it out by hand was slow and error-prone.

This public portfolio demo is independently fictional. It illustrates how several entry gates, combined credit, tiered rates, and role-based exceptions contribute to a bonus rather than reducing the result to one unexplained number. It does not contain or reproduce the real scheme.

## How to use it

1. Select **Load sample data**.
2. Change a sample person's role, net cases, H&P cases, life AFYP, general NSC, or persistency.
3. Select **Calculate bonuses**. The page scrolls to the result summary.
4. Review each person's NSC (total), its life-product AFYP and other-product breakdown, compact gate summary, rate, bonus, and separate next-step messages.
5. Export the full results as CSV, or choose agents under **Share or save the report** and use **Share image** or **Download JPG**.

Edits stay in the current browser session. Editing any input clears the results and disables exports until recalculation.

Use **English / 繁體中文** to switch languages. Switching preserves edited inputs and the current report selection.

The JPG panel starts with all agents selected. Clear the selection or choose individual agents; at least one must be selected. Images are prepared in advance, so wait for **Preparing image...** to finish. More than four selected agents produce multiple numbered images; sharing sends all parts together, while downloading requests each file separately (your browser may ask permission for multiple downloads). Single-agent reports contain only that person's information; multi-agent summaries cover the full selection. CSV is separate and always includes the full calculated team.

File sharing requires HTTPS (localhost is normally a secure development context) and a browser that supports sharing files through the Web Share API. If it is unavailable, the panel offers **Download JPG** instead. Available share destinations depend on the device and installed apps.

Every JPG has a tiled fictional-demo watermark with a Hong Kong timestamp and, for single-agent reports, the recipient's name and ID. It discourages copying and helps trace images but does not prevent screenshots, cropping or retyping.

The page uses Noto Sans and Noto Sans HK from Google Fonts, with system fonts as page fallbacks. JPG export requires the Noto fonts to load and reports an error instead of exporting with a fallback; an internet connection to Google Fonts is therefore required for JPG export.

## Fictional rules

Rule version `demo-3.0` · Year-end 2026 · HKD

Terms: **NSC** means net sales credit; **AFYP** means annualised first-year premium; **H&P** means health products.

### Entry gates

| Role | Persistency | Net cases | Product route |
|---|---:|---:|---|
| Agent | At least 88% | At least 10 | At least one route below |
| Senior Manager and above | At least 80% | Waived | Waived |

| Agent product route | Fictional threshold |
|---|---|
| Life | Life AFYP at least HK$80,000.00 |
| Health | At least 8 H&P cases |
| Balanced | Life AFYP at least HK$40,000.00 and at least 4 H&P cases |

### NSC (total) tiers

NSC is the total credit from all products. For life products it is measured by AFYP. NSC (total) is life-product AFYP plus other-product NSC. The highest reached rate applies to **all** NSC (total), not only the credit above the tier threshold. If someone is not eligible, their rate is 0%.

| NSC (total) from | Rate |
|---:|---:|
| HK$0.00 | 0% |
| HK$100,000.00 | 8% |
| HK$150,000.00 | 10% |
| HK$200,000.00 | 12% |
| HK$250,000.00 | 15% |
| HK$300,000.00 | 18% |
| HK$350,000.00 | 21% |
| HK$400,000.00 | 24% |
| HK$500,000.00 or more | 28% |

Money inputs accept digits with no more than two decimal places and are capped at HK$1,000,000,000.00 per field. Persistency accepts 0–100 with at most one decimal place. Leading and trailing whitespace is ignored on numeric inputs. Bonus calculations use integer cents and round half up; the total is the sum of individually rounded bonuses.

## Sample team

All rows below are fictional demonstration data.

| ID | First name | Role | Net cases | H&P cases | Life AFYP (HKD) | General NSC (HKD) | Persistency | Bonus (HKD) |
|---|---|---|---:|---:|---:|---:|---:|---:|
| EX-001 | Avery | Agent | 14 | 2 | 210,000.00 | 40,000.00 | 93.5% | 37,500.00 |
| EX-002 | Jordan | Agent | 12 | 11 | 30,000.00 | 150,000.00 | 90.0% | 18,000.00 |
| EX-003 | Casey | Agent | 11 | 5 | 45,000.00 | 90,000.00 | 89.0% | 10,800.00 |
| EX-004 | Morgan | Agent | 8 | 9 | 200,000.00 | 100,000.00 | 95.0% | 0.00 |
| EX-005 | Riley | Agent | 15 | 4 | 60,000.00 | 250,000.00 | 87.5% | 0.00 |
| EX-006 | Taylor | Senior Manager and above | 4 | 1 | 150,000.00 | 240,000.00 | 81.0% | 81,900.00 |
| EX-007 | Sam | Senior Manager and above | 20 | 6 | 180,000.00 | 150,000.00 | 79.5% | 0.00 |
| EX-008 | Quinn | Agent | 18 | 6 | 520,000.00 | 180,000.00 | 96.0% | 196,000.00 |

**Fictional expected total:** HK$344,200.00 across 5 eligible agents.

## Run locally

The browser app has no package installation or build step. From the repository directory, start a static server:

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000>. To run the automated calculator tests with Node.js:

```sh
npm test
```

## Files

| File | Purpose |
|---|---|
| `index.html` | Page content, workflow guide, sample input container, and rule explanation |
| `styles.css` | Warm light theme, responsive card layouts, and visible focus styles |
| `rules.js` | Fictional sample team, thresholds, tiers, period, and rule version |
| `calculator.js` | Input validation, gates, integer-cent calculations, messages, and CSV generation |
| `app.js` | Sample editing, selection, results, image preparation, sharing, and downloads |
| `report.js` | Testable report layout, pagination, watermarking, and JPG rendering |
| `i18n.js` | Chinese dynamic text, names, number formatting, and static language switching |
| `i18n.test.js` | Static translation round-trip and Chinese result formatting tests |
| `calculator.test.js` | Automated tests for rules, thresholds, rounding, validation, messages, and CSV |
| `calculator.audit.test.js` | Independent reference comparisons, boundary and input tests |
| `app.test.js` | Result and export invalidation after edits |
| `report.test.js` | Automated tests for selection, layout, pagination, watermarking, and JPG encoding |
| `package.json` | ES-module project metadata and the `npm test` command |

## Limitations

This is a fictional prototype, not payroll advice or a production compensation system. It has no database, sign-in, approval workflow, persistence, audit history, or connection to an external calculator. Browser-visible rules are not confidential. Report exports contain fictional sample inputs and calculation results; verify them before sharing. The calculations do not include taxes, statutory entitlements, or any real compensation scheme.

## Development and verification

The code was developed with AI-assisted tools. The implementation and rule examples are for this fictional demo.

Static page translations live on their elements in `index.html` as `data-zh`; the original English text is retained for switching back. Use separate child elements for independently translated text in mixed markup, and `data-zh-aria` for translated `aria-label` attributes. JavaScript-generated Chinese text lives in `i18n.js`.

**Verified:** `npm test` passed 42 tests, including 2,400 generated records compared with an independent reference, boundary and invalid-input checks, Chinese translations, report layout, README links, and a two-agent Chinese JPG encoding test with mocked canvas and font loading. Local Chromium checks confirmed the Chinese sample output and that JPG export displays a clear error and remains disabled when the required fonts cannot load.

**Not verified:** Google Fonts could not be reached, so a real two-agent Chinese JPG using Noto Sans HK could not be exported or visually checked for font rendering, clipping, overlap, or watermark appearance. Native sharing, physical devices, other browsers, and spreadsheet compatibility were not tested.

© 2026 Sophie Tai. Prototype. All rights reserved.
