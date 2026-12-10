// Leitor no estilo e-book: a frase aparece dividida em blocos de sentido.
// Tocar num bloco mostra a tradução dele; o botão Ouvir toca a frase
// e vai destacando o bloco que está sendo falado.

import { esc } from './util.js';
import { ICONE_SOM } from './speech.js';

const LANG = { pt: 'pt-BR', en: 'en-US' };

export const blocosDe = (frase) => String(frase).split('|').map((p) => p.trim()).filter(Boolean);

/** HTML de um cartão de frase. `par` = { pt: 'A | B', en: 'A | B' }. */
export function cartaoFrase(par, { alvo, nativo, t, rotulo = '', id }) {
  const bA = blocosDe(par[alvo]);
  return `
    <article class="frase-card" data-frase="${esc(id)}">
      ${rotulo ? `<p class="rotulo-tempo">${esc(rotulo)}</p>` : ''}
      <p class="frase-texto" lang="${LANG[alvo]}">${bA.map((b, i) =>
        `<button class="bloco-txt" data-i="${i}">${esc(b)}</button>`).join(' ')}</p>
      <p class="glosa" aria-live="polite" hidden></p>
      <div class="acoes">
        <button class="btn-mini btn-som" data-tocar aria-label="${esc(t('ouvir'))}">${ICONE_SOM}<span>${esc(t('ouvir'))}</span></button>
        <button class="btn-mini btn-som btn-som-lento" data-tocar data-lento="1" aria-label="${esc(t('devagar'))}">🐢</button>
        <button class="btn-mini" data-traduzir aria-expanded="false">${esc(t('traducao'))}</button>
      </div>
      <p class="traducao-inteira" lang="${LANG[nativo]}" hidden>${esc(blocosDe(par[nativo]).join(' '))}</p>
    </article>`;
}

/**
 * Liga os cartões de um container.
 * frases: { id: par }   ctx: { alvo, nativo, tocar(texto, { lento, aoProgresso }) }
 * Devolve { tocarTodos(), pararTodos() }.
 */
export function ligarLeitor(container, frases, ctx) {
  const { alvo, nativo } = ctx;
  let fila = null;

  function marcar(cartao, indice) {
    cartao.querySelectorAll('.bloco-txt').forEach((b, i) => b.classList.toggle('falando', i === indice));
  }

  function tocarCartao(cartao, lento = false) {
    const par = frases[cartao.dataset.frase];
    const blocos = blocosDe(par[alvo]);
    const pesos = blocos.map((b) => b.length + 2);
    const total = pesos.reduce((a, b) => a + b, 0);
    cartao.classList.add('tocando');
    return ctx.tocar(par[alvo], {
      lento,
      aoProgresso: (f) => {
        if (f >= 1) { marcar(cartao, -1); return; }
        let soma = 0;
        const i = pesos.findIndex((p) => (soma += p) / total > f);
        marcar(cartao, i);
      }
    }).finally(() => { cartao.classList.remove('tocando'); marcar(cartao, -1); });
  }

  container.addEventListener('click', (e) => {
    const cartao = e.target.closest('.frase-card');
    if (!cartao || !container.contains(cartao)) return;
    const par = frases[cartao.dataset.frase];

    const bloco = e.target.closest('.bloco-txt');
    if (bloco) {
      const i = Number(bloco.dataset.i);
      const bA = blocosDe(par[alvo]);
      const bN = blocosDe(par[nativo]);
      const ativo = bloco.classList.contains('ativo');
      cartao.querySelectorAll('.bloco-txt').forEach((b) => b.classList.remove('ativo'));
      const glosa = cartao.querySelector('.glosa');
      if (ativo) { glosa.hidden = true; return; }
      bloco.classList.add('ativo');
      const semPontuacao = (x) => String(x ?? '').replace(/[,;:]$/, '');
      glosa.innerHTML = `<strong lang="${LANG[alvo]}">${esc(semPontuacao(bA[i]))}</strong> <span aria-hidden="true">→</span> <span lang="${LANG[nativo]}">${esc(semPontuacao(bN[i]))}</span>`;
      glosa.hidden = false;
      ctx.tocar(bA[i], {});
      return;
    }
    if (e.target.closest('[data-tocar]')) {
      fila = null;
      tocarCartao(cartao, e.target.closest('[data-tocar]').dataset.lento === '1');
      return;
    }
    const traduzir = e.target.closest('[data-traduzir]');
    if (traduzir) {
      const p = cartao.querySelector('.traducao-inteira');
      p.hidden = !p.hidden;
      traduzir.setAttribute('aria-expanded', String(!p.hidden));
    }
  });

  return {
    async tocarTodos(aoMudar = () => {}) {
      const minha = {};
      fila = minha;
      for (const cartao of container.querySelectorAll('.frase-card')) {
        if (fila !== minha) return;
        cartao.scrollIntoView({ block: 'center', behavior: 'smooth' });
        aoMudar(true);
        await tocarCartao(cartao);
        await new Promise((r) => setTimeout(r, 700));
      }
      if (fila === minha) { fila = null; aoMudar(false); }
    },
    pararTodos() { fila = null; }
  };
}
