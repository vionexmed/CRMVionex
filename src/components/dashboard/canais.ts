/**
 * O nome de cada canal de abordagem. Fora do componente porque o teste compara as chaves com
 * os literais que a migração emite: divergindo, a linha deixa de dizer de onde veio.
 *
 * "E-mail" aparece duas vezes de propósito: o registrado à mão não tem conteúdo no sistema, e
 * quem o procurasse na caixa de e-mail não acharia.
 */
export const CANAL: Record<string, string> = {
  ligacao: "Ligação",
  reuniao: "Reunião",
  email_manual: "E-mail registrado",
  "e-mail": "E-mail",
  whatsapp: "WhatsApp",
};
