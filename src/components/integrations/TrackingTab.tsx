import { BlocoDeCodigo } from "@/components/integrations/BlocoDeCodigo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { enderecoPublico } from "@/lib/endereco-publico";

export function TrackingTab({ orgId }: { orgId: string | null }) {
  const endereco = enderecoPublico("tracking");
  const codigo = `<!-- Rastreamento do site -->
<script>
(function() {
  var ORG_ID = "${orgId || "SEU_ORG_ID"}";
  var ENDPOINT = "${endereco}";
  var vid = localStorage.getItem("crm_vid") || localStorage.getItem("vionex_vid") || localStorage.getItem("fc_vid") || (function() {
    var id = "v_" + Math.random().toString(36).substr(2, 12) + Date.now().toString(36);
    localStorage.setItem("crm_vid", id);
    return id;
  })();

  function track(eventType, extra) {
    var payload = {
      org_id: ORG_ID,
      visitor_id: vid,
      event_type: eventType || "pageview",
      page_url: location.href,
      page_title: document.title,
      referrer: document.referrer,
      metadata: extra || {}
    };
    navigator.sendBeacon(ENDPOINT, JSON.stringify(payload));
  }

  track("pageview");

  // Sites que trocam de página sem recarregar
  var oldPush = history.pushState;
  history.pushState = function() {
    oldPush.apply(this, arguments);
    setTimeout(function() { track("pageview"); }, 100);
  };

  window.CRM = {
    track: track,
    identify: function(email) {
      vid = email;
      localStorage.setItem("crm_vid", email);
      track("identify", { email: email });
    }
  };
})();
</script>`;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Código do site</CardTitle>
          <CardDescription>Cole antes de <code className="font-mono text-xs">&lt;/head&gt;</code> em todas as páginas.</CardDescription>
        </CardHeader>
        <CardContent><BlocoDeCodigo codigo={codigo} oQue="Código de rastreamento" /></CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>O que ele registra</CardTitle>
          <CardDescription>Cada registro soma na pontuação do lead.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="divide-y divide-border">
            {[
              { nome: "Página vista", como: "Automático, em cada página", pontos: 1 },
              { nome: "Identificação", como: 'CRM.identify("email@exemplo.com"), depois de um formulário', pontos: 5 },
              { nome: "Evento próprio", como: 'CRM.track("pediu_demonstracao")', pontos: 10 },
            ].map((e) => (
              <div key={e.nome} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <dt className="text-sm font-semibold">{e.nome}</dt>
                  <dd className="break-words text-xs text-muted-foreground">{e.como}</dd>
                </div>
                <dd className="shrink-0 text-sm tabular-nums">+{e.pontos} {e.pontos === 1 ? "ponto" : "pontos"}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </>
  );
}
