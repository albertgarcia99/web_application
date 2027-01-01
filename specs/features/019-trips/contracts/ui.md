# Contract: UI (019)

Only under `/new`. Five languages. Usable at 375 px. Visible labels, and errors next to the field.

## `/new/trips` (public)

1. Photos and one sentence: training only; flight, hotel and car are not included.
2. Trip cards: dates, times, two clubs and the rule of 8, price, places left, number missing, decision date, label, **Register**.
3. For unconfirmed trips: "Wait for the confirmation before buying flight and hotel."
4. **How to get there**: the order of the journey, the notice of FR-031, then links by category. They open in a new tab with `rel="noopener noreferrer"`.
5. Practical questions (FR-033).
6. **Other dates for your group**: request form.

Without published trips, sections 1, 4, 5 and 6 remain.

## `/new/trips/:key` (public) and registration

- The trip in full. **Register** without a session goes to login and returns here.
- Incomplete profile: a link to complete it. What was typed on the page is kept.
- People: "Me", saved children, or another adult. For each: name, birth date, phone, level, health information (optional) and the WhatsApp question, unticked.
- Minors: responsible adult, phone, and "stays for the whole trip".
- Companions: name only, marked "no place, no charge".
- Summary: people × price, minimum, decision date, "Nothing to pay now", or the due date if the trip is confirmed; no cancellation after confirmation; terms checkbox.
- The button is disabled while sending. The same submission key is used on retry.

## `/new/payments`: "My trips"

People, state, invoice (PDF), due date, paid or unpaid, fee invoice if any. **Withdraw** appears only when allowed; otherwise "Contact the academy".

## Admin: tab "Trips"

| Section | Content |
|---|---|
| Trips | list with places, minimum and state; create, edit, publish, private link, confirm, cancel |
| Participants | sort by level, paid or unpaid, minors with their adult, replace, cancel with medical certificate, CSV export without health information |
| WhatsApp | agreed numbers, **Copy numbers** |
| Club | proposed club and **Confirm club** |
| Refunds | amounts and **Mark as refunded**; bad weather form |
| Requests | accept or decline |
| Links | add, edit, order, hide |

Cancelling, confirming with fewer people, and important changes ask for confirmation and say how many people will get an email. Invoice or email errors are visible on the trip.

## Terms

Sections 3, 4, 10 and 11 of `newTerms.js`, in five languages, with a new `TRIPS_TERMS_VERSION`.
