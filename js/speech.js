// Voz do app.
// 1) Toca a gravação neural quando a frase tem áudio. As gravações ficam em
//    "pacotes" (um MP3 por verbo, por página da base...) e o índice diz onde cada
//    frase começa e termina dentro do pacote.
// 2) Se não tiver (ex.: frase nova sem áudio gerado), usa a voz do celular.
// Também escuta o aluno (reconhecimento de voz), quando o navegador permite.

const CODIGO = { pt: 'pt-BR', en: 'en-US' };
const PREFERIDAS = /natural|neural|enhanced|premium|google|luciana|felipe|samantha|ava|allison|aria|jenny|francisca/i;

const indices = { pt: null, en: null };
let player = null;
let atual = null; // { parar }

export const limparFrase = (frase) => String(frase).split('|').map((p) => p.trim()).filter(Boolean).join(' ');

/** Carrega a lista de áudios gravados de um idioma. */
export async function carregarIndice(idioma) {
  if (indices[idioma]) return indices[idioma];
  try {
    const r = await fetch(`audio/indice-${idioma}.json`, { cache: 'no-cache' });
    indices[idioma] = r.ok ? ((await r.json()).frases || {}) : {};
  } catch {
    indices[idioma] = {};
  }
  return indices[idioma];
}

export const temGravacao = (texto, idioma) => Boolean(indices[idioma]?.[limparFrase(texto)]);

export const temVoz = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

function vozesDo(idioma) {
  if (!temVoz()) return [];
  const codigo = CODIGO[idioma].toLowerCase();
  const todas = speechSynthesis.getVoices();
  const exatas = todas.filter((v) => v.lang.toLowerCase().replace('_', '-') === codigo);
  const base = exatas.length ? exatas : todas.filter((v) => v.lang.toLowerCase().startsWith(idioma));
  return [...base].sort((a, b) => PREFERIDAS.test(b.name) - PREFERIDAS.test(a.name));
}

export function parar() {
  if (atual) { atual.parar(); atual = null; }
}

/**
 * Toca uma frase.
 * opcoes: { velocidade (0.6–1.2), lento, aoProgresso(fração 0–1), vozDoAparelho }
 * Devolve uma Promise que termina quando o áudio acaba.
 */
export function tocar(frase, idioma, opcoes = {}) {
  parar();
  const texto = limparFrase(frase);
  const { velocidade = 1, lento = false, aoProgresso = () => {}, vozDoAparelho = false } = opcoes;
  const taxa = lento ? Math.min(velocidade, 1) * 0.72 : velocidade * 0.85;
  const arquivo = !vozDoAparelho && indices[idioma]?.[texto];

  if (arquivo) {
    const [pacote, ini, fim] = arquivo;
    const comeco = Math.max(0, ini - 0.04);
    const final = fim + 0.08;
    return new Promise((resolve) => {
      player = player || new Audio();
      const url = `audio/${idioma}/${pacote}.mp3`;
      let acabou = false;
      let quadro = 0;
      const terminar = () => {
        if (acabou) return;
        acabou = true;
        cancelAnimationFrame(quadro);
        player.pause();
        aoProgresso(1);
        resolve(true);
      };
      const acompanhar = () => {
        if (acabou) return;
        const t = player.currentTime;
        if (t >= final || player.ended) return terminar();
        if (t >= comeco) aoProgresso(Math.min(1, (t - ini) / Math.max(fim - ini, 0.1)));
        quadro = requestAnimationFrame(acompanhar);
      };
      const comecar = () => {
        if (acabou) return;
        player.muted = true;
        player.addEventListener('seeked', () => {
          if (acabou) return;
          player.muted = false;
          quadro = requestAnimationFrame(acompanhar);
        }, { once: true });
        player.currentTime = comeco;
      };
      atual = { parar: terminar };
      player.playbackRate = taxa;
      player.preservesPitch = true;
      if (!player.src.endsWith(url)) {
        // pacote novo: toca mudo até chegar no ponto certo (o iPhone exige o play() logo no toque)
        player.muted = true;
        player.src = url;
        player.preload = 'auto';
        player.addEventListener('loadedmetadata', comecar, { once: true });
      } else {
        comecar();
      }
      player.play().then(() => { player.playbackRate = taxa; }).catch(() => {
        if (acabou) return;
        acabou = true;
        falarComAparelho(texto, idioma, taxa, aoProgresso).then(resolve);
      });
    });
  }
  return falarComAparelho(texto, idioma, taxa, aoProgresso);
}

function falarComAparelho(texto, idioma, taxa, aoProgresso) {
  if (!temVoz()) return Promise.resolve(false);
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = CODIGO[idioma];
    u.rate = taxa;
    u.voice = vozesDo(idioma)[0] || null;
    u.onboundary = (e) => aoProgresso(e.charIndex / Math.max(texto.length, 1));
    u.onend = () => { aoProgresso(1); resolve(true); };
    u.onerror = () => { aoProgresso(1); resolve(false); };
    atual = { parar: () => speechSynthesis.cancel() };
    speechSynthesis.speak(u);
  });
}

// ------------------------------------------------------------ microfone

const Reconhecimento = typeof window !== 'undefined'
  ? (window.SpeechRecognition || window.webkitSpeechRecognition)
  : undefined;

export const temMicrofone = () => Boolean(Reconhecimento);

/** Escuta o aluno. Rejeita com 'sem-suporte', 'negado', 'silencio' ou 'erro'. */
export function ouvir(idioma) {
  return new Promise((resolve, reject) => {
    if (!Reconhecimento) return reject(new Error('sem-suporte'));
    parar();
    const r = new Reconhecimento();
    r.lang = CODIGO[idioma];
    r.interimResults = false;
    r.maxAlternatives = 3;
    let pronto = false;
    r.onresult = (e) => { pronto = true; resolve(Array.from(e.results[0]).map((a) => a.transcript)); };
    r.onerror = (e) => {
      pronto = true;
      reject(new Error(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'negado'
        : e.error === 'no-speech' ? 'silencio' : 'erro'));
    };
    r.onend = () => { if (!pronto) reject(new Error('silencio')); };
    try { r.start(); } catch { reject(new Error('erro')); }
  });
}
