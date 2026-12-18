ALTER TABLE public.scan_logs
  ADD COLUMN is_offline BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN client_timestamp TIMESTAMPTZ,
  ADD COLUMN idempotency_key UUID,
  ADD COLUMN is_suspicious BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX scan_logs_idempotency_key_unique
  ON public.scan_logs (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

COMMENT ON COLUMN public.scan_logs.is_offline IS
  'True when the scan was captured offline and later synchronized.';
COMMENT ON COLUMN public.scan_logs.client_timestamp IS
  'Client scan time corrected by the last server clock offset.';
COMMENT ON COLUMN public.scan_logs.idempotency_key IS
  'Unique key used to prevent repeated offline batch scans.';
COMMENT ON COLUMN public.scan_logs.is_suspicious IS
  'True when an offline scan timestamp is outside the accepted synchronization window.';
