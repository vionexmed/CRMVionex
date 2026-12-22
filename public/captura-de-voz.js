/**
 * Entrega o áudio dos dois lados da ligação para a transcrição ao vivo: 16 kHz, 16 bits,
 * canal 0 a equipe e canal 1 o cliente. Fica em public/ porque o worklet precisa de endereço
 * próprio: embutido no pacote, o Safari não o carrega.
 */
const TAXA = 16000, QUADROS = 1600;

class CapturaDeVoz extends AudioWorkletProcessor {
  constructor() {
    super();
    this.passo = sampleRate / TAXA;
    this.resto = 0;
    this.soma = [0, 0];
    this.n = 0;
    this.saida = new Int16Array(QUADROS * 2);
    this.i = 0;
  }

  process(entradas) {
    const lados = [entradas[0]?.[0], entradas[1]?.[0]];
    const tamanho = lados[0]?.length ?? lados[1]?.length ?? 128;
    for (let k = 0; k < tamanho; k++) {
      this.soma[0] += lados[0]?.[k] ?? 0;
      this.soma[1] += lados[1]?.[k] ?? 0;
      this.n++;
      if (++this.resto < this.passo) continue;
      this.resto -= this.passo;
      for (let c = 0; c < 2; c++) {
        this.saida[this.i++] = Math.max(-1, Math.min(1, this.soma[c] / this.n)) * 32767;
        this.soma[c] = 0;
      }
      this.n = 0;
      if (this.i < this.saida.length) continue;
      this.port.postMessage(this.saida.buffer, [this.saida.buffer]);
      this.saida = new Int16Array(QUADROS * 2);
      this.i = 0;
    }
    return true;
  }
}
registerProcessor("captura-de-voz", CapturaDeVoz);
