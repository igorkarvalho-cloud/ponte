// Correção das frases digitadas ou faladas.
// Aceita pequenas diferenças (acentos, pontuação, maiúsculas, formas curtas)
// para não punir o aluno por detalhes.

const FORMAS = {
  en: [
    [/\bi'm\b/g, 'i am'], [/\bi'd\b/g, 'i would'], [/\byou're\b/g, 'you are'],
    [/\bwe're\b/g, 'we are'], [/\bthey're\b/g, 'they are'], [/\bit's\b/g, 'it is'],
    [/\bthat's\b/g, 'that is'], [/\bwhat's\b/g, 'what is'], [/\bwhere's\b/g, 'where is'],
    [/\bdon't\b/g, 'do not'], [/\bdoesn't\b/g, 'does not'], [/\bcan't\b/g, 'cannot'],
    [/\bcan not\b/g, 'cannot'], [/\bi'll\b/g, 'i will'], [/\bwe'll\b/g, 'we will'],
    [/\bgonna\b/g, 'going to'], [/\bwanna\b/g, 'want to'], [/\bok\b/g, 'okay']
  ],
  pt: [
    [/\bto\b/g, 'estou'], [/\bta\b/g, 'esta'], [/\bpra\b/g, 'para'],
    [/\bpro\b/g, 'para o'], [/\bpros\b/g, 'para os'], [/\bce\b/g, 'voce'],
    [/\bvc\b/g, 'voce'], [/\btb\b/g, 'tambem'], [/\bblz\b/g, 'beleza']
  ]
};

/** Tira acentos. */
export function semAcentos(texto) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Deixa só letras, números, apóstrofo e espaços simples, em minúsculas. */
export function normalizar(texto, { acentos = false } = {}) {
  let t = String(texto ?? '').toLowerCase().replace(/[’‘`´]/g, "'");
  if (!acentos) t = semAcentos(t);
  t = t.replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return t;
}

/** Versão "canônica": sem acentos e com formas curtas expandidas. */
export function canonica(texto, idioma) {
  let t = normalizar(texto);
  for (const [padrao, troca] of FORMAS[idioma] || []) t = t.replace(padrao, troca);
  return t.replace(/'/g, '').replace(/\s+/g, ' ').trim();
}

/** Distância de Levenshtein (quantas letras mudar para igualar). */
export function distancia(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    for (let j = 1; j <= b.length; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + custo);
    }
    anterior = atual;
  }
  return anterior[b.length];
}

/** Semelhança de 0 a 1 entre duas frases (usado no reconhecimento de voz). */
export function semelhanca(a, b, idioma) {
  const x = canonica(a, idioma);
  const y = canonica(b, idioma);
  const maior = Math.max(x.length, y.length);
  if (!maior) return 1;
  return 1 - distancia(x, y) / maior;
}

/**
 * Corrige a resposta.
 * Retorna { resultado: 'certo' | 'quase' | 'errado', acentos: boolean }
 * - certo: igual (ignorando pontuação, maiúsculas e formas curtas)
 * - quase: diferença de 1 ou 2 letras (provável erro de digitação)
 * - acentos: true quando a única diferença é de acentos
 */
export function corrigir(resposta, esperado, idioma) {
  const r = canonica(resposta, idioma);
  const e = canonica(esperado, idioma);
  if (!r) return { resultado: 'errado', acentos: false };
  if (r === e) {
    const comAcento = normalizar(resposta, { acentos: true }) !== normalizar(esperado, { acentos: true })
      && semAcentos(normalizar(resposta, { acentos: true })) === semAcentos(normalizar(esperado, { acentos: true }));
    return { resultado: 'certo', acentos: comAcento };
  }
  const limite = e.length <= 6 ? 1 : 2;
  if (distancia(r, e) <= limite) return { resultado: 'quase', acentos: false };
  return { resultado: 'errado', acentos: false };
}

/** Separa uma frase em blocos para o exercício de montar. */
export function blocos(frase) {
  return frase.replace(/[.!?…]+$/u, '').split(/\s+/).filter(Boolean);
}

/**
 * Fala do aluno: certa só se for EXATAMENTE a frase pedida
 * (ignora só maiúsculas, pontuação, acentos e formas curtas como "we're"/"we are", "tô"/"estou",
 * que o reconhecimento de voz escreve de um jeito ou de outro).
 * Retorna { certo, dito: [{p, ok}], esperado: [{p, ok}] } com as palavras marcadas
 * (ok = false: palavra errada/a mais no que foi dito, ou que faltou na frase pedida).
 */
export function conferirFala(dito, esperado, idioma) {
  const quebrar = (frase) => {
    const palavras = String(frase ?? '').split(/\s+/).filter(Boolean);
    const tokens = [];
    palavras.forEach((p, i) => canonica(p, idioma).split(' ').filter(Boolean).forEach((tk) => tokens.push({ tk, i })));
    return { palavras, tokens };
  };
  const a = quebrar(dito);
  const b = quebrar(esperado);
  // maior subsequência comum entre as palavras ditas e as pedidas
  const n = a.tokens.length, m = b.tokens.length;
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    L[i][j] = a.tokens[i].tk === b.tokens[j].tk ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const okA = new Set(), okB = new Set();
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a.tokens[i].tk === b.tokens[j].tk) { okA.add(i++); okB.add(j++); }
    else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  const marcar = (lado, ok) => lado.palavras.map((p, w) => ({
    p, ok: lado.tokens.every((t, k) => t.i !== w || ok.has(k))
  }));
  const certo = n > 0 && canonica(dito, idioma) === canonica(esperado, idioma);
  return { certo, dito: marcar(a, okA), esperado: marcar(b, okB) };
}
