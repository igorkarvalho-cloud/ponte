// Envia para a planilha do criador quem está usando o app e quando.
// Só manda o mínimo: um código do aparelho/perfil, o primeiro nome, o idioma e números de progresso.
// Envia no máximo uma vez por dia por perfil, e de novo só se o progresso mudar.
//
// TODO (antes de divulgar ao público): mostrar na tela de entrada o aviso de que
// o nome e os dias de acesso são enviados ao criador (transparência / LGPD).

import { PLANILHA_URL } from './config.js';
import { hojeISO } from './util.js';

const CHAVE = 'ponte:relatorio';

function lerEnviados() {
  try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch { return {}; }
}

/** Chamado ao abrir qualquer tela. Decide se precisa avisar a planilha. */
export function talvezEnviar(id, p, conteudo) {
  if (!PLANILHA_URL || !id || !p) return;
  const verbos = conteudo.verbos.filter((v) => p.verbos[v.id]).length;
  const base = conteudo.base.filter((b) => p.base[b.id]).length;
  const dias = Object.keys(p.dias).length;
  const hoje = hojeISO();
  const enviados = lerEnviados();
  const antes = enviados[id];
  if (antes && antes.dia === hoje && antes.verbos === verbos && antes.base === base) return;

  const evento = !antes ? 'cadastro' : antes.dia !== hoje ? 'acesso' : 'progresso';
  const dados = {
    id, evento,
    nome: p.nome,
    aprendendo: p.sentido === 'pt-en' ? 'inglês' : 'português',
    cadastro: p.criado,
    verbos, base, dias,
    dia: hoje
  };
  // marca antes de enviar, para duas telas abertas em sequência não mandarem o mesmo aviso duas vezes
  const guardar = (valor) => {
    if (valor) enviados[id] = valor; else delete enviados[id];
    try { localStorage.setItem(CHAVE, JSON.stringify(enviados)); } catch { /* sem espaço */ }
  };
  guardar({ dia: hoje, verbos, base });
  // text/plain + no-cors: o Google Apps Script recebe sem precisar de permissão extra do navegador.
  fetch(PLANILHA_URL, {
    method: 'POST', mode: 'no-cors', keepalive: true,
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(dados)
  }).catch(() => guardar(antes)); // sem internet: desfaz a marca e tenta de novo na próxima tela
}
