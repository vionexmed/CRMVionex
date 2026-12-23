import { Link } from "react-router-dom";
import { Itens, PaginaDeTexto, Trecho } from "@/components/legal/PaginaDeTexto";
import { EMAIL_DE_SUPORTE, PLATAFORMA } from "@/lib/plataforma";

export default function Termos() {
  return (
    <PaginaDeTexto titulo="Termos de uso" desde="23 de dezembro de 2026">
      <Trecho titulo="O serviço">
        <p>O CRM da {PLATAFORMA} reúne contatos, conversas, vendas, orçamentos e tarefas de uma empresa. Ao criar uma conta, você aceita estes termos em seu nome e em nome da empresa que representa.</p>
      </Trecho>
      <Trecho titulo="A sua conta">
        <Itens itens={[
          "Você precisa ter 18 anos ou mais e informar dados verdadeiros.",
          "A senha é pessoal. O que for feito com a sua conta é de sua responsabilidade.",
          "Quem cria a empresa no CRM é o proprietário dela: convida, muda o papel e remove as outras pessoas.",
        ]} />
      </Trecho>
      <Trecho titulo="Os dados são da sua empresa">
        <p>Contatos, conversas, arquivos e negócios que a sua empresa coloca no CRM continuam sendo dela. Usamos esses dados só para fazer o serviço funcionar. Como cuidamos deles está na <Link to="/privacidade" className="text-primary hover:underline">Política de privacidade</Link>.</p>
      </Trecho>
      <Trecho titulo="O que não pode">
        <Itens itens={[
          "Mandar mensagem para quem não autorizou o contato, ou continuar mandando para quem pediu para parar.",
          "Usar o CRM para golpe, conteúdo ilegal ou para se passar por outra pessoa ou empresa.",
          "Tentar entrar em dados de outra empresa, derrubar o serviço ou copiar o sistema.",
          "Descumprir as regras do WhatsApp, do Instagram, do Google e das outras contas que você conectar.",
        ]} />
      </Trecho>
      <Trecho titulo="Contas conectadas">
        <p>WhatsApp, Instagram, Gmail, telefonia e os outros serviços conectados são de terceiros, com regras e preços próprios. Eles podem mudar, limitar ou suspender a sua conta neles, e isso não depende de nós.</p>
      </Trecho>
      <Trecho titulo="Inteligência artificial">
        <p>Os recursos de IA existem nos planos que os incluem. As respostas são geradas por computador e podem errar: confira antes de usar em uma decisão importante. Você é quem responde pelo que envia aos seus clientes.</p>
      </Trecho>
      <Trecho titulo="Preço e pagamento">
        <p>Valem o plano, o preço e a forma de pagamento combinados na contratação. Mudança de preço é avisada com pelo menos 30 dias. Com o pagamento em atraso, o acesso pode ser suspenso, sem que os dados sejam apagados.</p>
      </Trecho>
      <Trecho titulo="Suspensão e cancelamento">
        <p>Você pode cancelar quando quiser, escrevendo para {EMAIL_DE_SUPORTE}. Antes de sair, exporte os seus contatos em Configurações. Podemos suspender uma conta que descumpra estes termos ou que coloque outras em risco, avisando o motivo.</p>
      </Trecho>
      <Trecho titulo="Disponibilidade e responsabilidade">
        <p>Trabalhamos para o CRM ficar sempre no ar, mas pode haver manutenção e falha, nossa ou de terceiros. Na medida permitida pela lei, a nossa responsabilidade fica limitada ao valor pago nos 12 meses anteriores ao problema. Nada aqui retira direitos que a lei garante ao consumidor.</p>
      </Trecho>
      <Trecho titulo="Mudanças e lei aplicável">
        <p>Se estes termos mudarem de forma importante, avisaremos por e-mail ou dentro do CRM antes de valer. Vale a lei brasileira.</p>
      </Trecho>
    </PaginaDeTexto>
  );
}
