ALTER TABLE public.organisations
  ADD COLUMN IF NOT EXISTS ckl_verified boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_organisations_ckl_verified
  ON public.organisations (ckl_verified);
