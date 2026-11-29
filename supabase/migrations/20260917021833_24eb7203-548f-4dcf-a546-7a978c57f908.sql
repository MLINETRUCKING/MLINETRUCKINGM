UPDATE public.records
SET data = jsonb_set(data, '{company,name}', '"M-LINE LINK OPERATION"'::jsonb), updated_at = now()
WHERE kind = 'settings' AND data->'company'->>'name' = 'M-LINE LINKE LLC';