import { useState } from 'react';
import { ApiError, submitAbuseReport } from '../utils/api';
import { SiteLayout } from '../components/SiteLayout';
import { Link } from '../utils/router';

export function PrivacyPage() {
  return (
    <SiteLayout>
      <article className="mx-auto max-w-[760px] px-5 py-12 sm:px-8">
        <p className="text-xs font-medium text-[#8B1E24]">Privacy &amp; Data Retention</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-[#1C1917] sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-3 text-xs text-[#78716C]">Effective December 2026 · Gift For You</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#57534E]">
          <section>
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">
              1. Minimal data collection
            </h2>
            <p className="mt-2">
              Gift For You does not require registration, recipient email addresses, phone
              numbers, or physical mailing addresses. We store only the display names you enter,
              your letter, attached photos or voice notes, package customization, scheduled unlock
              timestamp, and minimal security metadata (such as request IDs and rate-limit
              counters).
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">
              2. Private media &amp; EXIF stripping
            </h2>
            <p className="mt-2">
              Uploaded images are re-encoded in your browser before upload to remove camera EXIF and
              GPS location metadata wherever feasible. All photos and audio attachments are stored in
              private object storage under opaque random keys with no permanent public URLs, and are
              served only after server-side unlock verification.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">
              3. Server-enforced time lock &amp; honest scope
            </h2>
            <p className="mt-2">
              Every content and media API route compares server UTC time to the scheduled unlock
              timestamp. Before release, private content and media endpoints deny access. Please note
              that a server-side lock controls access through this service only; it cannot prevent a
              sender or anyone holding the private owner link from independently sharing the
              contents.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">
              4. Owner secrets &amp; retention schedule
            </h2>
            <p className="mt-2">
              We store only a keyed cryptographic hash of your 256-bit owner secret, never the raw
              secret. If you lose your owner link, we cannot recover it. Unpublished drafts expire
              automatically after 30 inactive days; published deliveries and Secret Christmas
              Inboxes expire 90 days after their unlock date, at which point records and private
              media objects are purged from active storage. Deleting a delivery removes it from
              active database tables and object storage immediately, though routine provider
              operational backups may take additional time to rotate out.
            </p>
          </section>
        </div>
      </article>
    </SiteLayout>
  );
}

export function TermsPage() {
  return (
    <SiteLayout>
      <article className="mx-auto max-w-[760px] px-5 py-12 sm:px-8">
        <p className="text-xs font-medium text-[#8B1E24]">Terms of Use</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-[#1C1917] sm:text-4xl">
          Terms of Service
        </h1>
        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#57534E]">
          <section>
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">
              1. Acceptable use
            </h2>
            <p className="mt-2">
              Gift For You is designed for personal holiday letters, keepsakes, and warm
              correspondence. You may not use deliveries or Secret Christmas Inboxes for harassment,
              unsolicited spam, malware distribution, impersonation, or unlawful content. SVG, HTML,
              scripts, archives, and executable uploads are blocked automatically.
            </p>
          </section>
          <section>
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">
              2. Your responsibility for links &amp; media rights
            </h2>
            <p className="mt-2">
              You retain ownership of the letters, photographs, and voice recordings you upload, and
              confirm you have the right to share them. Keep your private owner link confidential;
              anyone holding it can edit, revoke, or permanently delete your delivery.
            </p>
          </section>
          <section>
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">
              3. Expiration &amp; moderation
            </h2>
            <p className="mt-2">
              Deliveries are seasonal keepsakes, not permanent archival backups. Keep local copies
              of important letters and photographs. Reported deliveries or inboxes violating these
              terms may be revoked or removed.
            </p>
          </section>
        </div>
      </article>
    </SiteLayout>
  );
}

export function ReportAbusePage() {
  const params = new URLSearchParams(window.location.search);
  const [targetType, setTargetType] = useState<'gift' | 'inbox' | 'contribution'>(
    (params.get('type') as 'gift' | 'inbox' | 'contribution') || 'gift'
  );
  const [targetPublicId, setTargetPublicId] = useState(params.get('id') || '');
  const [reason, setReason] = useState<
    'harassment' | 'spam' | 'illegal_content' | 'impersonation' | 'privacy' | 'other'
  >('harassment');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!targetPublicId.trim()) {
      setError('Please enter the delivery or inbox link/ID you are reporting.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitAbuseReport({
        targetType,
        targetPublicId: targetPublicId.trim(),
        reason,
        details: details.trim(),
      });
      setSubmittedId(res.reportId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SiteLayout>
      <div className="mx-auto max-w-[640px] px-5 py-12 sm:px-8">
        <p className="text-xs font-medium text-[#8B1E24]">Safety &amp; Moderation</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-[#1C1917]">Report abuse</h1>
        <p className="mt-2 text-sm text-[#57534E]">
          If a Christmas delivery or Secret Inbox contains abusive, unlawful, or non-consensual
          content, submit a report below.
        </p>

        {submittedId ? (
          <div className="mt-6 rounded-xl border border-[#1E4635]/25 bg-[#FFFFFF] p-6">
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">Report received</h2>
            <p className="mt-2 text-sm text-[#57534E]">
              Thank you. Your report has been logged with reference ID{' '}
              <span className="font-mono-tabular font-medium text-[#1C1917]">{submittedId}</span>.
            </p>
            <Link to="/" className="mt-4 inline-block text-sm font-medium text-[#8B1E24] underline">
              Return to Gift For You
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="mt-6 space-y-4 rounded-xl border border-[#1C1917]/12 bg-[#FFFFFF] p-6"
          >
            {error && (
              <p role="alert" className="text-xs text-[#9F1239]">
                {error}
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="report-type" className="block text-xs font-semibold text-[#1C1917]">
                  Item type
                </label>
                <select
                  id="report-type"
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value as 'gift' | 'inbox' | 'contribution')}
                  className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-xs"
                >
                  <option value="gift">Christmas Delivery</option>
                  <option value="inbox">Secret Christmas Inbox</option>
                  <option value="contribution">Inbox Contribution</option>
                </select>
              </div>
              <div>
                <label htmlFor="report-reason" className="block text-xs font-semibold text-[#1C1917]">
                  Reason
                </label>
                <select
                  id="report-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value as typeof reason)}
                  className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-xs"
                >
                  <option value="harassment">Harassment or abuse</option>
                  <option value="spam">Spam or scam</option>
                  <option value="privacy">Private information shared without consent</option>
                  <option value="impersonation">Impersonation</option>
                  <option value="illegal_content">Unlawful content</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="report-target" className="block text-xs font-semibold text-[#1C1917]">
                Delivery link or ID *
              </label>
              <input
                id="report-target"
                type="text"
                value={targetPublicId}
                onChange={(e) => setTargetPublicId(e.target.value)}
                placeholder="Paste URL or public ID"
                className="font-mono-tabular mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label htmlFor="report-details" className="block text-xs font-semibold text-[#1C1917]">
                Additional context (optional)
              </label>
              <textarea
                id="report-details"
                rows={4}
                maxLength={1000}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] p-3 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#8B1E24] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#70161B] disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit abuse report'}
            </button>
          </form>
        )}
      </div>
    </SiteLayout>
  );
}

export function NotFoundPage() {
  return (
    <SiteLayout>
      <div className="mx-auto flex min-h-[65vh] max-w-lg flex-col items-center justify-center px-6 text-center">
        <p className="font-mono-tabular text-xs text-[#8B1E24]">404 · Return to Sender</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-[#1C1917]">
          This postal route does not exist
        </h1>
        <p className="mt-3 text-sm text-[#57534E]">
          The page you are looking for could not be found. Check your link or head back to the post
          desk.
        </p>
        <div className="mt-6 flex gap-3">
          <Link
            to="/"
            className="rounded-lg bg-[#8B1E24] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#70161B]"
          >
            Back to Gift For You
          </Link>
          <Link
            to="/create"
            className="rounded-lg border border-[#1C1917]/20 bg-[#FFFFFF] px-5 py-2.5 text-sm font-medium text-[#1C1917]"
          >
            Create delivery
          </Link>
        </div>
      </div>
    </SiteLayout>
  );
}
