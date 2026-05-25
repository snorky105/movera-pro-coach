CREATE TABLE public.athletes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  coach_id UUID NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  goal TEXT,
  program TEXT,
  status TEXT NOT NULL DEFAULT 'Attivo',
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.athletes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Coaches can view own athletes"
ON public.athletes FOR SELECT
TO authenticated
USING (auth.uid() = coach_id);

CREATE POLICY "Coaches can insert own athletes"
ON public.athletes FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = coach_id);

CREATE POLICY "Coaches can update own athletes"
ON public.athletes FOR UPDATE
TO authenticated
USING (auth.uid() = coach_id)
WITH CHECK (auth.uid() = coach_id);

CREATE POLICY "Coaches can delete own athletes"
ON public.athletes FOR DELETE
TO authenticated
USING (auth.uid() = coach_id);

CREATE TRIGGER athletes_set_updated_at
BEFORE UPDATE ON public.athletes
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_athletes_coach ON public.athletes(coach_id);