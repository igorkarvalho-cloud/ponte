// Ponto de entrada do app: rotas (#/inicio, #/verbo/eat, etc.) e telas principais.

import { esc, hojeISO, diaDoAno } from './util.js';
import * as db from './storage.js';
import { tradutor, idiomas } from './ui.js';
import { carregarConteudo, acharVerbo, acharBase } from './content.js';
import { cartaoFrase, ligarLeitor } from './reader.js';
import { executar, construirPratica, construirRevisao, construirDesafio } from './lesson.js';
import { montarConstrutor, montarCrescer, complementosDe, rotuloEstrutura, totalFrases } from './builder.js';
import { registrar, devidos, aprendidas } from './srs.js';
import { tocar, parar, carregarIndice, limparFrase, ICONE_SOM } from './speech.js';
import { talvezEnviar } from './relatorio.js';
import { bannerInstalar, ligarBanner, abrirInstalacao, jaInstalado } from './instalar.js';

const app = document.getElementById('app');
const LANG = { pt: 'pt-BR', en: 'en-US' };
let conteudo = null;

// ------------------------------------------------------------ início

async function iniciar() {
  aplicarTema();
  try {
    conteudo = await carregarConteudo();
  } catch (erro) {
    console.error(erro);
    app.innerHTML = `<div class="pagina centro"><p class="cartao">⚠️ Não consegui carregar o conteúdo. · Couldn't load the content.</p>
      <a class="btn btn-principal" href="./">↻</a></div>`;
    return;
  }
  const p = db.perfilAtivo();
  if (p) await carregarIndice(idiomas(p.sentido).alvo);
  window.addEventListener('hashchange', rota);
  rota();
  registrarServiceWorker();
}

function registrarServiceWorker() {
  // O service worker atrapalhava os áudios no iPhone; aqui só removemos versões antigas que ficaram instaladas.
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.update().catch(() => r.unregister()))).catch(() => {});
}

function aplicarTema() {
  // O visual padrão é o claro e colorido; o escuro só entra se a pessoa escolher nos Ajustes.
  const tema = db.perfilAtivo()?.config?.tema;
  document.documentElement.dataset.tema = tema === 'escuro' ? 'escuro' : 'claro';
}

/** Dados do perfil ativo prontos para as telas. */
function contexto() {
  const p = db.perfilAtivo();
  const { nativo, alvo } = idiomas(p.sentido);
  document.documentElement.lang = LANG[nativo];
  return { p, nativo, alvo, t: tradutor(nativo) };
}

const ir = (destino) => { location.hash = destino; };

function falar(texto, ctx, { lento = false, aoProgresso } = {}) {
  return tocar(texto, ctx.alvo, {
    velocidade: ctx.p.config.velocidade, lento, aoProgresso, vozDoAparelho: ctx.p.config.voz === 'aparelho'
  });
}

/** Todas as frases dos verbos, para escolher blocos "intrusos" na revisão. */
/** 'I am · I\'m' -> 'I am, I\'m' (a primeira coluna da tabela está sempre no idioma estudado). */
const textoTabela = (celula) => celula.replace(/\(.*?\)/g, '').replace(/·/g, ',').replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '');

const poolFrases = () => conteudo.verbos.flatMap((v) => v.frases);

// ------------------------------------------------------------ rotas

function rota() {
  parar();
  app.onclick = null;
  aplicarTema();
  const [, nome = '', arg = ''] = (location.hash || '#/').split('/');
  const perfis = db.listarPerfis();

  // ?entrada no endereço (sem outra tela pedida) também abre a tela de entrada — útil para mostrar o app a alguém.
  const pediuEntrada = new URLSearchParams(location.search).has('entrada') && !nome;
  if (nome === 'novo' || pediuEntrada || !perfis.length) return telaBoasVindas();
  if (!db.perfilAtivo()) return telaPerfis();
  talvezEnviar(db.idAtivo(), db.perfilAtivo(), conteudo);

  switch (nome) {
    case 'base': return telaBase(arg);
    case 'verbos': return telaVerbos();
    case 'verbo': return telaVerbo(arg);
    case 'praticar': return telaPraticar(arg);
    case 'revisao': return telaRevisao();
    case 'construtor': return arg ? telaEstrutura(arg) : telaConstrutor();
    case 'desafio': return telaDesafio(arg);
    case 'frases': return telaFrases();
    case 'progresso': return telaProgresso();
    case 'ajustes': return telaAjustes();
    case 'perfis': return telaPerfis();
    default: return telaInicio();
  }
}

function navegacao(ativa, t) {
  const itens = [
    ['inicio', '⌂', t('inicio')],
    ['verbos', '💬', t('verbos')],
    ['construtor', '🧩', t('construtor')],
    ['revisao', '↻', t('revisar')],
    ['progresso', '📈', t('progresso')]
  ];
  return `<nav class="nav" aria-label="Menu">
    ${itens.map(([r, icone, rotulo]) => `
      <a href="#/${r}" class="${r === ativa ? 'ativa' : ''}" ${r === ativa ? 'aria-current="page"' : ''}>
        <span aria-hidden="true">${icone}</span>${esc(rotulo)}</a>`).join('')}
  </nav>`;
}

function pagina(ativa, t, corpo) {
  app.innerHTML = `<div class="pagina">${corpo}</div>${navegacao(ativa, t)}`;
  window.scrollTo(0, 0);
}

// ------------------------------------------------------------ entrada

function telaBoasVindas() {
  const voltar = db.listarPerfis().length;
  document.documentElement.lang = 'pt-BR';
  app.innerHTML = `
    <div class="pagina boas-vindas entrada">
      ${voltar ? '<a class="voltar" href="#/perfis">←</a>' : ''}
      <span class="passos" aria-hidden="true"><i class="ativo"></i><i></i></span>
      <small class="passo-texto">Passo 1 de 2 · Step 1 of 2</small>
      <img class="marca grande" src="icons/icon.svg" alt="" aria-hidden="true">
      <h1>Ponte</h1>
      <p class="slogan" lang="pt-BR">Bem-vindo à ponte que vai levar você até a fluência.</p>
      <p class="slogan sub" lang="en">Welcome to the bridge that will take you to fluency.</p>
      <div class="escolha-idioma">
        <button type="button" class="idioma-btn idioma-br" data-sentido="en-pt">
          <span class="idioma-pt" lang="pt-BR">Quero aprender português</span>
          <span class="idioma-en" lang="en">I want to learn Portuguese</span>
        </button>
        <button type="button" class="idioma-btn idioma-us" data-sentido="pt-en">
          <span class="idioma-pt" lang="pt-BR">Quero aprender inglês</span>
          <span class="idioma-en" lang="en">I want to learn English</span>
        </button>
      </div>
      ${bannerInstalar('ambos')}
      <p class="sub centro">🔒 O progresso fica salvo só neste aparelho. · Progress stays on this device.</p>
    </div>`;
  ligarBanner(app);
  app.querySelectorAll('.idioma-btn').forEach((b) =>
    b.addEventListener('click', () => telaApresentacao(b.dataset.sentido)));
}

const APRESENTACAO = {
  // quem aprende inglês fala português, e vice-versa
  'pt-en': {
    lang: 'pt-BR',
    titulo: 'Uma palavra do criador',
    paragrafos: [
      'Olá! Eu sou o Igor e desenvolvi este app para ajudar quem quer aprender inglês ou português.',
      'Criei esta metodologia a partir da minha própria experiência. Quando comecei a aprender minha segunda língua, tive muita dificuldade, porque os apps e sites de idiomas que eu usava não eram didáticos o suficiente para eu ter o progresso que desejava.',
      'Garanto a você que, com a **metodologia dos 100 verbos**, você vai conseguir manter uma conversa em nível básico a intermediário. E, depois que a base do idioma estiver estruturada, vamos começar a construir os pilares que vão levar você à fluência.',
    ],
    papel: 'Criador do Ponte',
    nome: 'E você, como se chama?',
    placeholder: 'Seu primeiro nome',
    prazer: (n) => `Prazer, ${n}! Vamos atravessar essa ponte juntos 🌉`,
    comecar: 'Começar minha jornada 🚀',
    voltar: '← Voltar',
    passo: 'Passo 2 de 2',
  },
  'en-pt': {
    lang: 'en',
    titulo: 'A word from the creator',
    paragrafos: [
      "Hi! I'm Igor, and I built this app to help anyone who wants to learn English or Portuguese.",
      "I created this method from my own experience. When I started learning my second language, I struggled a lot, because the language apps and websites I used weren't teaching in a way that helped me make the progress I wanted.",
      "I promise that with the **100-verb method**, you'll be able to hold a conversation at a basic to intermediate level. And once the foundation of the language is in place, we'll start building the pillars that will take you to fluency.",
    ],
    papel: 'Creator of Ponte',
    nome: "And you, what's your name?",
    placeholder: 'Your first name',
    prazer: (n) => `Nice to meet you, ${n}! Let's cross this bridge together 🌉`,
    comecar: 'Start my journey 🚀',
    voltar: '← Back',
    passo: 'Step 2 of 2',
  },
};

function telaApresentacao(sentido) {
  const t = APRESENTACAO[sentido];
  document.documentElement.lang = t.lang;
  const realce = (txt) => esc(txt).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  app.innerHTML = `
    <div class="pagina boas-vindas entrada">
      <div class="topo-entrada">
        <a class="voltar" href="#" data-voltar>${esc(t.voltar)}</a>
        <span class="passo-wrap"><span class="passos" aria-hidden="true"><i></i><i class="ativo"></i></span><small class="passo-texto">${esc(t.passo)}</small></span>
      </div>
      <section class="cartao carta">
        <div class="autor">
          <span class="avatar" aria-hidden="true">I</span>
          <div><strong>Igor</strong><small>${esc(t.papel)}</small></div>
        </div>
        <h2>${esc(t.titulo)}</h2>
        ${t.paragrafos.map((p) => `<p>${realce(p)}</p>`).join('')}
        <p class="assinatura">— Igor</p>
      </section>
      <form class="cartao cartao-nome" novalidate>
        <label for="nome"><span aria-hidden="true">👋</span> ${esc(t.nome)}</label>
        <input id="nome" class="campo campo-grande" maxlength="20" autocomplete="given-name" autocapitalize="words" placeholder="${esc(t.placeholder)}" required>
        <p class="prazer" aria-live="polite"></p>
        <button class="btn btn-jornada" type="submit" disabled>${esc(t.comecar)}</button>
      </form>
    </div>`;
  window.scrollTo(0, 0);
  app.querySelector('[data-voltar]').addEventListener('click', (e) => { e.preventDefault(); telaBoasVindas(); });
  const form = app.querySelector('form');
  const campo = app.querySelector('#nome');
  const botao = form.querySelector('[type=submit]');
  const prazer = app.querySelector('.prazer');
  campo.addEventListener('input', () => {
    const n = db.limparNome(campo.value);
    botao.disabled = !n;
    prazer.textContent = n ? t.prazer(n) : '';
    prazer.classList.toggle('visivel', Boolean(n));
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = db.limparNome(campo.value);
    if (!nome) return;
    db.criarPerfil(nome, sentido);
    await carregarIndice(idiomas(sentido).alvo);
    ir('#/inicio');
    rota();
  });
}

function telaPerfis() {
  const perfis = db.listarPerfis();
  document.documentElement.lang = 'pt-BR';
  app.innerHTML = `
    <div class="pagina">
      <img class="marca pequena" src="icons/icon.svg" alt="" aria-hidden="true">
      <h1 class="centro">Ponte</h1>
      <p class="sub centro">Quem vai estudar? · Who's studying?</p>
      <ul class="lista-perfis">
        ${perfis.map((p) => `<li><button class="perfil" data-id="${esc(p.id)}">
          <span class="avatar">${esc(p.nome[0])}</span>
          <span><strong>${esc(p.nome)}</strong><small>${p.sentido === 'en-pt' ? '🇧🇷 Learning Portuguese' : '🇺🇸 Aprendendo inglês'}</small></span>
        </button></li>`).join('')}
      </ul>
      <a class="btn" href="#/novo">+ Novo perfil · New profile</a>
    </div>`;
  app.querySelectorAll('.perfil').forEach((b) => b.addEventListener('click', async () => {
    db.entrar(b.dataset.id);
    await carregarIndice(idiomas(db.perfilAtivo().sentido).alvo);
    ir('#/inicio');
    rota();
  }));
}

// ------------------------------------------------------------ início

const proximoVerbo = (p) => conteudo.verbos.find((v) => !p.verbos[v.id]) || null;
const proximaBase = (p) => conteudo.base.find((b) => !p.base[b.id]) || null;

function telaInicio() {
  const ctx = contexto();
  const { p, t, alvo, nativo } = ctx;
  const hoje = hojeISO();
  const feitos = conteudo.verbos.filter((v) => p.verbos[v.id]).length;
  const proximo = proximoVerbo(p);
  const base = proximaBase(p);
  const feitosHoje = p.dias[hoje] || 0;
  const meta = p.config.meta || 1;
  const nRevisar = devidos(p.srs, hoje).length;
  const missoes = conteudo.pessoal.missoes || [];
  const missao = missoes.length ? missoes[diaDoAno() % missoes.length] : null;
  const missaoFeita = Boolean(p.missoes?.[hoje]);
  const destino = base && !feitos ? `#/base/${base.id}` : proximo ? `#/verbo/${proximo.id}` : '#/verbos';

  pagina('inicio', t, `
    <header class="topo">
      <div>
        <h1>${esc(t('ola', { nome: p.nome }))}</h1>
        <p class="sub">${esc(t('aprendendo'))}</p>
      </div>
      <a class="btn-icone" href="#/ajustes" aria-label="${esc(t('ajustes'))}">⚙︎</a>
    </header>
    ${bannerInstalar(p.sentido === 'pt-en' ? 'pt' : 'en')}

    <a class="cartao destaque" href="${destino}">
      <strong class="promessa-titulo">${esc(t('promessaTitulo'))}</strong>
      <span class="promessa-texto">${esc(t('promessa'))}</span>
      <span class="barra clara"><span style="width:${feitos}%"></span></span>
      <small>${esc(t('verbosFeitos', { a: feitos }))}</small>
      <span class="btn btn-principal">${esc(
        base && !feitos ? `${t('passo1')} →` : proximo ? `${feitos ? t('continuarVerbo', { n: proximo.numero }) : t('comecarVerbo')} · ${proximo[alvo]} →` : t('todosVerbos')
      )}</span>
    </a>

    <section>
      <h2 class="subtitulo">${esc(t('passo1'))}</h2>
      <p class="sub">${esc(t('passo1Sub'))}</p>
      <div class="grade-base">
        ${conteudo.base.map((b, i) => `
          <a class="cartao base-item ${p.base[b.id] ? 'feito' : ''}" href="#/base/${b.id}">
            <span class="num">${p.base[b.id] ? '✓' : i + 1}</span>
            <strong>${esc(b.titulo[nativo])}</strong>
            <small>${esc(b.subtitulo[nativo])}</small>
          </a>`).join('')}
      </div>
    </section>

    <section>
      <div class="linha-entre">
        <h2 class="subtitulo">${esc(t('passo2'))}</h2>
        <a class="link-acao" href="#/verbos">${esc(t('verTodos'))} →</a>
      </div>
      <div class="cartao">
        <div class="linha-entre"><strong>${esc(t('metaHoje'))}</strong><span>${esc(t('verbosHoje', { a: Math.min(feitosHoje, meta), b: meta }))}</span></div>
        <div class="barra"><span style="width:${Math.min(100, (feitosHoje / meta) * 100)}%"></span></div>
        ${feitosHoje >= meta ? `<p class="sub ok">${esc(t('metaBatida'))}</p>` : ''}
      </div>
      <div class="faixa-verbos">
        ${conteudo.verbos.slice(Math.max(0, (proximo?.numero || 1) - 2), Math.max(0, (proximo?.numero || 1) - 2) + 8).map((v) => chipVerbo(v, p, alvo, nativo, proximo)).join('')}
      </div>
    </section>

    ${missao ? `
      <div class="cartao missao">
        <small>🎯 ${esc(t('missaoDia'))}</small>
        <button class="frase-grande link" data-missao lang="${LANG[alvo]}">${esc(limparFrase(missao[alvo]))} <span class="som-inline">${ICONE_SOM}</span></button>
        <p class="traducao">${esc(limparFrase(missao[nativo]))}</p>
        <p class="sub">${esc(missao.contexto?.[nativo] || '')}</p>
        <button class="btn ${missaoFeita ? 'feito' : ''}" data-fiz ${missaoFeita ? 'disabled' : ''}>${esc(missaoFeita ? t('feita') : t('fiz'))}</button>
      </div>` : ''}

    <a class="cartao linha-entre" href="#/revisao">
      <span>↻ <strong>${esc(t('revisar'))}</strong></span>
      <span class="sub">${esc(nRevisar === 0 ? t('nadaRevisar') : nRevisar === 1 ? t('umaRevisar') : t('paraRevisar', { n: nRevisar }))}</span>
    </a>
    <a class="cartao linha-entre" href="#/frases">
      <span>💛 <strong>${esc(t('especiais'))}</strong></span><span aria-hidden="true">→</span>
    </a>
  `);
  ligarBanner(app);

  app.querySelector('[data-missao]')?.addEventListener('click', () => falar(missao[alvo], ctx));
  app.querySelector('[data-fiz]')?.addEventListener('click', () => {
    db.atualizar((x) => { x.missoes[hoje] = true; x.dias[hoje] = x.dias[hoje] || 0; });
    telaInicio();
  });
}

function chipVerbo(v, p, alvo, nativo, proximo) {
  const feito = p.verbos[v.id];
  const atual = proximo && proximo.id === v.id;
  return `<a class="chip-verbo ${feito ? 'feito' : ''} ${atual ? 'atual' : ''}" href="#/verbo/${esc(v.id)}">
    <span class="num">${feito ? '✓' : v.numero}</span>
    <strong lang="${LANG[alvo]}">${esc(v[alvo])}</strong>
    <small>${esc(v[nativo])}</small>
  </a>`;
}

// ------------------------------------------------------------ base

function telaBase(id) {
  const ctx = contexto();
  const { t, alvo, nativo } = ctx;
  const b = acharBase(conteudo, id);
  if (!b) return ir('#/inicio');
  const i = conteudo.base.indexOf(b);
  const seguinte = conteudo.base[i + 1];
  const frases = Object.fromEntries(b.frases.map((f, k) => [`${b.id}-${k}`, f]));

  pagina('inicio', t, `
    <a class="voltar" href="#/inicio">← ${esc(t('voltarInicio'))}</a>
    <p class="rotulo">${esc(t('passo1'))} · ${i + 1}/${conteudo.base.length}</p>
    <h1>${esc(b.titulo[nativo])}</h1>
    <p class="intro">${esc(b.intro[nativo])}</p>
    <div class="cartao tabela-base">
      ${b.tabela[nativo].map(([a, c]) => `
        <button class="linha-tabela" data-falar="${esc(textoTabela(a))}">
          <span lang="${LANG[alvo]}"><span class="som-inline">${ICONE_SOM}</span> ${esc(a)}</span><span>${esc(c)}</span>
        </button>`).join('')}
    </div>
    <ul class="dicas">${b.dicas[nativo].map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
    <p class="sub">${esc(t('toqueBloco'))}</p>
    <div class="leitor">
      ${Object.entries(frases).map(([fid, f]) => cartaoFrase(f, { alvo, nativo, t, id: fid })).join('')}
    </div>
    <button class="btn btn-principal" data-entendi>✓ ${esc(seguinte ? `${t('entendi')} · ${t('proximaBase')}: ${seguinte.titulo[nativo]}` : `${t('entendi')} · ${t('irVerbos')}`)}</button>
  `);

  ligarLeitor(app.querySelector('.leitor'), frases, { alvo, nativo, tocar: (texto, o) => falar(texto, ctx, o) });
  app.querySelectorAll('[data-falar]').forEach((el) => el.addEventListener('click', () => falar(el.dataset.falar, ctx)));
  app.querySelector('[data-entendi]').addEventListener('click', () => {
    db.atualizar((x) => { x.base[b.id] = { data: hojeISO() }; x.dias[hojeISO()] = x.dias[hojeISO()] || 0; });
    ir(seguinte ? `#/base/${seguinte.id}` : `#/verbo/${conteudo.verbos[0].id}`);
  });
}

// ------------------------------------------------------------ verbos

function telaVerbos() {
  const ctx = contexto();
  const { p, t, alvo, nativo } = ctx;
  const proximo = proximoVerbo(p);
  const feitos = conteudo.verbos.filter((v) => p.verbos[v.id]).length;
  const grupos = [];
  for (let i = 0; i < conteudo.verbos.length; i += 10) grupos.push(conteudo.verbos.slice(i, i + 10));
  pagina('verbos', t, `
    <h1>${esc(t('promessaTitulo'))}</h1>
    <p class="sub">${esc(t('promessa'))}</p>
    <div class="barra"><span style="width:${feitos}%"></span></div>
    <p class="sub">${esc(t('verbosFeitos', { a: feitos }))}</p>
    ${grupos.map((g) => `
      <h2 class="subtitulo">${esc(t('grupo', { a: g[0].numero, b: g[g.length - 1].numero }))}</h2>
      <div class="grade-verbos">${g.map((v) => chipVerbo(v, p, alvo, nativo, proximo)).join('')}</div>`).join('')}
  `);
}

function telaVerbo(id) {
  const ctx = contexto();
  const { p, t, alvo, nativo } = ctx;
  const v = acharVerbo(conteudo, id);
  if (!v) return ir('#/verbos');
  const seguinte = conteudo.verbos[v.numero];
  const frases = Object.fromEntries(v.frases.map((f, k) => [`${v.id}-${k}`, f]));

  pagina('verbos', t, `
    <a class="voltar" href="#/verbos">← ${esc(t('voltarVerbos'))}</a>
    <header class="verbo-topo">
      <span class="num-grande">${v.numero}</span>
      <div>
        <h1 lang="${LANG[alvo]}">${esc(v[alvo])} <button class="btn-som btn-som-redondo" data-falar-verbo aria-label="${esc(t('ouvir'))}">${ICONE_SOM}</button></h1>
        <p class="traducao">${esc(v[nativo])}</p>
      </div>
      ${p.verbos[v.id] ? `<span class="selo-ok">✓ ${esc(t('estudado'))}</span>` : ''}
    </header>
    <div class="cartao formas">
      <small>${esc(t('formas'))}</small>
      <p lang="${LANG[alvo]}">${esc(v.formas[alvo])}</p>
    </div>
    ${v.nota?.[nativo] ? `<div class="dica"><span aria-hidden="true">💡</span> ${esc(v.nota[nativo])}</div>` : ''}
    <div class="linha-entre">
      <p class="sub">${esc(t('toqueBloco'))}</p>
      <button class="btn-mini btn-som" data-ouvir-tudo>${ICONE_SOM}<span>${esc(t('ouvirTudo'))}</span></button>
    </div>
    <div class="leitor">
      ${v.frases.map((f, k) => cartaoFrase(f, { alvo, nativo, t, id: `${v.id}-${k}`, rotulo: t('tempo.' + f.t) })).join('')}
    </div>
    <a class="btn btn-principal" href="#/praticar/${esc(v.id)}">🎙️ ${esc(t('praticar'))}</a>
    ${seguinte ? `<a class="btn" href="#/verbo/${esc(seguinte.id)}">${esc(t('proximoVerbo'))}: ${esc(seguinte[alvo])} →</a>` : ''}
  `);

  const leitor = ligarLeitor(app.querySelector('.leitor'), frases, { alvo, nativo, tocar: (texto, o) => falar(texto, ctx, o) });
  app.querySelector('[data-falar-verbo]').addEventListener('click', () => falar(v[alvo], ctx));
  const botaoTudo = app.querySelector('[data-ouvir-tudo]');
  let tocandoTudo = false;
  botaoTudo.addEventListener('click', () => {
    if (tocandoTudo) { leitor.pararTodos(); parar(); tocandoTudo = false; botaoTudo.innerHTML = `${ICONE_SOM}<span>${esc(t('ouvirTudo'))}</span>`; return; }
    tocandoTudo = true;
    botaoTudo.textContent = `■ ${t('parar')}`;
    leitor.tocarTodos((ativo) => { if (!ativo) { tocandoTudo = false; botaoTudo.innerHTML = `${ICONE_SOM}<span>${esc(t('ouvirTudo'))}</span>`; } });
  });
}

// ------------------------------------------------------------ prática e revisão

/** Salva os resultados: repetição espaçada, erros e estatísticas. */
function salvarResultados(resultados, verboId) {
  db.atualizar((p) => {
    const hoje = hojeISO();
    const porChave = new Map();
    for (const r of resultados) {
      if (!r.chave) continue;
      const atual = porChave.get(r.chave);
      porChave.set(r.chave, { r, ok: (atual ? atual.ok : true) && r.ok });
    }
    for (const [chave, { r, ok }] of porChave) {
      p.srs[chave] = registrar({ ...p.srs[chave], pt: r.par.pt, en: r.par.en, ref: r.ref }, ok, hoje);
      if (!ok) db.registrarErro(p, { ref: r.ref, tipo: r.tipo, pt: r.par.pt, en: r.par.en, resposta: r.resposta || '' });
    }
    if (verboId && !p.verbos[verboId]) {
      p.verbos[verboId] = { data: hoje };
      p.dias[hoje] = (p.dias[hoje] || 0) + 1;
    } else {
      p.dias[hoje] = p.dias[hoje] || 0;
    }
  });
}

const salvarMinha = ({ verbo, texto }) => db.atualizar((p) => {
  p.minhas.unshift({ data: hojeISO(), verbo, texto: texto.slice(0, 240) });
  if (p.minhas.length > 200) p.minhas.length = 200;
});

function telaPraticar(id) {
  const ctx = contexto();
  const v = acharVerbo(conteudo, id);
  if (!v) return ir('#/verbos');
  executar(app, construirPratica(v, ctx.alvo, ctx.t), {
    t: ctx.t, alvo: ctx.alvo, nativo: ctx.nativo, config: ctx.p.config, salvarMinha,
    aoSair: () => ir(`#/verbo/${v.id}`),
    aoTerminar: (res) => {
      salvarResultados(res, v.id);
      const seguinte = conteudo.verbos[v.numero];
      ir(seguinte ? `#/verbo/${seguinte.id}` : '#/verbos');
    }
  });
}

function telaRevisao() {
  const ctx = contexto();
  const { p, t } = ctx;
  const chaves = devidos(p.srs, hojeISO()).slice(0, 10);
  if (!chaves.length) {
    return pagina('revisao', t, `
      <h1>${esc(t('revisar'))}</h1>
      <div class="cartao centro"><p class="placar">✓</p><p>${esc(t('nadaRevisar'))}</p></div>
      <p class="sub centro">${esc(t('revisaoExplica'))}</p>`);
  }
  executar(app, construirRevisao(chaves.map((k) => [k, p.srs[k]]), ctx.alvo, poolFrases(), t), {
    t, alvo: ctx.alvo, nativo: ctx.nativo, config: p.config, salvarMinha,
    aoSair: () => ir('#/inicio'),
    aoTerminar: (res) => { salvarResultados(res, null); ir('#/inicio'); }
  });
}

// ------------------------------------------------------------ construtor

function telaConstrutor() {
  const ctx = contexto();
  const { t, alvo, nativo } = ctx;
  const c = conteudo.construtor;
  pagina('construtor', t, `
    <h1>${esc(t('construtorTitulo'))}</h1>
    <p class="sub">${esc(t('construtorIntro'))}</p>
    <p class="selo">🧩 ${esc(t('frasesPossiveis', { n: totalFrases(c) }))}</p>
    <ul class="grade-estruturas">
      ${c.estruturas.map((e) => `
        <li><a class="cartao estrutura-item" href="#/construtor/${esc(e.id)}">
          <strong lang="${LANG[alvo]}">${esc(rotuloEstrutura(e.molde[alvo]))}</strong>
          <small>${esc(rotuloEstrutura(e.molde[nativo]))}</small>
          <span class="sub">${complementosDe(e, c.verbos).length}</span>
        </a></li>`).join('')}
    </ul>`);
}

function telaEstrutura(id) {
  const ctx = contexto();
  const { t, alvo, nativo } = ctx;
  const c = conteudo.construtor;
  const e = c.estruturas.find((x) => x.id === id);
  if (!e) return ir('#/construtor');
  pagina('construtor', t, `
    <a class="voltar" href="#/construtor">← ${esc(t('construtorTitulo'))}</a>
    <h1 lang="${LANG[alvo]}">${esc(rotuloEstrutura(e.molde[alvo]))}</h1>
    <p class="traducao">${esc(rotuloEstrutura(e.molde[nativo]))}</p>
    <div class="dica"><span aria-hidden="true">💡</span> ${esc(e.dica[nativo])}</div>
    <div data-construtor></div>
    <div data-crescer></div>
    <div class="cartao">
      <p>${esc(t('desafioIntro'))}</p>
      <a class="btn btn-principal" href="#/desafio/${esc(e.id)}">🎯 ${esc(t('desafio'))}</a>
    </div>`);
  const opcoes = { alvo, nativo, t, tocar: (texto, lento) => falar(texto, ctx, { lento }) };
  montarConstrutor(app.querySelector('[data-construtor]'), e, complementosDe(e, c.verbos), opcoes);
  montarCrescer(app.querySelector('[data-crescer]'), e.crescer, opcoes);
}

function telaDesafio(id) {
  const ctx = contexto();
  const c = conteudo.construtor;
  const e = c.estruturas.find((x) => x.id === id);
  if (!e) return ir('#/construtor');
  executar(app, construirDesafio(e, complementosDe(e, c.verbos), ctx.t, 5), {
    t: ctx.t, alvo: ctx.alvo, nativo: ctx.nativo, config: ctx.p.config,
    aoSair: () => ir(`#/construtor/${e.id}`),
    aoTerminar: (res) => { salvarResultados(res, null); ir(`#/construtor/${e.id}`); }
  });
}

// ------------------------------------------------------------ frases especiais

function telaFrases() {
  const ctx = contexto();
  const { t, alvo, nativo } = ctx;
  const todas = conteudo.pessoal.frasesEspeciais || [];
  // Frases da semana: mostra N por semana e troca algumas a cada semana, girando pela lista toda.
  const porSemana = Math.min(conteudo.pessoal.porSemana || 30, todas.length);
  const troca = conteudo.pessoal.trocaPorSemana || 10;
  const semana = Math.floor((Date.now() / 864e5 + 4) / 7); // muda toda segunda-feira
  const inicio = (semana * troca) % Math.max(todas.length, 1);
  const escolhidas = Array.from({ length: porSemana }, (_, i) => (inicio + i) % todas.length);
  const frases = Object.fromEntries(escolhidas.map((k) => [`esp-${k}`, todas[k]]));
  const ehPt = alvo === 'en'; // quem aprende inglês lê a interface em português
  pagina('inicio', t, `
    <a class="voltar" href="#/inicio">← ${esc(t('voltarInicio'))}</a>
    <h1>💛 ${esc(t('especiais'))}</h1>
    <p class="sub">${ehPt ? `${porSemana} frases do dia a dia · algumas trocam toda segunda-feira` : `${porSemana} everyday phrases · some change every Monday`}</p>
    <p class="sub">${esc(t('toqueBloco'))}</p>
    <div class="leitor">${Object.entries(frases).map(([id, f]) => cartaoFrase(f, { alvo, nativo, t, id })).join('')}</div>
  `);
  ligarLeitor(app.querySelector('.leitor'), frases, { alvo, nativo, tocar: (texto, o) => falar(texto, ctx, o) });
}

// ------------------------------------------------------------ progresso

function telaProgresso() {
  const ctx = contexto();
  const { p, t, alvo, nativo } = ctx;
  const feitos = conteudo.verbos.filter((v) => p.verbos[v.id]).length;
  const baseFeita = conteudo.base.filter((b) => p.base[b.id]).length;
  const erros = p.erros.slice(0, 12);
  const minhas = p.minhas.slice(0, 30);
  const sons = [];
  pagina('progresso', t, `
    <h1>${esc(t('progresso'))}</h1>
    <div class="grade-numeros">
      <div class="cartao numero"><strong>${feitos}/100</strong><small>${esc(t('verbosEstudados'))}</small></div>
      <div class="cartao numero"><strong>${baseFeita}/${conteudo.base.length}</strong><small>${esc(t('baseFeita'))}</small></div>
      <div class="cartao numero"><strong>${aprendidas(p.srs)}</strong><small>${esc(t('frasesAprendidas'))}</small></div>
      <div class="cartao numero"><strong>${Object.keys(p.dias).length}</strong><small>${esc(t('diasEstudo'))}</small></div>
    </div>

    <h2 class="subtitulo">✍️ ${esc(t('minhasFrases'))}</h2>
    ${minhas.length ? `<ul class="lista-frases">
      ${minhas.map((m) => {
        const v = acharVerbo(conteudo, m.verbo);
        return `<li class="item-frase estatico"><span><strong lang="${LANG[alvo]}">${esc(m.texto)}</strong><small>${esc(v ? v[alvo] : '')} · ${esc(m.data)}</small></span></li>`;
      }).join('')}
    </ul>` : `<p class="cartao sub">${esc(t('nenhumaFrase'))}</p>`}

    <h2 class="subtitulo">${esc(t('errosRecentes'))}</h2>
    ${erros.length ? `<ul class="lista-frases">
      ${erros.map((er) => { sons.push(er[alvo]); return `<li><button class="item-frase" data-som="${sons.length - 1}">
        <span class="icone som-inline" aria-hidden="true">${ICONE_SOM}</span>
        <span><strong lang="${LANG[alvo]}">${esc(limparFrase(er[alvo]))}</strong><small>${esc(limparFrase(er[nativo]))}</small>
        ${er.resposta ? `<small class="riscado">${esc(t('voceDisse'))} ${esc(er.resposta)}</small>` : ''}</span>
      </button></li>`; }).join('')}
    </ul>
    <a class="btn btn-principal" href="#/revisao">↻ ${esc(t('revisar'))}</a>` : `<p class="cartao sub">${esc(t('nenhumErro'))}</p>`}
  `);
  app.onclick = (e) => {
    const b = e.target.closest('[data-som]');
    if (b) falar(sons[Number(b.dataset.som)], ctx);
  };
}

// ------------------------------------------------------------ ajustes

function telaAjustes() {
  const ctx = contexto();
  const { p, t, alvo } = ctx;
  const segmentos = (nome, valores, atual) => `<div class="segmentos" data-grupo="${nome}">
    ${valores.map(([v, rotulo]) => `<button class="${String(v) === String(atual) ? 'ativo' : ''}" data-valor="${v}">${esc(rotulo)}</button>`).join('')}
  </div>`;

  pagina('inicio', t, `
    <a class="voltar" href="#/inicio">← ${esc(t('voltarInicio'))}</a>
    <h1>${esc(t('ajustes'))}</h1>

    <section class="cartao">
      <label for="campo-nome"><strong>${esc(t('perfil'))}</strong></label>
      <div class="campo-linha">
        <input id="campo-nome" class="campo" value="${esc(p.nome)}" maxlength="20">
        <button class="btn" data-salvar-nome>✓</button>
      </div>
      <p class="sub">${esc(t('aprendendo'))}</p>
    </section>

    <section class="cartao">
      <strong>${esc(t('tema'))}</strong>
      ${segmentos('tema', [['claro', t('temaClaro')], ['escuro', t('temaEscuro')]], p.config.tema === 'escuro' ? 'escuro' : 'claro')}
      <strong>${esc(t('meta'))}</strong>
      ${segmentos('meta', [1, 2, 3].map((n) => [n, t('porDia', { n })]), p.config.meta)}
    </section>

    <section class="cartao">
      <strong>${esc(t('voz'))}</strong>
      ${segmentos('voz', [['app', t('vozApp')], ['aparelho', t('vozAparelho')]], p.config.voz)}
      <label for="velocidade"><strong>${esc(t('velocidade'))}</strong> <span data-vel>${p.config.velocidade}</span>×</label>
      <input id="velocidade" type="range" min="0.7" max="1.2" step="0.05" value="${p.config.velocidade}">
      <button class="btn" data-testar>🔊 ${esc(t('testarVoz'))}</button>
    </section>

    ${jaInstalado() ? '' : `<section class="cartao">
      <strong>📲 ${p.sentido === 'pt-en' ? 'Tela de início' : 'Home screen'}</strong>
      <p class="sub">${p.sentido === 'pt-en' ? 'Coloque o Ponte na tela de início do celular, igual a um app.' : 'Put Ponte on your home screen, just like an app.'}</p>
      <button class="btn btn-principal" data-instalar-ajustes>${p.sentido === 'pt-en' ? 'Instalar o app' : 'Install the app'}</button>
    </section>`}

    <section class="cartao">
      <strong>${esc(t('backup'))}</strong>
      <p class="sub">${esc(t('sobreBackup'))}</p>
      <button class="btn" data-exportar>⬇︎ ${esc(t('exportar'))}</button>
      <label class="btn">⬆︎ ${esc(t('importar'))}<input type="file" accept="application/json,.json" data-importar hidden></label>
      <p class="retorno" data-retorno aria-live="polite"></p>
    </section>

    <section class="cartao">
      <a class="btn" href="#/perfis" data-trocar>${esc(t('trocarPerfil'))}</a>
      <button class="btn perigo" data-apagar>${esc(t('apagarPerfil'))}</button>
    </section>
    <p class="sub centro">Ponte · 100 verbos</p>
  `);

  const $ = (s) => app.querySelector(s);
  $('[data-salvar-nome]').addEventListener('click', () => {
    const nome = db.limparNome($('#campo-nome').value);
    if (nome) { db.atualizar((x) => { x.nome = nome; }); $('#campo-nome').value = nome; }
  });
  app.querySelectorAll('.segmentos').forEach((g) => g.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const grupo = g.dataset.grupo;
    db.atualizar((x) => { x.config[grupo] = grupo === 'meta' ? Number(b.dataset.valor) : b.dataset.valor; });
    telaAjustes();
  }));
  $('#velocidade').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    $('[data-vel]').textContent = v;
    db.atualizar((x) => { x.config.velocidade = v; });
  });
  app.querySelector('[data-instalar-ajustes]')?.addEventListener('click', () => abrirInstalacao(p.sentido === 'pt-en' ? 'pt' : 'en'));
  $('[data-testar]').addEventListener('click', () => {
    const v = conteudo.verbos[0];
    falar(v.frases[0][alvo], contexto());
  });
  $('[data-exportar]').addEventListener('click', () => {
    const blob = new Blob([db.exportar()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ponte-backup-${hojeISO()}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  });
  $('[data-importar]').addEventListener('change', async (e) => {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;
    try {
      db.importar(await arquivo.text());
      $('[data-retorno]').textContent = t('importado');
      $('[data-retorno]').className = 'retorno ok';
    } catch {
      $('[data-retorno]').textContent = t('importErro');
      $('[data-retorno]').className = 'retorno aviso';
    }
  });
  $('[data-trocar]').addEventListener('click', (e) => { e.preventDefault(); db.sair(); ir('#/perfis'); rota(); });
  let confirmar = false;
  $('[data-apagar]').addEventListener('click', (e) => {
    if (!confirmar) { confirmar = true; e.currentTarget.textContent = t('confirmarApagar'); return; }
    const id = db.idAtivo();
    if (id) db.apagarPerfil(id);
    ir('#/perfis');
    rota();
  });
}

iniciar();
