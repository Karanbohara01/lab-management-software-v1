-- V193: Ensure IVF permission rows have valid non-zero audit timestamps on fresh installs.
UPDATE permission
SET created_at = UTC_TIMESTAMP(6),
    updated_at = UTC_TIMESTAMP(6),
    version = COALESCE(version, 0),
    created_by = COALESCE(created_by, 'system'),
    updated_by = COALESCE(updated_by, 'system')
WHERE name LIKE 'IVF_%'
  AND (created_at IS NULL OR created_at = '0000-00-00 00:00:00' OR updated_at IS NULL OR updated_at = '0000-00-00 00:00:00');
