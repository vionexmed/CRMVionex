-- `process-sequences` tira da sequência quem se descadastrou gravando `cancelled`, e a
-- regra da coluna não conhecia esse valor: o banco recusava, a inscrição continuava ativa e
-- voltava para a fila a cada 10 minutos, ocupando a vez das outras (são 50 por rodada).
ALTER TABLE public.email_sequence_enrollments DROP CONSTRAINT IF EXISTS email_sequence_enrollments_status_check;
ALTER TABLE public.email_sequence_enrollments ADD CONSTRAINT email_sequence_enrollments_status_check
  CHECK (status = ANY (ARRAY['active', 'paused', 'completed', 'replied', 'bounced', 'cancelled']));
