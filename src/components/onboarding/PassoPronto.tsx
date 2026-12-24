import { BarChart3, ChevronRight, Clock, Mail, MessageCircle, Upload, Users, Zap, type TipoIcone } from "@/components/icones";
import { proximosPassos, type PerfilDaEmpresa, type ProximoPasso } from "@/lib/perfil-da-empresa";
import { BotaoDeSeguir, Rodape } from "./Rodape";

const PASSOS: Record<ProximoPasso, { rotulo: string; porque: string; icone: TipoIcone; para: string }> = {
  importar: { rotulo: "Trazer seus contatos", porque: "Importe uma planilha, inclusive a de outro CRM.", icone: Upload, para: "/settings/integrations?aba=import-export" },
  whatsapp: { rotulo: "Conectar o WhatsApp", porque: "A equipe toda responde pelo mesmo número.", icone: MessageCircle, para: "/settings/integrations" },
  resposta: { rotulo: "Montar uma resposta automática", porque: "Ninguém fica esperando, nem fora do horário.", icone: Zap, para: "/atendimento/fluxo" },
  lembretes: { rotulo: "Ligar os lembretes", porque: "O CRM avisa quando um negócio para.", icone: Clock, para: "/settings?aba=automacoes" },
  meta: { rotulo: "Definir a meta do mês", porque: "Veja no Início quanto já vendeu e quanto falta.", icone: BarChart3, para: "/dashboard" },
  email: { rotulo: "Conectar o e-mail", porque: "As conversas aparecem na ficha de cada cliente.", icone: Mail, para: "/settings/email" },
  equipe: { rotulo: "Convidar a equipe", porque: "Cada pessoa com o próprio acesso.", icone: Users, para: "/team" },
};

/** O que fazer agora, escolhido pelas respostas. O primeiro é o que mais pesa. */
export function PassoPronto({ perfil, aoSair }: { perfil: PerfilDaEmpresa; aoSair: (para: string) => void }) {
  return (
    <div className="flex flex-1 flex-col">
      <ol className="space-y-3">
        {proximosPassos(perfil).map((id, i) => {
          const { rotulo, porque, icone: Icone, para } = PASSOS[id];
          return (
            <li key={id} className="duration-300 animate-in fade-in-0 slide-in-from-bottom-3 [animation-fill-mode:backwards] motion-reduce:animate-none" style={{ animationDelay: `${120 + i * 70}ms` }}>
              <button type="button" onClick={() => aoSair(para)}
                className="group flex w-full items-center gap-4 rounded-xl border border-border bg-card p-4 text-left transition-[border-color,box-shadow] hover:border-primary/50 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5">
                <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-accent text-primary"><Icone className="h-6 w-6" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold">{rotulo}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{porque}</span>
                </span>
                <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </button>
            </li>
          );
        })}
      </ol>
      <Rodape><BotaoDeSeguir ocupado={false} rotulo="Ir para o Início" enquanto="" onClick={() => aoSair("/dashboard")} /></Rodape>
    </div>
  );
}
