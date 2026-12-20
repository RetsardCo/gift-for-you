# 02 --- UX and Interaction Specification

## Art direction: A + B

**Christmas Post Office:** envelopes, stamps, postmarks, address labels,
cream stationery, ink, wax seals and warm nostalgic typography.
**Interactive Gift Room:** central 3D parcel, ribbon/bow, ornaments,
warm studio lighting, soft shadows and a tactile opening sequence.

Combine them: the editor feels like preparing a special parcel at a
Christmas post office; the recipient experience feels like entering a
quiet magical gift room. Reuse interaction patterns, not Boxsan's exact
art, models, copy or layout.

## Routes

-   `/` landing
-   `/create` editor
-   `/gift/:publicId` recipient
-   `/manage` owner entry
-   `/manage/:publicId` owner dashboard
-   `/privacy`, `/terms`, `/not-found`

## Landing page

Header: logo, How it works, Create, Open a gift. Hero headline: **A
little something, waiting just for you.** Copy: "Write a letter, wrap it
as a Christmas delivery, and let someone special open it on December
25." Primary CTA: Create your Christmas delivery. Sections: Create →
Wrap → Deliver; example interaction; privacy/time-lock explanation;
footer.

## Creator flow

1.  **Delivery style:** Classic envelope, Wrapped parcel, Gift box.
2.  **Address label:** recipient name, sender name, optional dedication.
3.  **Letter:** body, paper style, readable font, ink color,
    signature/date, character count.
4.  **Memories:** up to 5 photos, reorder, caption, remove, upload
    progress.
5.  **Sound (P1):** record/upload audio, preview, delete/replace;
    explain playback is user initiated.
6.  **Wrap and decorate:** package color/material, envelope theme,
    ribbon, wax seal, stamps, ornaments, reset.
7.  **Delivery schedule:** date, time, IANA timezone; default Dec 25 at
    09:00 in selected timezone; show local and UTC confirmation.
8.  **Preview and publish:** recipient preview, confirm details, bot
    challenge if needed, publish; show recipient link and owner link in
    separate panels.

## Editor toolbar

-   Letter: text, paper, font, ink, signature.
-   Photos: upload, reorder, captions, remove.
-   Sound: recording/upload, preview, delete (P1).
-   Decorate: envelope/package, ribbon, seal, stamps, ornaments.
-   Gifts: virtual coupon/promise/custom note (P1).
-   Delivery: names, schedule, link status.

Desktop: central preview + settings side panel + focused toolbar.
Mobile: single-column wizard and bottom sheet; large touch targets. Do
not create a cramped desktop-only editor.

## Recipient state machine

`loading → invalid/revoked/expired OR locked → ready_to_open → opening → opened`
Errors are separate recoverable states.

**Locked:** sealed package, recipient name, non-sensitive sender display
name (optional), countdown and unlock date. No letter preview, photo
thumbnails, audio title, filenames or media URLs.

**Ready:** "Your delivery is ready" + obvious Open button. Audio off
until user action.

**Opening:** camera moves gently, seal/ribbon responds to tap, package
opens, letter emerges and unfolds. Default total 3--6 seconds; always
provide Skip.

**Opened:** letter first, then photo gallery, audio player, virtual
gifts and closing note. Keep content readable and avoid oversized 3D
scenes.

## Interaction rules

-   Buttons have hover/focus/pressed/disabled/loading states.
-   All actions work with touch and keyboard.
-   Escape closes modal unless it would discard unsaved work.
-   Confirm unsaved changes.
-   Copy link has visible confirmation and fallback.
-   Web Share API only when supported; clipboard fallback always.
-   Countdown uses server time and periodically resynchronizes.
-   Device clock changes never determine release.
-   Reduced-motion uses short fades.
-   WebGL failure falls back to 2D.

## Accessibility and responsive

No hover-only controls; labels on icons; visible focus; semantic
headings; readable letter font; alt text; keyboard navigation; reduced
motion; sufficient contrast. Load 3D on demand and preserve reading
functionality without it.

## Suggested copy

"A little something is on its way." / "Prepared with care." / "This
delivery opens on December 25." / "Your letter is ready." Use inclusive
wording for partners, family, friends and colleagues.
