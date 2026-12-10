// Construtor Interativo de Frases.
// A estrutura fica fixa e o aluno toca nos complementos: a frase muda,
// a parte trocada aparece destacada, com tradução e áudio.

import { esc } from './util.js';
import { ICONE_SOM } from './speech.js';

const LANG = { pt: 'pt-BR', en: 'en-US' };

/** "I need to {x}." → "I need to…" */
export function rotuloEstrutura(molde) {
  return molde.replace(/\s*\{x\}[.!]?/, '…');
}

/** Complementos próprios + verbos compartilhados (sem repetir). */
export function complementosDe(estrutura, verbos = []) {
  const lista = [...estrutura.complementos];
  if (estrutura.usaVerbos) {
    for (const v of verbos) if (!lista.some((c) => c.en === v.en || c.pt === v.pt)) lista.push(v);
  }
  return lista;
}

/** Total de frases que dá para montar com todas as estruturas. */
export function totalFrases(construtor) {
  return construtor.estruturas.reduce((s, e) => s + complementosDe(e, construtor.verbos).length, 0);
}

/** Frase completa num idioma. */
export const montarFrase = (molde, comp) => molde.replace('{x}', comp);

/** HTML da frase com o complemento destacado. */
function fraseDestacada(molde, comp, lang) {
  const [antes, depois] = molde.split('{x}');
  return `<span lang="${lang}">${esc(antes)}<mark class="troca">${esc(comp)}</mark>${esc(depois ?? '')}</span>`;
}

/**
 * Desenha o construtor dentro de `el`.
 * opcoes = { alvo, nativo, t, tocar(texto, lento) }
 * Retorna { escolhidos: Set } para saber quantos o aluno experimentou.
 */
export function montarConstrutor(el, estrutura, complementos, opcoes) {
  const { alvo, nativo, t, tocar } = opcoes;
  const escolhidos = new Set();
  let atual = 0;

  el.innerHTML = `
    <div class="construtor">
      <div class="construtor-frase cartao" aria-live="polite">
        <p class="frase-grande"></p>
        <p class="traducao"></p>
        <div class="audio">
          <button class="btn btn-audio btn-som" data-falar>${ICONE_SOM}<span>${esc(t('ouvirBtn'))}</span></button>
          <button class="btn btn-audio btn-lento" data-falar data-lento="1">🐢 ${esc(t('devagar'))}</button>
        </div>
      </div>
      <p class="instrucao pequena">${esc(t('toqueComplementos'))} <span class="contagem"></span></p>
      <div class="chips" role="group" aria-label="${esc(t('complementos'))}">
        ${complementos.map((c, i) => `
          <button class="chip" data-i="${i}" lang="${LANG[alvo]}" aria-pressed="false">${esc(c[alvo])}</button>`).join('')}
      </div>
    </div>`;

  const elFrase = el.querySelector('.frase-grande');
  const elTraducao = el.querySelector('.traducao');
  const elContagem = el.querySelector('.contagem');

  function desenhar(tocarAgora) {
    const c = complementos[atual];
    elFrase.innerHTML = fraseDestacada(estrutura.molde[alvo], c[alvo], LANG[alvo]);
    elTraducao.innerHTML = fraseDestacada(estrutura.molde[nativo], c[nativo], LANG[nativo]);
    el.querySelectorAll('.chip').forEach((b) => {
      const ativo = Number(b.dataset.i) === atual;
      b.classList.toggle('ativo', ativo);
      b.classList.toggle('visto', escolhidos.has(Number(b.dataset.i)));
      b.setAttribute('aria-pressed', String(ativo));
    });
    elContagem.textContent = `(${escolhidos.size}/${complementos.length})`;
    const marca = elFrase.querySelector('mark');
    marca.classList.remove('pulsar');
    void marca.offsetWidth;
    marca.classList.add('pulsar');
    if (tocarAgora) tocar(montarFrase(estrutura.molde[alvo], c[alvo]));
  }

  el.querySelector('.chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    atual = Number(b.dataset.i);
    escolhidos.add(atual);
    desenhar(true);
  });
  el.querySelectorAll('[data-falar]').forEach((b) => b.addEventListener('click', () => {
    const c = complementos[atual];
    tocar(montarFrase(estrutura.molde[alvo], c[alvo]), b.dataset.lento === '1');
  }));

  escolhidos.add(0);
  desenhar(false);
  return { escolhidos };
}

/** Quantas palavras do começo as duas frases têm em comum. */
function prefixoComum(a, b) {
  const x = a.split(' ');
  const y = b.split(' ');
  let i = 0;
  while (i < x.length && i < y.length && x[i].replace(/[.,!?]$/, '') === y[i].replace(/[.,!?]$/, '')) i++;
  return i;
}

/** Frase com a parte nova (em relação à camada anterior) destacada. */
function camadaDestacada(anterior, atual, lang) {
  if (!anterior) return `<span lang="${lang}"><mark class="troca">${esc(atual)}</mark></span>`;
  const palavras = atual.split(' ');
  const n = prefixoComum(anterior, atual);
  const velho = palavras.slice(0, n).join(' ');
  const novo = palavras.slice(n).join(' ');
  return `<span lang="${lang}">${esc(velho)}${velho && novo ? ' ' : ''}${novo ? `<mark class="troca">${esc(novo)}</mark>` : ''}</span>`;
}

/**
 * "Frase que cresce": a cada toque a frase ganha mais um pedaço.
 * cadeias = [[{pt,en}, {pt,en}, ...], ...]
 */
export function montarCrescer(el, cadeias, opcoes) {
  const { alvo, nativo, t, tocar } = opcoes;
  if (!cadeias?.length) { el.innerHTML = ''; return; }
  let c = 0;
  let n = 0;

  function desenhar(falar) {
    const cadeia = cadeias[c];
    const atual = cadeia[n];
    const anterior = n ? cadeia[n - 1] : null;
    el.innerHTML = `
      <section class="cartao crescer">
        <h2 class="subtitulo-cartao">🌱 ${esc(t('crescer'))}</h2>
        <p class="sub">${esc(t('crescerExplica'))}</p>
        <div class="degraus" aria-hidden="true">${cadeia.map((_, i) => `<span class="${i <= n ? 'ok' : ''}"></span>`).join('')}</div>
        <p class="frase-grande">${camadaDestacada(anterior?.[alvo], atual[alvo], LANG[alvo])}</p>
        <p class="traducao">${camadaDestacada(anterior?.[nativo], atual[nativo], LANG[nativo])}</p>
        <div class="audio">
          <button class="btn btn-audio btn-som" data-ouvir>${ICONE_SOM}<span>${esc(t('ouvir'))}</span></button>
          <button class="btn btn-audio btn-lento" data-ouvir data-lento="1">🐢</button>
        </div>
        ${n < cadeia.length - 1
          ? `<button class="btn btn-principal" data-mais>＋ ${esc(t('maisPedaco'))}</button>`
          : `<div class="linha-botoes">
              <button class="btn" data-recomecar>↺ ${esc(t('recomecar'))}</button>
              ${cadeias.length > 1 ? `<button class="btn btn-principal" data-outra>${esc(t('outraFrase'))} →</button>` : ''}
            </div>`}
      </section>`;
    el.querySelectorAll('[data-ouvir]').forEach((b) => b.addEventListener('click', () => tocar(atual[alvo], b.dataset.lento === '1')));
    el.querySelector('[data-mais]')?.addEventListener('click', () => { n++; desenhar(true); });
    el.querySelector('[data-recomecar]')?.addEventListener('click', () => { n = 0; desenhar(true); });
    el.querySelector('[data-outra]')?.addEventListener('click', () => { c = (c + 1) % cadeias.length; n = 0; desenhar(true); });
    const marca = el.querySelector('.frase-grande mark');
    marca?.classList.add('pulsar');
    if (falar) tocar(atual[alvo]);
  }
  desenhar(false);
}
