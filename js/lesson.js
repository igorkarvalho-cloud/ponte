// Prática: ouvir e repetir, montar a frase com os blocos, criar a sua frase.
// Sem pontos nem "vidas": o aluno vê a frase certa e segue em frente.

import { esc, embaralhar, sortear } from './util.js';
import { corrigir, semelhanca, conferirFala } from './check.js';
import { tocar, ouvir, temMicrofone, parar, limparFrase, ICONE_SOM } from './speech.js';
import { blocosDe } from './reader.js';

const LANG = { pt: 'pt-BR', en: 'en-US' };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- motor

/**
 * Mostra as telas em sequência dentro de `el`.
 * ctx = { t, alvo, nativo, config, aoSair, aoTerminar, salvarMinha }
 */
export function executar(el, telas, ctx) {
  const { t } = ctx;
  let indice = 0;
  const resultados = [];

  const opcoesVoz = (lento) => ({ velocidade: ctx.config.velocidade, lento, vozDoAparelho: ctx.config.voz === 'aparelho' });

  function mostrar() {
    parar();
    const tela = telas[indice];
    el.innerHTML = `
      <div class="licao">
        <header class="licao-topo">
          <button class="btn-icone" data-acao="sair" aria-label="${esc(t('sair'))}">✕</button>
          <p class="rotulo">${esc(t('passos.' + tela.passo))}</p>
          <span class="contador">${indice + 1}/${telas.length}</span>
        </header>
        <section class="licao-corpo"></section>
        <footer class="rodape" aria-live="polite"></footer>
      </div>`;
    const corpo = el.querySelector('.licao-corpo');
    const rodape = el.querySelector('.rodape');

    const api = {
      t, alvo: ctx.alvo, nativo: ctx.nativo, resultados, ctx, corpo,
      tocar: (texto, lento = false, aoProgresso) => tocar(texto, ctx.alvo, { ...opcoesVoz(lento), aoProgresso }),
      rodape(html) { rodape.innerHTML = html; },
      botaoContinuar(rotulo = t('continuar')) {
        rodape.innerHTML = `<button class="btn btn-principal" data-acao="proxima">${esc(rotulo)}</button>`;
      },
      responder(ok, info = {}) {
        resultados.push({ ok, ...info });
        const classe = info.quase ? 'quase' : ok ? 'certo' : 'errado';
        const titulo = info.quase ? t('quase') : info.acentos ? t('acentos') : ok ? t('certo') : t('errado');
        const correta = info.par ? limparFrase(info.par[ctx.alvo]) : '';
        rodape.innerHTML = `
          <div class="feedback ${classe}">
            <strong>${esc(titulo)}</strong>
            ${correta ? `<p lang="${LANG[ctx.alvo]}">${esc(correta)}</p>` : ''}
            ${info.par ? `<p class="sub">${esc(limparFrase(info.par[ctx.nativo]))}</p>` : ''}
          </div>
          <button class="btn btn-principal" data-acao="proxima">${esc(t('continuar'))}</button>`;
        if (correta) api.tocar(correta);
      },
      proxima
    };

    el.onclick = (e) => {
      const b = e.target.closest('[data-acao]');
      if (!b || !el.contains(b)) return;
      if (b.dataset.acao === 'sair') { parar(); ctx.aoSair(); }
      if (b.dataset.acao === 'proxima') proxima();
    };

    tela.render(corpo, api);
    window.scrollTo(0, 0);
  }

  function proxima() {
    indice++;
    if (indice < telas.length) mostrar();
    else { parar(); ctx.aoTerminar(resultados); }
  }

  mostrar();
}

// ------------------------------------------------------------ pedaços

function fraseEmBlocos(texto, alvo) {
  return `<p class="frase-grande frase-blocos" lang="${LANG[alvo]}">${blocosDe(texto)
    .map((b, i) => `<span class="bloco-txt" data-i="${i}">${esc(b)}</span>`).join(' ')}</p>`;
}

function ligarMicrofone(api, botao, aoOuvir) {
  if (!botao) return;
  botao.addEventListener('click', async () => {
    const original = botao.innerHTML;
    botao.disabled = true;
    botao.innerHTML = `🎙️ ${esc(api.t('ouvindo'))}`;
    try {
      aoOuvir(await ouvir(api.alvo), null);
    } catch (erro) {
      aoOuvir([], erro.message === 'negado' ? api.t('micNegado') : erro.message === 'silencio' ? api.t('micSilencio') : api.t('micErro'));
    } finally {
      botao.disabled = false;
      botao.innerHTML = original;
    }
  });
}

// ------------------------------------------------------------ telas

/** Ouça e repita (shadowing): a frase toda e, depois, pedaço por pedaço. */
export function telaRepetir(par) {
  return {
    passo: 'repetir',
    render(corpo, api) {
      const { alvo, nativo, t } = api;
      const blocos = blocosDe(par[alvo]);
      const mic = temMicrofone();
      corpo.innerHTML = `
        <p class="instrucao">${esc(t('repetirExplica'))}</p>
        <div class="cartao">
          ${fraseEmBlocos(par[alvo], alvo)}
          <p class="traducao">${esc(limparFrase(par[nativo]))}</p>
          <div class="audio">
            <button class="btn btn-audio btn-som" data-ouvir>${ICONE_SOM}<span>${esc(t('ouvir'))}</span></button>
            <button class="btn btn-audio btn-lento" data-lento>🐢</button>
            <button class="btn btn-audio" data-pedacos>${esc(t('pedacos'))}</button>
          </div>
          ${mic ? `<button class="btn btn-mic" data-mic>🎙️ ${esc(t('falarBtn'))}</button>` : ''}
          <p class="retorno" aria-live="polite">${mic ? '' : esc(t('semMic'))}</p>
        </div>`;
      const spans = corpo.querySelectorAll('.bloco-txt');
      const marcar = (i) => spans.forEach((s, k) => s.classList.toggle('falando', k === i));
      const pesos = blocos.map((b) => b.length + 2);
      const total = pesos.reduce((a, b) => a + b, 0);
      const progresso = (f) => { let s = 0; marcar(f >= 1 ? -1 : pesos.findIndex((p) => (s += p) / total > f)); };

      corpo.querySelector('[data-ouvir]').addEventListener('click', () => api.tocar(par[alvo], false, progresso));
      corpo.querySelector('[data-lento]').addEventListener('click', () => api.tocar(par[alvo], true, progresso));
      corpo.querySelector('[data-pedacos]').addEventListener('click', async () => {
        for (let i = 0; i < blocos.length; i++) {
          if (!corpo.isConnected) return;
          marcar(i);
          await api.tocar(blocos[i], true);
          await espera(900 + blocos[i].length * 45);
        }
        marcar(-1);
        if (corpo.isConnected) api.tocar(par[alvo], false, progresso);
      });
      const retorno = corpo.querySelector('.retorno');
      ligarMicrofone(api, corpo.querySelector('[data-mic]'), (alternativas, erro) => {
        if (erro) { retorno.textContent = erro; retorno.className = 'retorno'; return; }
        // Só conta como certo se a frase falada for exatamente a pedida (qualquer alternativa do reconhecedor).
        const alvoTexto = limparFrase(par[alvo]);
        const conferidas = alternativas.map((a) => ({ a, c: conferirFala(a, alvoTexto, alvo), s: semelhanca(a, alvoTexto, alvo) }));
        const certa = conferidas.find((x) => x.c.certo);
        const melhor = certa || conferidas.sort((x, y) => y.s - x.s)[0];
        const pintar = (lista) => lista.map((w) => (w.ok ? esc(w.p) : `<mark class="palavra-errada">${esc(w.p)}</mark>`)).join(' ');
        retorno.className = 'retorno ' + (certa ? 'ok' : 'erro');
        retorno.innerHTML = certa
          ? `${esc(t('ouvimos', { t: certa.a }))} — ${esc(t('muitoBem'))}`
          : `<strong>✗ ${esc(t('falaErrada'))}</strong><br>${esc(t('voceDisse'))} “${pintar(melhor?.c.dito ?? [])}”<br>${esc(t('fraseCerta'))} “${pintar(melhor?.c.esperado ?? [])}”`;
      });
      api.botaoContinuar(mic ? t('continuar') : t('falei'));
      api.tocar(par[alvo], false, progresso);
    }
  };
}

/** Monte a frase: os blocos aparecem embaralhados. */
export function telaMontar(par, chave, ref, intruso = '') {
  return {
    passo: 'montar',
    render(corpo, api) {
      const { alvo, nativo, t } = api;
      const certos = blocosDe(par[alvo]);
      const extra = intruso && !certos.includes(intruso) ? [intruso] : [];
      let banco = embaralhar([...certos, ...extra]).map((texto, id) => ({ texto, id }));
      if (banco.length > 1 && banco.slice(0, certos.length).map((b) => b.texto).join('|') === certos.join('|')) {
        banco = [...banco.slice(1), banco[0]];
      }
      const escolhidos = [];
      let respondido = false;

      corpo.innerHTML = `
        <p class="instrucao">${esc(t('comoSeDiz'))}</p>
        <p class="frase-grande nativa" lang="${LANG[nativo]}">${esc(limparFrase(par[nativo]))}</p>
        <div class="resposta-blocos" lang="${LANG[alvo]}"></div>
        <p class="instrucao pequena">${esc(t('toqueBlocos'))}</p>
        <div class="banco" lang="${LANG[alvo]}"></div>`;
      const linha = corpo.querySelector('.resposta-blocos');
      const areaBanco = corpo.querySelector('.banco');
      api.rodape(`<button class="btn btn-principal" data-verificar disabled>${esc(t('verificar'))}</button>`);
      const verificar = corpo.parentElement.querySelector('[data-verificar]');

      function desenhar() {
        linha.innerHTML = escolhidos.map((b) => `<button class="bloco" data-id="${b.id}">${esc(b.texto)}</button>`).join('') || '<span class="vazio">…</span>';
        areaBanco.innerHTML = banco.map((b) => `<button class="bloco" data-id="${b.id}" ${escolhidos.includes(b) ? 'disabled' : ''}>${esc(b.texto)}</button>`).join('');
        verificar.disabled = escolhidos.length === 0;
      }
      areaBanco.addEventListener('click', (e) => {
        const b = e.target.closest('.bloco');
        if (!b || b.disabled || respondido) return;
        const bloco = banco.find((x) => x.id === Number(b.dataset.id));
        escolhidos.push(bloco);
        api.tocar(bloco.texto);
        desenhar();
      });
      linha.addEventListener('click', (e) => {
        const b = e.target.closest('.bloco');
        if (!b || respondido) return;
        const i = escolhidos.findIndex((x) => x.id === Number(b.dataset.id));
        if (i >= 0) escolhidos.splice(i, 1);
        desenhar();
      });
      verificar.addEventListener('click', () => {
        respondido = true;
        const resposta = escolhidos.map((b) => b.texto).join(' ');
        const ok = corrigir(resposta, certos.join(' '), alvo).resultado === 'certo';
        linha.classList.add(ok ? 'ok' : 'erro');
        api.responder(ok, { chave, par, tipo: 'montar', resposta, ref });
      });
      desenhar();
    }
  };
}

/** Escrever (ou falar) a frase sozinho — usado no desafio do construtor. */
export function telaEscrever(par, chave, ref) {
  return {
    passo: 'desafio',
    render(corpo, api) {
      const { alvo, nativo, t } = api;
      const mic = temMicrofone();
      corpo.innerHTML = `
        <p class="instrucao">${esc(t('comoSeDiz'))}</p>
        <p class="frase-grande nativa" lang="${LANG[nativo]}">${esc(limparFrase(par[nativo]))}</p>
        <label class="instrucao pequena" for="campo-resposta">${esc(t('escrevaEm'))}</label>
        <div class="campo-linha">
          <input id="campo-resposta" class="campo" lang="${LANG[alvo]}" autocomplete="off" autocapitalize="sentences" spellcheck="false" maxlength="200">
          ${mic ? `<button class="btn-icone btn-mic-peq" data-mic aria-label="${esc(t('falarBtn'))}">🎙️</button>` : ''}
        </div>
        <p class="retorno" aria-live="polite"></p>`;
      const campo = corpo.querySelector('#campo-resposta');
      const retorno = corpo.querySelector('.retorno');
      api.rodape(`<button class="btn btn-principal" data-verificar disabled>${esc(t('verificar'))}</button>`);
      const verificar = corpo.parentElement.querySelector('[data-verificar]');
      campo.addEventListener('input', () => { verificar.disabled = !campo.value.trim(); });
      campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && campo.value.trim()) verificar.click(); });
      ligarMicrofone(api, corpo.querySelector('[data-mic]'), (alternativas, erro) => {
        if (erro) { retorno.textContent = erro; return; }
        const alvoTexto = limparFrase(par[alvo]);
        const certa = alternativas.find((a) => conferirFala(a, alvoTexto, alvo).certo);
        const melhor = certa ?? alternativas.map((a) => ({ a, s: semelhanca(a, alvoTexto, alvo) })).sort((x, y) => y.s - x.s)[0]?.a;
        if (melhor) { campo.value = melhor; falado = melhor; verificar.disabled = false; }
      });
      let falado = null; // texto que veio do microfone: falando, a frase tem que ser exata
      verificar.addEventListener('click', () => {
        campo.disabled = true;
        const c = corrigir(campo.value, limparFrase(par[alvo]), alvo);
        if (falado !== null && campo.value === falado && c.resultado === 'quase') c.resultado = 'errado';
        api.responder(c.resultado !== 'errado', {
          chave, par, tipo: 'escrever', resposta: campo.value.trim(), ref,
          quase: c.resultado === 'quase', acentos: c.acentos
        });
      });
      setTimeout(() => campo.focus(), 50);
    }
  };
}

/** Sua vez: o aluno cria uma frase sobre a própria vida. Não tem certo ou errado. */
export function telaSuaVez(verbo, exemplo) {
  return {
    passo: 'suaVez',
    render(corpo, api) {
      const { alvo, nativo, t, ctx } = api;
      const mic = temMicrofone();
      corpo.innerHTML = `
        <h2 class="pergunta-sua-vez">${esc(t('suaVezPergunta', { v: verbo[alvo] }))}</h2>
        <p class="sub">${esc(t('suaVezDica'))}</p>
        <div class="cartao exemplo-sua-vez">
          <small>${esc(t('exemploPara'))}</small>
          <p lang="${LANG[alvo]}"><strong>${esc(limparFrase(exemplo[alvo]))}</strong></p>
          <p class="sub">${esc(limparFrase(exemplo[nativo]))}</p>
        </div>
        <div class="campo-linha">
          <textarea id="minha-frase" class="campo" rows="3" lang="${LANG[alvo]}" maxlength="240" autocapitalize="sentences"></textarea>
          ${mic ? `<button class="btn-icone btn-mic-peq" data-mic aria-label="${esc(t('falarBtn'))}">🎙️</button>` : ''}
        </div>
        <p class="retorno" aria-live="polite"></p>`;
      const campo = corpo.querySelector('#minha-frase');
      const retorno = corpo.querySelector('.retorno');
      ligarMicrofone(api, corpo.querySelector('[data-mic]'), (alternativas, erro) => {
        if (erro) { retorno.textContent = erro; return; }
        if (alternativas[0]) campo.value = alternativas[0];
      });
      api.rodape(`
        <button class="btn btn-principal" data-salvar>${esc(t('salvarFrase'))}</button>
        <button class="btn" data-acao="proxima">${esc(t('pular'))}</button>`);
      corpo.parentElement.querySelector('[data-salvar]').addEventListener('click', () => {
        const texto = campo.value.trim();
        if (texto) { ctx.salvarMinha?.({ verbo: verbo.id, texto }); retorno.textContent = t('fraseSalva'); retorno.className = 'retorno ok'; }
        setTimeout(() => api.proxima(), texto ? 500 : 0);
      });
    }
  };
}

/** Resumo no fim: as correções aparecem todas juntas aqui. */
export function telaResumo(titulo) {
  return {
    passo: 'resumo',
    render(corpo, api) {
      const { alvo, nativo, t, resultados } = api;
      const avaliados = resultados.filter((r) => r.chave);
      const acertos = avaliados.filter((r) => r.ok).length;
      const erros = avaliados.filter((r) => !r.ok);
      corpo.innerHTML = `
        <div class="cartao centro">
          <p class="placar">✓</p>
          <h2>${esc(titulo)}</h2>
          ${avaliados.length ? `<p class="sub">${esc(t('resultado', { a: acertos, b: avaliados.length }))}</p>` : ''}
        </div>
        ${erros.length ? `
          <ul class="lista-frases">
            ${erros.map((r, i) => `
              <li><button class="item-frase" data-erro="${i}">
                <span class="icone" aria-hidden="true">🔊</span>
                <span><strong lang="${LANG[alvo]}">${esc(limparFrase(r.par[alvo]))}</strong><small>${esc(limparFrase(r.par[nativo]))}</small></span>
              </button></li>`).join('')}
          </ul>
          <p class="instrucao pequena">${esc(t('vaiVoltar'))}</p>` : ''}`;
      corpo.querySelectorAll('[data-erro]').forEach((b) => b.addEventListener('click', () => api.tocar(erros[Number(b.dataset.erro)].par[alvo])));
      api.botaoContinuar(t('concluir'));
    }
  };
}

// ------------------------------------------------------------ montagem

/** Bloco de outra frase para usar como "intruso" no exercício de montar. */
function intrusoDe(outras, alvo, frase) {
  const meus = new Set(blocosDe(frase[alvo]));
  const candidatos = outras.flatMap((o) => blocosDe(o[alvo])).filter((b) => !meus.has(b) && b.split(' ').length <= 3);
  return candidatos.length ? sortear(candidatos, 1)[0] : '';
}

/** Prática de um verbo: 3× ouvir e repetir, 3× montar, e a sua frase. */
export function construirPratica(verbo, alvo, t) {
  const frases = verbo.frases.map((f, i) => ({ ...f, i }));
  const repetir = sortear(frases, 3);
  const montar = frases.filter((f) => !repetir.includes(f));
  const telas = [];
  for (let k = 0; k < 3; k++) {
    telas.push(telaRepetir(repetir[k]));
    const m = montar[k];
    telas.push(telaMontar(m, `${verbo.id}:${m.i}`, verbo.id, intrusoDe(frases.filter((f) => f !== m), alvo, m)));
  }
  telas.push(telaSuaVez(verbo, sortear(frases, 1)[0]));
  telas.push(telaResumo(t('resumoVerbo', { v: verbo[alvo] })));
  return telas;
}

/** Revisão: monta de novo as frases "vencidas" da repetição espaçada. */
export function construirRevisao(itens, alvo, pool, t) {
  return [
    ...itens.map(([chave, item]) => telaMontar({ pt: item.pt, en: item.en }, chave, item.ref, intrusoDe(sortear(pool, 3), alvo, item))),
    telaResumo(t('revisaoFim'))
  ];
}

/** Desafio do construtor: montar sozinho, sem ver as peças. */
export function construirDesafio(estrutura, complementos, t, quantidade = 5) {
  return [
    ...sortear(complementos, Math.min(quantidade, complementos.length)).map((c) => {
      const par = { pt: estrutura.molde.pt.replace('{x}', c.pt), en: estrutura.molde.en.replace('{x}', c.en) };
      return telaEscrever(par, `c:${estrutura.id}:${c.en}`, 'construtor');
    }),
    telaResumo(t('revisaoFim'))
  ];
}
