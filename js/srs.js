// Repetição espaçada (sistema de caixas de Leitner).
// Cada frase fica numa "caixa". Acertou: sobe de caixa e volta mais tarde.
// Errou: volta para a caixa 0 e aparece de novo hoje.

import { somarDias } from './util.js';

/** Dias de espera para cada caixa (0 = hoje). */
export const INTERVALOS = [0, 1, 2, 4, 7, 15, 30];
export const CAIXA_MAX = INTERVALOS.length - 1;
/** A partir desta caixa a frase conta como "aprendida". */
export const CAIXA_APRENDIDA = 3;

/** Registra uma resposta e devolve o novo estado do item. */
export function registrar(item, acertou, hoje) {
  const caixaAtual = item?.caixa ?? 0;
  const caixa = acertou ? Math.min(caixaAtual + 1, CAIXA_MAX) : 0;
  return {
    ...item,
    caixa,
    proxima: somarDias(hoje, INTERVALOS[caixa]),
    vistos: (item?.vistos ?? 0) + 1,
    acertos: (item?.acertos ?? 0) + (acertou ? 1 : 0)
  };
}

/** Lista as chaves das frases que devem ser revisadas hoje (mais atrasadas primeiro). */
export function devidos(srs, hoje) {
  return Object.entries(srs || {})
    .filter(([, item]) => item.proxima <= hoje)
    .sort((a, b) => a[1].proxima.localeCompare(b[1].proxima) || a[1].caixa - b[1].caixa)
    .map(([chave]) => chave);
}

/** Quantas frases já estão "aprendidas". */
export function aprendidas(srs) {
  return Object.values(srs || {}).filter((i) => i.caixa >= CAIXA_APRENDIDA).length;
}
