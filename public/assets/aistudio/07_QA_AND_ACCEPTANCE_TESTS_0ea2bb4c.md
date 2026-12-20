# 07 --- QA and Acceptance Tests

## Creation

-   [ ] Valid gift creates successfully.
-   [ ] Missing names and invalid dates rejected.
-   [ ] Server enforces letter length.
-   [ ] Retry with same idempotency key does not duplicate gift.
-   [ ] Recipient and owner links are separate.
-   [ ] Owner secret shown once only.

## Owner access

-   [ ] Correct secret opens management.
-   [ ] Incorrect secret fails.
-   [ ] Recipient URL cannot perform owner actions.
-   [ ] Owner can edit, revoke and delete.
-   [ ] Deleted gift cannot be restored by guessing public URL.

## Time lock

-   [ ] Gift locked before configured UTC timestamp.
-   [ ] Unlocks at exact configured timestamp.
-   [ ] Moving device clock forward does not unlock.
-   [ ] Moving device clock backward does not override server state.
-   [ ] Direct content API before unlock returns 423.
-   [ ] Direct media API before unlock denies access.
-   [ ] Revoked/expired/deleted gifts never release content.

## Uploads

-   [ ] Valid image uploads.
-   [ ] Oversized image rejected.
-   [ ] Invalid MIME/signature rejected.
-   [ ] SVG, HTML and executable rejected.
-   [ ] Expired upload URL cannot be reused.
-   [ ] Cross-gift media ID denied.
-   [ ] Reorder/caption persist.
-   [ ] Deleting media removes R2 object.

## Security

-   [ ] No owner secret or Worker secret in client bundle.
-   [ ] Locked response contains no private letter/media data.
-   [ ] No permanent public R2 URL for private media.
-   [ ] Parameterized SQL only.
-   [ ] User text rendered as text, not HTML.
-   [ ] CORS rejects unapproved origins.
-   [ ] Cookie mutations protected against CSRF.
-   [ ] Rate limits work.
-   [ ] Logs omit request bodies, cookies and signed URLs.
-   [ ] Errors reveal no stack traces or secrets.

## UX/accessibility

-   [ ] New user can create text-only gift without help.
-   [ ] Recipient understands locked state.
-   [ ] Countdown shows correct timezone.
-   [ ] Opening animation can be skipped.
-   [ ] Letter works without WebGL.
-   [ ] Audio requires explicit play.
-   [ ] Copy/share feedback is clear.
-   [ ] Owner link is clearly private.
-   [ ] Unsaved edits are not silently discarded.
-   [ ] Touch, keyboard, focus and reduced-motion work.

## Device matrix

Chrome/Edge/Firefox desktop; Safari iOS if available; Chrome Android;
one lower/mid-range Android; WebGL disabled; reduced-motion enabled.

## Release gate

Do not launch until time-lock bypass tests pass, owner/recipient
permissions are separated, private media is protected,
deletion/expiration verified, privacy policy published, mobile and 2D
fallback tested, monitoring/spending controls configured and a D1
backup/export plan documented.
