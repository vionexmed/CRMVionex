-- Imagens, vídeos, áudios e documentos que o fluxo automático manda.
--
-- Fechado: cada empresa só alcança a própria pasta (`<org_id>/<uuid>.<ext>`), e só quem administra
-- mexe nela. O servidor gera um endereço de uma hora na hora de enviar.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('fluxo', 'fluxo', false, 16777216, ARRAY[
  'image/jpeg', 'image/png', 'video/mp4', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'application/pdf', 'text/plain', 'text/csv',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS fluxo_leitura ON storage.objects;
CREATE POLICY fluxo_leitura ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'fluxo' AND (storage.foldername(name))[1] = (SELECT public.empresa_que_administro())::text);
DROP POLICY IF EXISTS fluxo_envio ON storage.objects;
CREATE POLICY fluxo_envio ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'fluxo' AND (storage.foldername(name))[1] = (SELECT public.empresa_que_administro())::text);
