# AI log

Built with Claude Code.

## Prompts

1. > go through the assignment explain to me what is needed then complete the assignment too

   (with links to the brief and the dataset)

<!-- Add your own follow-up prompts here (the brief asks for 3 to 5). Only real ones. -->

## Where the AI got something wrong

**1. December accepted as a booking month.** While profiling dates, Claude's script
allowed months 9 to 12, although the extract covers September to November. Dates
such as `09/12/2026` were read as 9 December instead of 12 September. Noticed
because the script reported a latest booking date of 9 December, and listed a job
invoiced in September for a December booking. Fixed by limiting the window to
September–November; there is now a test for this case.

**2. Before/after bridge showed `NaN` GP while all tests passed.** One step mixed
cleaned jobs (no currency field) with a function that looks up currency. The test
only checked the final row. Noticed by printing the whole table. Fixed, and a test
now checks every step.

## What helped

Profiling every column before writing rules: it found the month-first dates, the
extra-zero amounts and an exchange rate per currency. Headline totals were checked
with a second, separate Python calculation that matched (1,385 jobs, revenue
₹353,347,850, GP ₹53,952,020).
