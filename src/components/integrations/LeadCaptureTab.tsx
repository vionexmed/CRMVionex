import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useChavesDeApi } from "@/components/integrations/ApiKeysTab";
import { BlocoDeCodigo, LinhaParaCopiar } from "@/components/integrations/BlocoDeCodigo";
import { AbasSegmentadas, BarraDeMensagem } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { enderecoPublico } from "@/lib/endereco-publico";

/** O que o endereço aceita. Espelha `supabase/functions/lead-capture`. */
const CAMPOS = [
  { nome: "name", desc: "Nome completo. Obrigatório, ou então first_name e last_name separados" },
  { nome: "email", desc: "E-mail" },
  { nome: "phone", desc: "Telefone" },
  { nome: "company", desc: "Empresa. Usa a que já existe com esse nome ou cria uma" },
  { nome: "source", desc: "Origem do lead, como landing_page" },
  { nome: "notes", desc: "Mensagem ou observação" },
  { nome: "pipeline_id", desc: "Código do funil. Com ele, o lead já entra com um negócio aberto" },
  { nome: "deal_name", desc: "Título do negócio. Sem ele, fica “Lead: Nome”" },
  { nome: "deal_value", desc: "Valor do negócio, em número" },
  { nome: "tags", desc: "Lista de etiquetas do contato" },
  { nome: "utm_source, utm_medium, utm_campaign, utm_content, utm_term", desc: "De qual anúncio veio. Alimenta o relatório de Marketing" },
  { nome: "custom_fields", desc: "Outros dados, guardados na ficha" },
];

const EXEMPLOS = [
  { valor: "html", rotulo: "Página pronta" },
  { valor: "fetch", rotulo: "JavaScript" },
  { valor: "pipeline", rotulo: "Lead com negócio" },
  { valor: "php", rotulo: "PHP" },
  { valor: "curl", rotulo: "cURL" },
] as const;
type Exemplo = (typeof EXEMPLOS)[number]["valor"];

export function LeadCaptureTab({ orgId }: { orgId: string | null }) {
  const [exemplo, setExemplo] = useState<Exemplo>("html");
  const { data: chaves, isSuccess, isPending } = useChavesDeApi(orgId);
  const { data: funis = [] } = useQuery({
    queryKey: ["pipelines", orgId, "codigos"],
    enabled: !!orgId,
    queryFn: async () => (await supabase.from("pipelines").select("id, name").eq("org_id", orgId!).order("created_at").throwOnError()).data ?? [],
  });

  const endpoint = enderecoPublico("lead-capture");
  const semChave = isSuccess && !chaves.some((k) => k.is_active && k.escopo === "formulario");
  // Só o começo da chave é guardado, então o exemplo nunca sai completo: a pessoa cola a dela.
  const keyPlaceholder = "vx_SUA_CHAVE";

  const curlExample = `curl -X POST "${endpoint}" \\
  -H "X-Api-Key: ${keyPlaceholder}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "João Silva",
    "email": "joao@email.com",
    "phone": "(11) 99999-9999",
    "source": "landing_page",
    "utm_source": "google",
    "utm_campaign": "campanha-maio"
  }'`;

  const fetchExample = `// Cole no seu site ou landing page
fetch("${endpoint}", {
  method: "POST",
  headers: {
    "X-Api-Key": "${keyPlaceholder}",
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    name: document.getElementById("nome").value,
    email: document.getElementById("email").value,
    phone: document.getElementById("telefone").value,
    source: "minha-landing-page",
    utm_source: new URLSearchParams(location.search).get("utm_source") || "",
    utm_campaign: new URLSearchParams(location.search).get("utm_campaign") || ""
  })
})
.then(r => r.json())
.then(data => {
  if (data.success) {
    // Redirecionar ou mostrar mensagem de sucesso
    window.location.href = "/obrigado";
  }
});`;

  const htmlFormExample = `<!DOCTYPE html>
<html>
<head><title>Formulário de Lead</title></head>
<body>
  <form id="lead-form">
    <input id="nome" placeholder="Seu nome" required />
    <input id="email" type="email" placeholder="Seu e-mail" required />
    <input id="telefone" placeholder="Seu telefone" />
    <button type="submit">Quero saber mais</button>
  </form>

  <script>
    document.getElementById("lead-form").addEventListener("submit", async function(e) {
      e.preventDefault();
      const res = await fetch("${endpoint}", {
        method: "POST",
        headers: {
          "X-Api-Key": "${keyPlaceholder}",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name: document.getElementById("nome").value,
          email: document.getElementById("email").value,
          phone: document.getElementById("telefone").value,
          source: "landing_page"
        })
      });
      const data = await res.json();
      if (data.success) alert("Recebemos o seu contato!");
    });
  </script>
</body>
</html>`;

  const phpExample = `<?php
$apiKey = "${keyPlaceholder}";
$endpoint = "${endpoint}";

$data = [
  "name"     => $_POST["nome"],
  "email"    => $_POST["email"],
  "phone"    => $_POST["telefone"],
  "source"   => "site-php",
  "utm_source"   => $_GET["utm_source"] ?? "",
  "utm_campaign" => $_GET["utm_campaign"] ?? "",
];

$ch = curl_init($endpoint);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
curl_setopt($ch, CURLOPT_HTTPHEADER, [
  "X-Api-Key: $apiKey",
  "Content-Type: application/json"
]);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
$response = json_decode(curl_exec($ch), true);
curl_close($ch);

if ($response["success"]) {
  header("Location: /obrigado.php");
}
?>`;

  const withPipelineExample = `// Criar lead E negócio ao mesmo tempo
fetch("${endpoint}", {
  method: "POST",
  headers: { "X-Api-Key": "${keyPlaceholder}", "Content-Type": "application/json" },
  body: JSON.stringify({
    name: "Maria Souza",
    email: "maria@empresa.com",
    company: "Empresa XYZ",
    source: "webinar",
    pipeline_id: "${funis[0]?.id || "CODIGO_DO_FUNIL"}",
    deal_name: "Lead do Webinar - Maria Souza",
    deal_value: 0,
    tags: ["webinar", "interesse-alto"],
    utm_source: "email",
    utm_campaign: "webinar-maio"
  })
});`;

  const codigos: Record<Exemplo, string> = { html: htmlFormExample, fetch: fetchExample, pipeline: withPipelineExample, php: phpExample, curl: curlExample };

  return (
    <>
      {isPending && !!orgId && <Skeleton className="h-control w-full" />}
      {semChave && (
        <BarraDeMensagem tom="atencao" acao={<Button asChild variant="ghost" size="sm"><Link to="/settings/integrations?aba=api">Gerar chave</Link></Button>}>
          O formulário precisa de uma chave do tipo “Formulário do site”, e ainda não há nenhuma ativa.
        </BarraDeMensagem>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Endereço do formulário</CardTitle>
          <CardDescription>O site manda os dados para cá e o contato aparece em Contatos na hora.</CardDescription>
        </CardHeader>
        <CardContent><LinhaParaCopiar texto={endpoint} oQue="Endereço do formulário" /></CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Código para o site</CardTitle>
          <CardDescription>Troque <code className="font-mono text-xs">{keyPlaceholder}</code> pela sua chave do tipo “Formulário do site”.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto"><AbasSegmentadas rotulo="Exemplo" valor={exemplo} onChange={(v) => setExemplo(v as Exemplo)} abas={EXEMPLOS.map((e) => ({ ...e }))} /></div>
          <BlocoDeCodigo key={exemplo} codigo={codigos[exemplo]} oQue={`Exemplo: ${EXEMPLOS.find((e) => e.valor === exemplo)?.rotulo}`} />
        </CardContent>
      </Card>

      {funis.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Códigos dos funis</CardTitle>
            <CardDescription>Para o lead já entrar com um negócio, mande um destes em <code className="font-mono text-xs">pipeline_id</code>.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {funis.map((f) => (
              <div key={f.id} className="space-y-1">
                <p className="text-sm">{f.name}</p>
                <LinhaParaCopiar texto={f.id} oQue={`Código do funil ${f.name}`} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Campos aceitos</CardTitle></CardHeader>
        <CardContent className="vx-rente p-0">
          <div className="vx-table">
            <Table>
              <TableHeader><TableRow><TableHead>Campo</TableHead><TableHead>O que é</TableHead></TableRow></TableHeader>
              <TableBody>
                {CAMPOS.map((c) => (
                  <TableRow key={c.nome}>
                    <TableCell className="max-w-48 whitespace-normal font-mono text-xs">{c.nome}</TableCell>
                    <TableCell className="whitespace-normal">{c.desc}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
