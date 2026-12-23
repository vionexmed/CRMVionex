/** De qual empresa é a conta do Instagram, e quem é a pessoa do outro lado. */
import { perfilDe } from "./api.ts";

// deno-lint-ignore no-explicit-any
type Banco = any;
export type Conta = { orgId: string; conexaoId: string; igUserId: string; accessToken: string };

/** Pela conta que recebeu o aviso, ou pela empresa. O token vem junto: quase tudo o que se segue precisa dele. */
export async function contaDoInstagram(db: Banco, de: { igUserId: string } | { orgId: string }): Promise<Conta | null> {
  const base = db.from("instagram_connections").select("id, org_id, ig_user_id, instagram_secrets(access_token)").eq("is_active", true);
  const { data: conexao } = await ("igUserId" in de ? base.eq("ig_user_id", de.igUserId) : base.eq("org_id", de.orgId))
    .order("connected_at", { ascending: true }).limit(1).maybeSingle();
  if (!conexao) return null;

  /*
   * O embed devolve array ou objeto conforme a cardinalidade que o PostgREST
   * inferir, e `instagram_secrets.connection_id` é UNIQUE -- então vem objeto.
   * Tratar os dois casos porque a diferença é invisível até quebrar em produção.
   */
  const seg = conexao.instagram_secrets as { access_token?: string } | { access_token?: string }[] | null;
  const accessToken = (Array.isArray(seg) ? seg[0]?.access_token : seg?.access_token) ?? null;
  if (!accessToken) {
    console.error("instagram: conexão %s sem token", conexao.id);
    return null;
  }
  return { orgId: conexao.org_id, conexaoId: conexao.id, igUserId: conexao.ig_user_id, accessToken };
}

/**
 * Contato pelo IGSID, criando se não existir.
 *
 * Criar automaticamente é certo AQUI e errado no e-mail: quem manda Direct para
 * o perfil da empresa está se apresentando. Um destinatário de e-mail, não.
 *
 * NÃO HÁ CASAMENTO POR TELEFONE OU E-MAIL. O Instagram não entrega nenhum dos
 * dois, então a pessoa que já é contato por outro canal vira um SEGUNDO contato
 * quando escreve pelo Direct. Juntar exigiria adivinhar por nome, e nome é o
 * pior identificador que existe -- há duas "Ana Paula Silva" em qualquer base.
 * Preferi dois contatos honestos a uma fusão errada, e a tela de contatos já
 * tem a mesclagem manual.
 *
 * `comentou`: o @ de quem só comentou. O Instagram não abre o perfil de quem ainda não escreveu, e o
 * nome de verdade entra na primeira mensagem.
 */
export async function acharOuCriarContato(db: Banco, conta: Conta, igsid: string, comentou?: { username: string | null }): Promise<string | null> {
  const procurar = () => db.from("contacts").select("id, first_name, avatar_url").eq("org_id", conta.orgId).eq("instagram_igsid", igsid).maybeSingle();
  const cred = { accessToken: conta.accessToken, igUserId: conta.igUserId };
  const { data: achado } = await procurar();
  if (achado) {
    if (!comentou && achado.first_name?.startsWith("@") && !achado.avatar_url) {
      const perfil = await perfilDe(cred, igsid);
      const novo = { ...(perfil?.nome?.trim() ? { first_name: perfil.nome.trim() } : {}), ...(perfil?.foto ? { avatar_url: perfil.foto } : {}) };
      if (Object.keys(novo).length) await db.from("contacts").update(novo).eq("id", achado.id).eq("org_id", conta.orgId);
    }
    return achado.id as string;
  }

  const perfil = comentou ? { nome: null, username: comentou.username, foto: null } : await perfilDe(cred, igsid);
  /*
   * O nome, em ordem de preferência: o que a pessoa pôs no perfil, o @, e por
   * fim o IGSID. O último é feio e é de propósito -- é melhor um contato
   * chamado "Instagram 17841..." aparecendo na lista do que uma mensagem
   * perdida por não haver nome.
   */
  const nome = perfil?.nome?.trim() || (perfil?.username ? `@${perfil.username}` : "") || `Instagram ${igsid.slice(0, 8)}`;

  // `lifecycle_stage`, NUNCA `status`. O gatilho sync_contact_lifecycle deixa o
  // status legado mandar no INSERT — a armadilha registrada no CLAUDE.md.
  const { data: novo, error } = await db.from("contacts").insert({
    org_id: conta.orgId, first_name: nome, instagram_igsid: igsid, instagram_username: perfil?.username ?? null,
    avatar_url: perfil?.foto ?? null, lifecycle_stage: "lead", metadata: { source: comentou ? "Instagram: comentário" : "Instagram Direct" },
  }).select("id").single();
  if (!error) return (novo?.id as string) ?? null;

  /*
   * Corrida: duas mensagens da mesma pessoa nova chegando juntas, as duas sem
   * achar contato, as duas inserindo. O índice único (org_id, instagram_igsid)
   * derruba a segunda -- e é isso que se quer, mas a mensagem não pode ser
   * perdida por causa disso. Relê e usa o que a primeira criou.
   */
  const { data: agora } = await procurar();
  if (!agora) console.error("instagram: falhou criar contato", error);
  return (agora?.id as string | undefined) ?? null;
}
