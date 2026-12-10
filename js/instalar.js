// Convite para instalar o Ponte na tela de início do celular.
// Android/Chrome: o navegador deixa o próprio app abrir a janela "Instalar".
// iPhone/iPad: a Apple não deixa um site se instalar sozinho, então mostramos o passo a passo
// (Compartilhar → Adicionar à Tela de Início).

import { esc } from './util.js';

const CHAVE = 'ponte:instalar-fechado';
let pedido = null; // evento beforeinstallprompt guardado (Android)

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  pedido = e;
  document.querySelectorAll('[data-instalar-banner]').forEach((b) => b.removeAttribute('hidden'));
});
window.addEventListener('appinstalled', () => {
  pedido = null;
  document.querySelectorAll('[data-instalar-banner]').forEach((b) => b.remove());
});

const instalado = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const ehIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const navegadorDeApp = () => /Instagram|FBAN|FBAV|Line\/|TikTok|Snapchat/i.test(navigator.userAgent);
const fechadoRecente = () => {
  try { return Date.now() - Number(localStorage.getItem(CHAVE) || 0) < 7 * 864e5; } catch { return false; }
};

const TEXTOS = {
  pt: {
    titulo: 'Instale o Ponte no seu celular',
    texto: 'Fica com ícone na tela de início, igual a um app da loja.',
    instalar: 'Instalar', como: 'Como instalar', fechar: 'Agora não',
    passosTitulo: 'Instalar no iPhone',
    passos: [
      'Abra este link no <strong>Safari</strong>.',
      'Toque em <strong>Compartilhar</strong> <span class="icone-compartilhar" aria-hidden="true"></span> (no iOS mais novo, ele fica dentro do botão <strong>⋯</strong>).',
      'Role e toque em <strong>Adicionar à Tela de Início</strong>.',
      'Toque em <strong>Adicionar</strong>. Pronto: o ícone do Ponte aparece com seus outros apps. 🎉'
    ],
    appAberto: 'Você abriu o link dentro de outro app. Toque nos <strong>⋯</strong> e escolha <strong>Abrir no navegador</strong> para conseguir instalar.',
    ok: 'Entendi'
  },
  en: {
    titulo: 'Install Ponte on your phone',
    texto: 'Get an icon on your home screen, just like an app from the store.',
    instalar: 'Install', como: 'How to install', fechar: 'Not now',
    passosTitulo: 'Install on iPhone',
    passos: [
      'Open this link in <strong>Safari</strong>.',
      'Tap <strong>Share</strong> <span class="icone-compartilhar" aria-hidden="true"></span> (on newer iOS it is inside the <strong>⋯</strong> button).',
      'Scroll and tap <strong>Add to Home Screen</strong>.',
      'Tap <strong>Add</strong>. Done: the Ponte icon shows up next to your other apps. 🎉'
    ],
    appAberto: 'You opened the link inside another app. Tap <strong>⋯</strong> and choose <strong>Open in browser</strong> to install.',
    ok: 'Got it'
  }
};

/** HTML do banner. idioma: 'pt', 'en' ou 'ambos' (tela de entrada). */
export function bannerInstalar(idioma) {
  if (instalado() || fechadoRecente()) return '';
  const ios = ehIOS();
  const t = TEXTOS[idioma === 'en' ? 'en' : 'pt'];
  const t2 = idioma === 'ambos' ? TEXTOS.en : null;
  // No Android o banner só aparece quando o navegador confirma que dá para instalar.
  const escondido = !ios && !pedido ? 'hidden' : '';
  return `
    <aside class="cartao banner-instalar" data-instalar-banner data-idioma="${esc(idioma)}" ${escondido}>
      <img src="icons/icon-192.png" alt="" aria-hidden="true">
      <div class="banner-texto">
        <strong>📲 ${esc(t.titulo)}</strong>
        <small>${esc(t.texto)}${t2 ? `<br><span lang="en">${esc(t2.titulo)}</span>` : ''}</small>
        <div class="banner-botoes">
          <button type="button" class="btn-instalar" data-instalar>${esc(ios ? t.como : t.instalar)}${t2 ? ` · ${esc(ios ? t2.como : t2.instalar)}` : ''}</button>
          <button type="button" class="btn-fechar-banner" data-fechar-banner aria-label="${esc(t.fechar)}">✕</button>
        </div>
      </div>
    </aside>`;
}

/** Liga os botões do banner (chamar depois de colocar o HTML na tela). */
export function ligarBanner(raiz) {
  const banner = raiz.querySelector('[data-instalar-banner]');
  if (!banner) return;
  const idioma = banner.dataset.idioma;
  banner.querySelector('[data-fechar-banner]').addEventListener('click', () => {
    try { localStorage.setItem(CHAVE, String(Date.now())); } catch { /* ok */ }
    banner.remove();
  });
  banner.querySelector('[data-instalar]').addEventListener('click', async () => {
    if (pedido) {
      pedido.prompt();
      const { outcome } = await pedido.userChoice;
      pedido = null;
      if (outcome === 'accepted') banner.remove();
      return;
    }
    mostrarPassos(idioma === 'en' ? 'en' : idioma === 'ambos' && !navigator.language.startsWith('pt') ? 'en' : 'pt');
  });
}

function mostrarPassos(idioma) {
  const t = TEXTOS[idioma];
  const caixa = document.createElement('div');
  caixa.className = 'folha-fundo';
  caixa.innerHTML = `
    <div class="folha" role="dialog" aria-modal="true" aria-labelledby="titulo-instalar">
      <img class="marca pequena" src="icons/icon.svg" alt="" aria-hidden="true">
      <h2 id="titulo-instalar">${esc(t.passosTitulo)}</h2>
      ${navegadorDeApp() ? `<p class="dica">${t.appAberto}</p>` : ''}
      <ol class="passos-instalar">${t.passos.map((p) => `<li>${p}</li>`).join('')}</ol>
      <button type="button" class="btn btn-principal" data-ok>${esc(t.ok)}</button>
    </div>`;
  const fechar = () => caixa.remove();
  caixa.addEventListener('click', (e) => { if (e.target === caixa) fechar(); });
  caixa.querySelector('[data-ok]').addEventListener('click', fechar);
  document.body.append(caixa);
  caixa.querySelector('[data-ok]').focus();
}
