-- Os dois buckets públicos (`produtos`, `email-logos`) não tinham `file_size_limit` nem
-- `allowed_mime_types`. A tela só manda imagem pequena (`LogoUploadField` recusa acima de 2 MB
-- e manda `accept="image/*"`), mas isso é checado no NAVEGADOR: quem chama a API de Storage
-- direto, com qualquer `contentType`, sobe o que quiser -- um arquivo enorme (custo de
-- armazenamento) ou um `.html`/`.svg` com `<script>`, servido depois pelo endereço público do
-- bucket com o tipo que a pessoa mandou. Acrescenta no banco a mesma trava que o bucket `fluxo`
-- já tinha: só imagem, até 8 MB (acima da folga que a tela usa, para nunca recusar upload
-- legítimo).
UPDATE storage.buckets
   SET file_size_limit = 8388608,
       allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
 WHERE id IN ('produtos', 'email-logos');
