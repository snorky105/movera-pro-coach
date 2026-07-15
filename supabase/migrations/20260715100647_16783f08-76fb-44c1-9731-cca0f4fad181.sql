
CREATE TABLE public.athlete_daily_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES public.athletes(id) ON DELETE CASCADE,
  coach_id uuid NOT NULL,
  log_date date NOT NULL,
  trained boolean NOT NULL DEFAULT false,
  volume_kg numeric,
  session_result text,
  sleep_hours numeric,
  steps integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (athlete_id, log_date)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.athlete_daily_logs TO authenticated;
GRANT ALL ON public.athlete_daily_logs TO service_role;

ALTER TABLE public.athlete_daily_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Coaches manage own athlete logs"
ON public.athlete_daily_logs
FOR ALL
TO authenticated
USING (auth.uid() = coach_id)
WITH CHECK (auth.uid() = coach_id);

CREATE TRIGGER trg_athlete_daily_logs_updated_at
BEFORE UPDATE ON public.athlete_daily_logs
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_athlete_daily_logs_athlete_date ON public.athlete_daily_logs(athlete_id, log_date);
