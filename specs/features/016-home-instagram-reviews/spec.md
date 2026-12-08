# Feature Specification: Home of the new web: real Instagram and real reviews

**Feature Branch**: `sdd/016-home-instagram-reviews`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "New web (/new), home page.

(1) The Instagram section is connected to the real @agc.padelacademy account, which is a professional account.
- It shows a few recent posts in 4 tiles, as in the current design: two on each side of the central link.
- It shows the covers of Reels and videos, and photos. Each tile links to its post on Instagram.
- It updates itself.
- If there is no connection, or the connection fails, the section shows only the Instagram link, with no made-up photos.
- The Instagram token lives only as a server secret (Edge Function), never in the client.

(2) Real reviews in «Words that matter».
- Only signed-in users can write a review (1–5 stars and text).
- A review is not published until an admin approves it in the Admin. The admin can approve, reject or hide.
- The website only shows approved reviews, with the name the author chooses to show.
- While no review is approved, the section is not shown. Never example reviews.

Texts in EN, ES, DE, FR, IT. Everything only under /new."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Instagram on the home page (Priority: P1)

A visitor scrolls down the home page of the new web and reaches «Follow the journey». Around the link to the academy's Instagram there are the four latest posts of @agc.padelacademy, real ones. Photos show the photo. Reels and videos show their cover. When the academy posts something new, it appears on the website on its own, and the academy does not have to touch the website.

**Why this priority**: the person asked for it first. Today the section has empty tiles, so it is the most visible gap on the home page.

**Independent Test**: open /new on the preview and compare the four tiles with the four latest posts on the Instagram profile. Click a tile: the post opens on Instagram.

**Acceptance Scenarios**:

1. **Given** the account has at least 4 posts, **When** a visitor opens the home page, **Then** they see 4 tiles with the 4 most recent posts, in order: the newest first, two on the left of the link and two on the right.
2. **Given** a recent post is a Reel or a video, **When** it is shown, **Then** the tile shows its cover image, never a video that plays on its own.
3. **Given** a visitor clicks a tile, **When** the click happens, **Then** that post opens on Instagram in a new tab.
4. **Given** the academy posts something new, **When** at most 1 hour has passed, **Then** the home page shows it among the 4 tiles without anyone changing the website.
5. **Given** the website cannot get the posts (no connection set up, Instagram does not answer, permission expired), **When** a visitor opens the home page, **Then** the section shows only the link to the Instagram profile. There are no empty tiles, no repeated photos and no example photos.

---

### User Story 2 - Write a review (Priority: P1)

A person with an account on the website, a parent or an adult player, signs in and writes a review of the academy: a score from 1 to 5 stars, a text, and the name they want to show (for example «Marta, mother of a Kids player»). The website tells them the academy will review it before publishing it.

**Why this priority**: without real reviews the «Words that matter» section stays hidden. Real reviews are the only accepted source.

**Independent Test**: sign in on the preview, write a review and check that it does not appear on the home page until it is approved (User Story 3).

**Acceptance Scenarios**:

1. **Given** a visitor who is not signed in, **When** they look for where to write a review, **Then** they see an invitation to sign in that takes them to the new web's login. They cannot send anything without signing in.
2. **Given** a signed-in person, **When** they send 1–5 stars, a text and a name to show, **Then** the review is saved as «pending» and they see a message saying the academy will review it before publishing.
3. **Given** a signed-in person leaves the text empty or does not choose stars, **When** they try to send, **Then** the website tells them what is missing and does not save anything.
4. **Given** a person already has a pending or published review, **When** they come back, **Then** they see their review and its status. They can edit it while it is pending; an edited review goes back to «pending».

---

### User Story 3 - Approve reviews in the Admin (Priority: P1)

The academy, from the new web's Admin, sees the reviews that have arrived and decides which ones are published. The academy can approve, reject or hide a review that was already published.

**Why this priority**: this is the condition the person set. Nothing gets published without their OK.

**Independent Test**: with an admin account on the preview, approve a pending review and see it appear on the home page. Then hide it and see it disappear.

**Acceptance Scenarios**:

1. **Given** pending reviews exist, **When** the admin opens the reviews tab in the Admin, **Then** they see each one with stars, text, the name to show, the author's account and the date, the pending ones first.
2. **Given** a pending review, **When** the admin approves it, **Then** it appears on the home page.
3. **Given** a pending review, **When** the admin rejects it, **Then** it never appears on the website and the author sees it as «not published».
4. **Given** a published review, **When** the admin hides it, **Then** it disappears from the website at once, and the admin can publish it again later.

---

### User Story 4 - Show the reviews on the home page (Priority: P2)

A visitor sees in «Words that matter» the real reviews the academy has approved, with stars, text and the name the author chose.

**Why this priority**: it depends on Stories 2 and 3. Without approved reviews there is nothing to show.

**Independent Test**: with 0 approved reviews the section does not appear; with 1 or more it appears with exactly those reviews.

**Acceptance Scenarios**:

1. **Given** no review is approved, **When** someone opens the home page, **Then** the «Words that matter» section is not shown at all.
2. **Given** there are approved reviews, **When** someone opens the home page, **Then** they see at most the 3 most recent ones, with stars, text and the name to show. They never see the email or the author's full name if the author did not write it.
3. **Given** a visitor who is not signed in, **When** they look at the section, **Then** they can read the reviews, and they also see the invitation to write one (Story 2).

### Edge Cases

- Instagram posts with several photos (carousel): the tile shows the first image.
- Fewer than 4 posts: only the ones that exist are shown, without empty tiles.
- The Instagram permission expires: the website keeps showing only the link, and the academy can see in the Admin that the connection needs renewing.
- Very long review text: there is a maximum length (500 characters), and on the home page it is shown cut with an ellipsis.
- A person deletes their account: their reviews stop being shown.
- Offensive or personal text: it is not published until the admin approves it, so moderation is always by hand.
- Language: the reviews are shown as the author wrote them, without translation. The rest of the texts (buttons, messages, Admin tab) come in EN, ES, DE, FR and IT.

## Requirements *(mandatory)*

### Functional Requirements

**Instagram**

- **FR-001**: The new web's home page MUST show up to 4 recent posts of the academy's Instagram account, in the existing «Follow the journey» section, around the central link.
- **FR-002**: For Reels and videos it MUST show the cover; for photos, the photo; for carousels, the first image.
- **FR-003**: Each tile MUST open its post on Instagram in a new tab.
- **FR-004**: The posts MUST refresh on their own, at least once an hour, without changes to the website.
- **FR-005**: If the posts cannot be obtained, the section MUST show only the link to the profile, without empty tiles or example photos.
- **FR-006**: The permission to read the Instagram account MUST stay only on the server, as a secret. It MUST never reach the visitor's browser.
- **FR-007**: The academy MUST be able to see whether the Instagram connection works or needs renewing, so the section does not stay empty without anyone noticing.

**Reviews**

- **FR-008**: Only signed-in people MUST be able to write a review: 1–5 stars, a text of up to 500 characters, and a name to show of up to 60 characters.
- **FR-009**: Every new or edited review MUST be saved as «pending» and MUST NOT be shown on the website until it is approved.
- **FR-010**: Each person MUST be able to see the status of their reviews (pending, published, not published) and edit their pending ones.
- **FR-011**: Only administrators MUST be able to approve, reject, hide and publish again. Nobody else can change the status.
- **FR-012**: The home page MUST show only approved reviews (at most the 3 most recent) and only these fields: stars, text, name to show.
- **FR-013**: With no approved review, the «Words that matter» section MUST NOT be shown.
- **FR-014**: The website MUST NOT contain example or made-up reviews anywhere.
- **FR-015**: The data of the person who writes (email, account) MUST be visible only to administrators, never on the public website.

**General**

- **FR-016**: Everything MUST work only in the new web (/new). The current main website does not change.
- **FR-017**: The texts of buttons, messages and the Admin tab MUST exist in EN, ES, DE, FR and IT.

### Key Entities

- **Review**: author (the account), stars 1–5, text, name to show, status (pending, published, rejected, hidden), creation date, last-change date, and who decided and when.
- **Instagram post shown**: type (photo, video, Reel, carousel), cover or image, link to the post, publication date. It is a temporary copy of what Instagram returns, not academy data.
- **Instagram connection**: the reading permission (server secret only), its status (works, expired, not set up) and the last time it worked.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On the home page, the 4 Instagram tiles match the 4 latest posts of the profile, and a new post appears within 1 hour.
- **SC-002**: 0 example or unapproved reviews are visible on the public website, checked with a review in each status.
- **SC-003**: A signed-in person writes and sends a review in under 1 minute.
- **SC-004**: An admin approves or hides a review in under 30 seconds, and the change is seen on the home page when it reloads.
- **SC-005**: When Instagram fails, the home page still loads complete and shows the link, without empty spaces.

## Assumptions

- The @agc.padelacademy account is professional (business or creator). The person signs in to Meta in the browser once to give read permission. Claude does not ask for or see passwords.
- The reading permission expires periodically. The system renews it automatically while it is valid; if it expires, the Admin warns.
- Turning on the Instagram feed needs one server function (Edge Function) and one secret. Both are published with the person's explicit permission (CLAUDE.md).
- Reviews need a new table and permissions in the database: a new numbered migration, applied with explicit permission.
- The «review» button is placed on the home page next to the section, and also in the profile of the new web. The exact place is decided in the plan.
- Reviews are not translated automatically.
- The current home page design (the prototype inside /new) is kept: the 4 Instagram tiles and the 3 review cards are filled with real data.
- No star average or count is shown for now (it is not needed and avoids looking like an external rating).
