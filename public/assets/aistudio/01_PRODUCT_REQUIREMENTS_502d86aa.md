# 01 --- Product Requirements Document

## Vision

A digital Christmas delivery combining the intimacy of a handwritten
letter with the delight of opening a physical gift. The sender prepares
a personalized experience and chooses when the recipient can open it.

## Design principles

1.  Personal message first; effects second.
2.  Mobile-first and accessible.
3.  Private by default.
4.  Backend-authoritative time lock.
5.  3D is optional enhancement; content remains usable without WebGL.
6.  No account required for the first release.

## Personas

**Sender:** wants a simple editor, attractive themes, photos/audio, a
reliable share link and a way to manage/delete the gift. **Recipient:**
wants to understand what is waiting, see a countdown, open the gift
easily and read it on a phone. **Inbox owner:** future user who collects
messages from friends; deferred to P2.

## Primary journeys

### Create

1.  Open landing page and choose Create.
2.  Select envelope, parcel or gift box.
3.  Enter recipient and sender display names.
4.  Write letter and select paper/font theme.
5.  Optionally add photos and audio.
6.  Decorate package.
7.  Select unlock date/time and timezone (default Dec 25, 09:00 local).
8.  Preview recipient experience.
9.  Publish.
10. Receive separate recipient URL and private owner URL.

### Recipient before unlock

1.  Open recipient URL.
2.  Server returns only safe envelope metadata and unlock time.
3.  Display sealed package and countdown.
4.  Do not return letter, photo/audio metadata, filenames, object keys
    or media URLs.

### Recipient after unlock

1.  Server confirms unlock using UTC time.
2.  Recipient taps Open.
3.  Play skippable opening animation.
4.  Fetch and display letter and authorized media.
5.  Allow user-initiated audio playback.

### Owner management

1.  Open private owner URL.
2.  Authenticate with owner secret.
3.  Edit, revoke or delete gift according to lifecycle rules.
4.  Never log or expose owner secret.

## Functional requirements

-   FR-01 Create gift without registration.
-   FR-02 Require recipient and sender display names.
-   FR-03 Generate unpredictable public ID (minimum 128 bits
    randomness).
-   FR-04 Generate separate high-entropy owner secret (minimum 256
    random bits).
-   FR-05 Store only owner-secret hash/HMAC.
-   FR-06 Select delivery style, theme and decorations.
-   FR-07 Write letter with server-enforced character limit.
-   FR-08 Upload up to 5 photos (initial product limit).
-   FR-09 Optional audio/voice attachment (P1).
-   FR-10 Set unlock timestamp and IANA timezone.
-   FR-11 Default unlock: December 25, 09:00 in selected timezone.
-   FR-12 Preview before publishing.
-   FR-13 Return recipient and owner links separately.
-   FR-14 Locked API response contains no private content.
-   FR-15 Every content/media request independently checks unlock time.
-   FR-16 Recipient can skip animation.
-   FR-17 Owner can edit/revoke/delete.
-   FR-18 Delete associated R2 objects.
-   FR-19 Copy link and use Web Share API when supported.
-   FR-20 Provide WebGL and reduced-motion fallbacks.

## Non-functional requirements

-   WCAG 2.2 AA target for contrast, keyboard and focus.
-   Mobile-first responsive design.
-   Validate all untrusted input on server.
-   Strict upload type/count/size limits.
-   No secrets in client bundle, source control or logs.
-   Versioned D1 migrations.
-   Privacy/retention policy published.
-   No essential interaction depends on hover or WebGL.

## Scope

**P0:** landing, create flow, envelope/parcel/gift box, names, letter,
photos, unlock schedule, recipient link, owner link, countdown, open
animation, private media. **P1:** voice recording, music/audio, more
themes, stamps/ribbons/wax seals, virtual gifts, QR and share card.
**P2:** secret inbox, anonymous messages, group contributions, replies,
accounts, other occasions.

## Initial configurable product limits

-   5 photos per gift; 5 MB each after client resize target.
-   1 audio file, 10 MB, 3 minutes (P1).
-   Letter max 10,000 characters.
-   Draft expires after 30 inactive days.
-   Published gift expires 90 days after unlock (proposed; disclose
    clearly).
-   Reject SVG, HTML, archives, executables and arbitrary documents.

## Success metrics

Creation completion, median creation time, share generation success,
recipient open rate, upload failure rate, mobile performance, abuse
events and cost per 1,000 gifts. Avoid unnecessary personal-data
collection.
