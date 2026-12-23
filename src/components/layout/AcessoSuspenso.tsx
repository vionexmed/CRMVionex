import { ShieldOff } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { LINK_DE_AJUDA } from "./navegacao";

/** No lugar do CRM inteiro, quando o dono da plataforma bloqueou a empresa. */
export function AcessoSuspenso({ recado }: { recado: string | null }) {
  const { signOut } = useAuth();
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-background p-6">
      <div role="alert" className="w-full max-w-md rounded-lg bg-card p-8 text-center shadow-card">
        <ShieldOff aria-hidden="true" className="mx-auto h-8 w-8 text-muted-foreground" />
        <h1 className="vx-titulo-tela mt-4">Acesso suspenso</h1>
        <p className="mt-2 whitespace-pre-line break-words text-sm">{recado ?? "O acesso da sua empresa está suspenso. Fale com a gente para voltar a usar."}</p>
        <p className="mt-2 text-sm text-muted-foreground">Os dados da empresa continuam guardados.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button asChild><a href={LINK_DE_AJUDA}>Falar com o suporte</a></Button>
          <Button variant="outline" onClick={() => void signOut()}>Sair</Button>
        </div>
      </div>
    </main>
  );
}
