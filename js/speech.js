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

/** Ícone de alto-falante (SVG) usado em todos os botões de ouvir. */
export const ICONE_SOM = '<svg class="ico-som" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
  '<path d="M3.5 9.2v5.6h3.8l4.9 4.1V5.1L7.3 9.2z" fill="currentColor"/>' +
  '<path class="onda onda1" d="M15.3 9a4.2 4.2 0 0 1 0 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
  '<path class="onda onda2" d="M18 6.3a8 8 0 0 1 0 11.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

// Animação ao tocar em qualquer botão de som + estado "tocando" enquanto a frase é falada.
const SELETOR_SOM = '.btn-som, [data-falar], [data-falar-verbo], [data-tocar], [data-ouvir], [data-ouvir-tudo], [data-missao], [data-lento], .btn-audio';
let ultimoBotao = null;
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.(SELETOR_SOM);
    if (!el) return;
    ultimoBotao = el;
    el.classList.remove('pop');
    void el.offsetWidth; // reinicia a animação
    el.classList.add('pop');
    setTimeout(() => el.classList.remove('pop'), 450);
  }, true);
}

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
  const botao = ultimoBotao;
  ultimoBotao = null;
  document.querySelectorAll('.tocando').forEach((b) => b.classList.remove('tocando'));
  if (botao) botao.classList.add('tocando');
  return tocarFrase(frase, idioma, opcoes).finally(() => botao?.classList.remove('tocando'));
}

function tocarFrase(frase, idioma, opcoes) {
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
      let relogio = 0;
      let limite = 0;
      const terminar = () => {
        if (acabou) return;
        acabou = true;
        clearInterval(relogio);
        clearTimeout(limite);
        player.pause();
        aoProgresso(1);
        resolve(true);
      };
      const usarVozDoAparelho = () => {
        if (acabou) return;
        acabou = true;
        clearInterval(relogio);
        clearTimeout(limite);
        player.pause();
        falarComAparelho(texto, idioma, taxa, aoProgresso).then(resolve);
      };
      // Vigia: para exatamente no fim da frase clicada. setInterval (não pausa no Safari)
      // + tempo-limite de segurança, para nunca seguir tocando as frases seguintes.
      const vigiar = () => {
        if (acabou || player.seeking) return;
        const t = player.currentTime;
        if (player.ended || t >= final) return terminar();
        if (t >= comeco - 0.05) aoProgresso(Math.min(1, Math.max(0, (t - ini) / Math.max(fim - ini, 0.1))));
      };
      const tocarDaqui = () => {
        if (acabou) return;
        player.muted = false;
        player.playbackRate = taxa;
        clearInterval(relogio);
        relogio = setInterval(vigiar, 25);
        clearTimeout(limite);
        limite = setTimeout(terminar, ((final - comeco) / Math.max(taxa, 0.3)) * 1000 + 1200);
        const p = player.play();
        if (p) p.then(() => { player.playbackRate = taxa; }).catch(usarVozDoAparelho);
      };
      atual = { parar: terminar };
      player.preservesPitch = true;

      if (player.src.endsWith(url) && player.readyState >= 1) {
        // pacote já carregado: posiciona no começo da frase e toca com som, sem truque de mudo
        player.pause();
        player.currentTime = comeco;
        tocarDaqui();
        return;
      }
      // pacote novo: o iPhone só deixa tocar se o play() acontecer no próprio toque,
      // então começa mudo, espera carregar, posiciona na frase e aí liga o som.
      player.src = url;
      player.preload = 'auto';
      player.muted = true;
      const posicionar = () => {
        if (acabou) return;
        player.pause();
        player.addEventListener('seeked', tocarDaqui, { once: true });
        player.currentTime = comeco;
        if (Math.abs(player.currentTime - comeco) < 0.01 && !player.seeking) tocarDaqui();
      };
      player.addEventListener('loadedmetadata', posicionar, { once: true });
      const p = player.play();
      if (p) p.catch(() => { if (player.readyState < 1) usarVozDoAparelho(); });
      // segurança: se o áudio não carregar em 6 s, fala com a voz do aparelho
      limite = setTimeout(() => { if (player.readyState < 1) usarVozDoAparelho(); }, 6000);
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
