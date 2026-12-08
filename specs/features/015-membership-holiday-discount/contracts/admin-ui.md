# Contract: Admin and member screens

## Admin tab "No-class days" (both websites)

- New panel `src/components/admin/AdultNoClassDaysPanel.jsx`, added as a tab in `src/pages/AdminDashboardPage.jsx` (current website) and `src/pages/new-frontend/NewAdminPage.jsx` (new website). Admin area copy is English, like the other tabs.
- Header: "Adult no-class days". Help text: "Members whose Group has class on these days pay less that month. Days in a month that has already been invoiced are locked; correct those invoices by hand in Bexio."
- List, ascending by date: date or range (`dd.mm.yyyy`, weekday), reason label (Public holiday / Academy holiday / Other), note, and per row **Edit** / **Delete**, or a "Locked (invoiced)" badge when `isMonthLocked(starts_on)`.
- Form: start date, end date (defaults to start), reason select, note. Save disabled while saving; end < start shows an inline error before sending.
- Error `month_already_invoiced` → toast "That month is already invoiced. Correct it by hand in Bexio."
- Empty state: "No no-class days yet."

## Discount breakdown

- Admin Collections tab: each month line shows `2027-01 · CHF 80.00 · invoiced`, and when there is a discount a second small line `CHF 100.00 − CHF 20.00 holiday discount (01.01.2027, 1 of 5 sessions)`.
- Member payments (current and new website): the same second line under their own month charge.
- Helper `formatDiscountLine(chargeIntent)` in `src/lib/membershipCollection.js` returns `''` when there is no discount.
