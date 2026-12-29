# SAR Weekly Review

A sales and operations dashboard, a data quality report and an enquiry tracker.
Plain HTML, CSS and JavaScript. No framework, no build step, no server.

**Live URL:** _add after deploying_

## Run it

```bash
npm start
```

Then open http://localhost:8000. Tests (Node 18 or later, nothing to install):

```bash
npm test
```

## Deploy

It is a static folder. On Netlify or Vercel, import the repository, set the root
(base) directory to this folder and leave the build command empty.

## Where things are

| File | What it does |
|---|---|
| `js/clean.js` | Every cleaning rule, the issue log and the before/after bridge |
| `js/metrics.js` | Filters, KPIs, grouping, exception definitions |
| `js/app.js` | Dashboard and data quality pages |
| `js/enquiries.js`, `js/followups.js` | Enquiry tracker |
| `data/shipments.csv` | The file as received, unedited |
| `data/shipments_cleaned.csv` | Snapshot for cross-checking: every row with original and cleaned values. The app does not read it |

The browser reads the raw CSV and cleans it on load, so the report and the
dashboard come from the same code and cannot drift apart.

## Definitions and decisions

- **Revenue, GP, jobs:** all jobs that are not cancelled. This includes booked jobs
  with no invoice yet (₹3.26 Cr not yet invoiced), shown under the revenue card.
  If leadership counts only billed revenue, this is the first thing to change.
- **Month:** booking month.
- **Unpaid over 60 days:** invoiced, no payment date, more than 60 days from
  invoice date to the "as of" date. That date defaults to 15 Dec 2026, the latest
  date in the file, and can be changed on screen.
- **Average days to payment:** paid jobs only. It looks better than reality while
  many invoices are still open, so read it with the unpaid figure. It also falls
  for recent months, because slow payers have not paid yet.
- **Exchange rates:** USD 83.0, AED 22.6. **Inferred from the data** (every
  converted value lands on a round ₹10), not market rates. Finance should confirm.
- **10x errors:** corrected rather than dropped, because dropping removes a real
  job. The corrected value is an estimate until a branch checks the invoice.
- **No chart library:** the questions are comparisons, so sorted tables with a few
  bars answer them and are quick to change.

Trade-off: cleaning in the browser is fine for 1,500 rows. With live data it
belongs in a scheduled job writing to a database.

## Data quality report

The app's **Data quality** page lists each issue with example rows and the
branches affected. Summary:

| Issue | Rows | Action | Examples |
|---|---|---|---|
| Exact duplicate rows | 30 | Excluded | SAR26094, SAR27221, SAR26793 |
| Cancelled jobs still carrying value | 10 | Excluded | SAR26655, SAR26178, SAR27256 |
| Salesperson names typed several ways | 34 | Fixed | SAR27221 ("priya nair"), SAR26511 ("rahul sharma") |
| Pune filed under North | 6 | Fixed | SAR26851, SAR26002, SAR26989 |
| Booking date typed month-first | 57 | Fixed | SAR27200, SAR26099, SAR27352 |
| Booking date readable either way | 14 | Flagged | SAR27285, SAR26698, SAR27084 |
| Invoice dated before booking | 8 | Flagged | SAR26205, SAR27164, SAR27450 |
| USD or AED amounts | 120 | Fixed | SAR27127, SAR27341, SAR26690 |
| Revenue about 10x too high | 4 | Fixed | SAR26703, SAR27487, SAR26726 |
| Cost about 10x too high | 5 | Fixed | SAR26691, SAR27266, SAR26802 |
| Delivered, not invoiced | 18 | Flagged | SAR26291, SAR27046, SAR27056 |

Also checked, with no problem found: sea/air against port code type, import/export
against origin, payment before invoice, payment without invoice.

### Effect on headline numbers

| Step | Revenue | GP |
|---|---|---|
| Raw file, added up as typed | ₹34.30 Cr | ₹4.86 Cr |
| Remove duplicates | ₹33.53 Cr | ₹4.70 Cr |
| Exclude cancelled | ₹33.29 Cr | ₹4.68 Cr |
| Convert currencies | ₹36.14 Cr | ₹5.13 Cr |
| Correct 10x revenue | ₹35.33 Cr | ₹4.33 Cr |
| Correct 10x cost (**clean**) | **₹35.33 Cr** | **₹5.40 Cr** |

The raw line adds rupees, dollars and dirhams together. The net change looks small
(revenue +3%, GP +11%) because large errors in opposite directions partly cancel.

### Send back to the branches

In order of money at stake: raise the 18 missing invoices; confirm the 9 amounts
with an extra zero; confirm the exchange rates used; fix the 8 impossible and 14
unclear dates. At entry: unique job numbers, a date picker, salesperson and zone
from lists, and zero value (or a separate fee field) on cancellation.

## Enquiry tracker

Add an enquiry, move it through New, Quoted, Won and Lost, and see what is overdue
or due today (open enquiries only). Data is in `localStorage`, so it stays in one
browser and is not shared.

**Production:** Postgres with authentication, for example Supabase.

**Login, so each salesperson sees only their own enquiries** (not built):

1. Sign in with the company email (single sign-on if SAR has it).
2. Each enquiry stores `owner_id`, set by the database from the signed-in user,
   not sent by the browser. The free-text salesperson field goes away.
3. Row-level security in the database allows select and update only where
   `owner_id` is the signed-in user. Hiding rows in the UI alone is not security.
4. A separate policy lets a zonal head read enquiries for their zone.
5. Keep a history of stage changes for conversion reporting.

## With another week

- Upload a new CSV and see its quality report before it reaches the dashboard
- A review queue where branches confirm flagged rows, replacing estimates
- Payment ageing buckets and overdue amounts by customer
- Week-on-week movement, since the review is weekly
- The real enquiry database and login, with won enquiries linked to jobs
