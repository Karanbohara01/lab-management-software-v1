-- ---------------------------------------------------------------------------
-- V119  Patient portal links expire.
--
--      V69 gave every patient a durable, unguessable portal token (the token IS
--      the credential — there is no patient login). Durable turned out to mean
--      perpetual: a link copied into a WhatsApp thread or a printed slip two
--      years ago still opened the patient's complete report and invoice
--      history, with no way for the clinic to invalidate it short of a manual
--      UPDATE. This adds an expiry alongside the token. PatientPortalService
--      stamps now + 90 days whenever staff fetch the link (re-fetching slides
--      the window forward WITHOUT changing the token, so a link already shared
--      keeps working while the patient is still being seen), rejects an expired
--      token as not found, and offers an explicit rotate for the "I sent this
--      to the wrong number" case.
--
--      Tokens issued before this migration carry no expiry; they are
--      back-filled to the same 90-day window from the moment of migration
--      rather than left NULL, because the service treats a token without an
--      expiry as expired (a NULL must never mean "forever").
-- ---------------------------------------------------------------------------

ALTER TABLE patient
    ADD COLUMN portal_token_expires_at DATETIME(6) NULL AFTER portal_token;

UPDATE patient
   SET portal_token_expires_at = DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 90 DAY)
 WHERE portal_token IS NOT NULL
   AND portal_token_expires_at IS NULL;
