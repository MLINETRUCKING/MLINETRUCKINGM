ALTER TABLE public.records REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.records;