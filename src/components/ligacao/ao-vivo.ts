/** O texto da conversa enquanto ela acontece. O que vale para o histórico é a transcrição da gravação. */
export type FalaAoVivo = { quem: "equipe" | "cliente"; texto: string; parcial: string };

type Resultado = { type?: string; is_final?: boolean; channel_index?: number[]; channel?: { alternatives?: { transcript?: string }[] } };

/** Junta um pedaço de texto à conversa. `parcial` ainda muda; `texto` já está fechado. */
export function juntarFala(falas: FalaAoVivo[], r: Resultado): FalaAoVivo[] {
  if (r.type !== "Results") return falas;
  const quem = r.channel_index?.[0] === 1 ? "cliente" : "equipe";
  const trecho = r.channel?.alternatives?.[0]?.transcript?.trim() ?? "";
  // Os dois falam por cima um do outro: o que está em aberto deste lado pode não ser a última fala.
  let i = falas.length - 1;
  while (i >= 0 && !(falas[i].quem === quem && (falas[i].parcial || i === falas.length - 1))) i--;
  if (i < 0) return trecho ? [...falas, { quem, texto: r.is_final ? trecho : "", parcial: r.is_final ? "" : trecho }] : falas;
  const f = falas[i];
  const nova = r.is_final ? { ...f, texto: [f.texto, trecho].filter(Boolean).join(" "), parcial: "" } : { ...f, parcial: trecho };
  return nova.texto || nova.parcial ? falas.map((x, k) => (k === i ? nova : x)) : falas.filter((_, k) => k !== i);
}

const ENDERECO = "wss://api.deepgram.com/v1/listen?" + new URLSearchParams({
  model: "nova-3", language: "pt-BR", smart_format: "true", interim_results: "true",
  encoding: "linear16", sample_rate: "16000", channels: "2", multichannel: "true",
});

/**
 * Manda os dois lados da ligação para transcrever e devolve como parar. Se algo falhar, a
 * ligação segue sem legenda: a transcrição da gravação continua valendo.
 */
export function ouvirAoVivo({ acesso, eu, outro, aoChegar }: {
  acesso: string; eu: MediaStream; outro: MediaStream; aoChegar: (r: Resultado) => void;
}): () => void {
  const audio = new AudioContext();
  const fio = new WebSocket(ENDERECO, ["bearer", acesso]);
  let parou = false;
  const parar = () => {
    if (parou) return;
    parou = true;
    if (fio.readyState === WebSocket.OPEN) fio.send(JSON.stringify({ type: "CloseStream" }));
    fio.close();
    void audio.close();
  };
  fio.onmessage = (m) => {
    try { aoChegar(JSON.parse(m.data as string) as Resultado); } catch { /* aviso que não é texto da conversa */ }
  };
  fio.onclose = parar;
  void (async () => {
    await audio.audioWorklet.addModule("/captura-de-voz.js");
    if (parou) return;
    await audio.resume();
    const captura = new AudioWorkletNode(audio, "captura-de-voz", { numberOfInputs: 2, numberOfOutputs: 1, channelCount: 1, channelCountMode: "explicit" });
    audio.createMediaStreamSource(eu).connect(captura, 0, 0);
    audio.createMediaStreamSource(outro).connect(captura, 0, 1);
    // Sem destino o Safari não puxa o áudio. A saída é muda: ninguém se ouve em dobro.
    captura.connect(audio.destination);
    captura.port.onmessage = (e) => { if (fio.readyState === WebSocket.OPEN) fio.send(e.data as ArrayBuffer); };
  })().catch(parar);
  return parar;
}
