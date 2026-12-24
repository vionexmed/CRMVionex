import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Itens, PaginaDeTexto, Trecho } from "@/components/legal/PaginaDeTexto";
import { Button } from "@/components/ui/button";
import { escolhaDaMedicao, escolherMedicao } from "@/lib/medicao";
import { EMAIL_DE_SUPORTE, PLATAFORMA } from "@/lib/plataforma";

const POLITICA_DO_GOOGLE = "https://developers.google.com/terms/api-services-user-data-policy";
const Fora = ({ para, children }: { para: string; children: string }) => <a href={para} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{children}</a>;
const Email = () => <a href={`mailto:${EMAIL_DE_SUPORTE}`} className="text-primary hover:underline">{EMAIL_DE_SUPORTE}</a>;

function MudarEscolha() {
  const [escolha, setEscolha] = useState(escolhaDaMedicao);
  if (!escolha) return null;
  const outra = escolha === "sim" ? "nao" : "sim";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p>{escolha === "sim" ? "Você aceitou os cookies de anúncio." : "Você não usa cookies de anúncio."}</p>
      <Button variant="outline" size="sm" onClick={() => { escolherMedicao(outra); setEscolha(escolhaDaMedicao()); }}>{escolha === "sim" ? "Deixar de aceitar" : "Aceitar"}</Button>
    </div>
  );
}

/** Pública: o Google e a Meta abrem esta página antes de liberar a conexão com as contas dos clientes. */
export default function Privacidade() {
  const { hash } = useLocation();
  // A página é carregada depois do endereço: o navegador já desistiu de procurar o trecho.
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash]);
  return (
    <PaginaDeTexto titulo="Política de privacidade" desde="23 de dezembro de 2026">
      <Trecho titulo="Quem cuida dos dados">
        <p>A {PLATAFORMA} cuida dos dados de quem cria uma conta no CRM. Já os contatos e as conversas que uma empresa coloca no CRM são dela: nós só os guardamos e tratamos seguindo o que ela decide. Se você é cliente de uma empresa que usa o CRM, fale primeiro com ela.</p>
      </Trecho>
      <Trecho titulo="O que guardamos">
        <Itens itens={[
          <><strong>Da sua conta:</strong> nome, e-mail, empresa, papel na equipe e a senha, protegida de forma que nem nós a vemos.</>,
          <><strong>Da sua empresa:</strong> o que você contar ao entrar (ramo, tamanho da equipe, WhatsApp e como trabalha), contatos, negócios, tarefas, orçamentos, produtos e o que mais a equipe cadastrar.</>,
          <><strong>Das contas que você conectar:</strong> mensagens do WhatsApp e do Instagram, e-mails do Gmail e gravações de ligação.</>,
          <><strong>Do uso:</strong> quando você entrou, de qual aparelho, e erros do sistema.</>,
          <><strong>De como nos achou:</strong> o anúncio, a campanha ou o site que trouxe você.</>,
        ]} />
      </Trecho>
      <Trecho titulo="Para que usamos">
        <Itens itens={[
          "Fazer o CRM funcionar: mostrar, organizar, buscar e enviar o que você pedir.",
          "Proteger a conta e dar suporte quando você pede ajuda.",
          "Cobrar pelo plano contratado e cumprir obrigações da lei.",
          "Saber quais anúncios trazem clientes.",
        ]} />
        <p>Não vendemos dados. Não usamos o conteúdo dos seus contatos e conversas para fazer anúncio.</p>
      </Trecho>
      <Trecho id="google" titulo="Dados da sua conta do Google">
        <p>Se você conectar o Gmail, o CRM lê e envia e-mails por ele para mostrar as conversas na ficha de cada contato e para enviar o que você escrever. Você pode desconectar quando quiser, em Configurações, ou na página de segurança da sua conta do Google.</p>
        <p>O uso e a transferência, para qualquer outro aplicativo, das informações recebidas das APIs do Google seguem a <Fora para={POLITICA_DO_GOOGLE}>Política de dados do usuário dos serviços de API do Google</Fora>, incluindo os requisitos de uso limitado. Esses dados não são usados em anúncios nem para treinar modelos de inteligência artificial. Ninguém da nossa equipe os lê, a não ser com a sua autorização, por segurança ou por obrigação da lei.</p>
      </Trecho>
      <Trecho id="meta" titulo="Dados do WhatsApp e do Instagram">
        <p>Ao conectar essas contas, recebemos as mensagens, o nome e a foto de quem fala com a sua empresa, e os comentários nas suas publicações. Servem só para mostrar as conversas à sua equipe e para responder, à mão ou pelos fluxos que você montar.</p>
      </Trecho>
      <Trecho titulo="Com quem compartilhamos">
        <p>Só com quem ajuda a fazer o serviço funcionar, e só o necessário:</p>
        <Itens itens={[
          "Supabase, onde ficam o banco de dados e os arquivos.",
          "Cloudflare e Vercel, que entregam o site.",
          "Google e Meta, quando você conecta as suas contas neles.",
          "Twilio e Deepgram, quando a sua empresa liga pelo CRM.",
          "Anthropic, quando a inteligência artificial está ligada para a sua empresa. Ela recebe só o trecho necessário para responder ao que foi pedido.",
          "Sistemas que a sua empresa ligar ao CRM, como o Slack.",
          "Autoridades, quando a lei obriga.",
        ]} />
        <p>Alguns desses serviços ficam fora do Brasil. Nesses casos seguimos as regras da Lei Geral de Proteção de Dados para o envio.</p>
      </Trecho>
      <Trecho titulo="Como protegemos">
        <p>Cada empresa só enxerga os próprios dados, e essa separação é feita no próprio banco. A comunicação é criptografada, as chaves de acesso ficam fora do navegador, e as ações importantes ficam registradas. Se houver um incidente que traga risco para você, avisaremos.</p>
      </Trecho>
      <Trecho id="exclusao" titulo="Por quanto tempo, e como apagar">
        <p>Guardamos os dados enquanto a conta existir. Para apagar tudo, escreva para <Email /> do e-mail da sua conta, com o assunto “Apagar meus dados”. Respondemos em até 15 dias e apagamos em até 30, inclusive o que veio do Google, do WhatsApp e do Instagram. Fica só o que a lei manda guardar.</p>
        <p>Para apagar só o que veio de uma conta conectada, desconecte-a em Configurações, em Conexões, e peça pelo mesmo e-mail.</p>
      </Trecho>
      <Trecho titulo="Seus direitos">
        <p>Você pode pedir para ver, corrigir, levar para outro serviço ou apagar os seus dados, saber com quem foram compartilhados e retirar uma autorização. É só escrever para <Email />. Se a resposta não resolver, você pode procurar a Autoridade Nacional de Proteção de Dados.</p>
      </Trecho>
      <Trecho id="cookies" titulo="Cookies">
        <p>O CRM guarda no seu aparelho o que precisa para manter você conectado e lembrar as suas preferências. Nas páginas de antes do login, e só se você aceitar, usamos também cookies da Meta e do Google para saber quais anúncios funcionam. Dentro do CRM eles nunca são usados.</p>
        <MudarEscolha />
      </Trecho>
      <Trecho titulo="Mudanças">
        <p>Se esta política mudar de forma importante, avisaremos por e-mail ou dentro do CRM antes de valer.</p>
      </Trecho>
    </PaginaDeTexto>
  );
}
