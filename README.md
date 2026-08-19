# Waymo Tracker

A dashboard for tracking Waymo's robotaxi fleet footprint (states/cities live) and
regulatory status, built entirely from **public, official sources** — no scraping of
private or authenticated APIs (e.g. the Waymo One rider app).

Built for tech-investor use: quick orientation on where Waymo is regulatorily
authorized, where it's commercially live, and what's showing up in federal safety
data and SEC filings.

## What it tracks

1. **Service areas** — which states/cities Waymo is testing in vs. commercially live in.
2. **Regulatory filings** — CPUC (California) permits and quarterly operating reports,
   CA DMV testing/deployment permits, Texas's new statewide AV authorization program.
3. **Federal safety data** — NHTSA's Standing General Order (SGO) crash-reporting
   dataset, filtered to Waymo-reported incidents, bucketed by month.
4. **SEC disclosures** — Waymo-related mentions in Alphabet's 10-K/10-Q filings.
5. **Trends (time series)** — monthly CA driverless-taxi passenger-miles (via Our
   World in Data's CPUC-sourced series) and monthly NHTSA incident counts. These
   are the two sources in this project with genuine month-over-month cadence;
   everything else above is a point-in-time status.

## Data sources (all public, no auth required)

| Source | What | Format | Update cadence |
|---|---|---|---|
| [NHTSA SGO ADS crash data](https://www.nhtsa.gov/laws-regulations/standing-general-order-crash-reporting) | Federally mandated crash reports from all ADS operators, incl. Waymo | CSV, direct download | ~monthly/quarterly batches |
| [SEC EDGAR full-text search](https://www.sec.gov/edgar/search/) | Waymo mentions in Alphabet 10-K/10-Q | JSON API | Quarterly (per filing) |
| [CPUC AV Programs](https://www.cpuc.ca.gov/regulatory-services/licensing/transportation-licensing-and-analysis-branch/autonomous-vehicle-programs) | CA passenger-service permits, quarterly VMT/incident reports | HTML + PDF | Quarterly / as issued |
| [CA DMV AV Permits](https://www.dmv.ca.gov/portal/vehicle-industry-services/autonomous-vehicles/autonomous-vehicle-testing-permit-holders/) | Testing/deployment permit holders, approved operating areas, collision & disengagement reports | HTML + PDF | As issued / annual |
| [TxDMV AV Program](https://www.txdmv.gov/AVprogram) | Texas's 2025 statewide AV authorization program (new; still forming) | HTML | As issued |
| Arizona (ADOT / ACC) | Light-touch self-certification, no recurring public dataset | — | N/A — tracked as a static note |
| [Waymo Waypoint blog](https://waymo.com/blog/) | City launches, milestones, safety-hub metrics | HTML/RSS | Frequent |
| [Wikipedia — Waymo](https://en.wikipedia.org/wiki/Waymo) | Cross-checked deployment timeline | HTML | Variable — used as a backstop, not primary |
| [OWID: driverless taxi miles](https://ourworldindata.org/grapher/passenger-miles-traveled-self-driving-taxis) | Monthly CA passenger-miles, sourced from CPUC filings (Waymo-only since Oct 2023) | CSV, direct download | Monthly |

CPUC/DMV pages are PDF-heavy and their page structure has shifted before — the
scrapers in `scripts/` are best-effort and may need occasional fixes. `data/*.json`
files are the source of truth the dashboard reads; treat anything with
`"verified": false` as unconfirmed and check the linked `source_url` before citing it.

## Project layout

```
data/                   JSON data files the dashboard reads (generated + curated)
scripts/                Python collectors, one per source
site/                   Static HTML/JS dashboard (no build step, deployable to GitHub Pages)
.github/workflows/      Scheduled job to re-run collectors and refresh data/
```

## Setup

```bash
pip install -r requirements.txt
python scripts/collect_nhtsa.py       # pulls + filters the NHTSA SGO CSV
python scripts/collect_sec_edgar.py   # pulls recent Waymo mentions from SEC EDGAR
python scripts/collect_ca_dmv.py      # best-effort scrape of CA DMV permit page
python scripts/collect_cpuc.py        # best-effort scrape of CPUC permits page
python scripts/collect_owid_miles.py  # pulls the monthly CA driverless-miles time series
```

Then serve the repo root and open the dashboard (browsers block `fetch()` on
`file://` pages, so opening `index.html` directly won't load the data):

```bash
python -m http.server 8000
# then visit http://localhost:8000/site/
```

It reads directly from the `data/*.json` files — no build step.

## Keeping it current

`.github/workflows/update-data.yml` runs the collectors weekly and commits any
changes to `data/`. GitHub Actions runners have normal internet access (unlike some
sandboxed dev environments), so this is the primary way data stays fresh — no
server required. Enable GitHub Pages on the `site/` directory (or `/docs` if you
rename it) to get a live public URL, or keep it private and open `index.html` locally.

## Editing curated data

`data/service_areas.json` and `data/regulatory_filings.json` include entries that
are hand-curated (not scraped) because the source pages don't expose clean
structured data. Update these by hand as you confirm new launches/filings — each
entry carries a `source_url` so claims stay traceable, and `verified: false` flags
anything that still needs a source check.
