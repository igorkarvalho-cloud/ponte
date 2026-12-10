// Tudo o que o app salva fica no próprio aparelho (localStorage).
// Não existe servidor nem banco de dados.

import { hojeISO } from './util.js';

const CHAVE = 'ponte:v2';
const LIMITE_ERROS = 200;

const vazio = () => ({ versao: 1, ativo: null, perfis: {} });

let dados = carregar();

function carregar() {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (!bruto) return vazio();
    const d = JSON.parse(bruto);
    return validar(d) ? d : vazio();
  } catch {
    return vazio();
  }
}

/** Salva. Retorna false se o navegador bloquear o armazenamento. */
export function salvar() {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(dados));
    return true;
  } catch {
    return false;
  }
}

/** Confere se os dados têm o formato esperado (usado também ao importar backup). */
export function validar(d) {
  if (!d || typeof d !== 'object' || typeof d.perfis !== 'object' || d.perfis === null) return false;
  return Object.values(d.perfis).every((p) =>
    p && typeof p.nome === 'string' && p.nome.length <= 30 &&
    (p.sentido === 'en-pt' || p.sentido === 'pt-en') &&
    typeof p.srs === 'object' && Array.isArray(p.erros)
  );
}

/** Limpa o nome digitado: só o primeiro nome, até 20 letras. */
export function limparNome(nome) {
  const primeiro = String(nome || '').trim().split(/\s+/)[0] || '';
  const limpo = primeiro.replace(/[^\p{L}\p{M}'-]/gu, '').slice(0, 20);
  return limpo ? limpo[0].toUpperCase() + limpo.slice(1) : '';
}

export const listarPerfis = () =>
  Object.entries(dados.perfis).map(([id, p]) => ({ id, ...p }));

export const idAtivo = () => dados.ativo;

export const perfilAtivo = () => (dados.ativo && dados.perfis[dados.ativo] && completar(dados.perfis[dados.ativo])) || null;

export function entrar(id) {
  if (dados.perfis[id]) { dados.ativo = id; salvar(); }
}

export function sair() { dados.ativo = null; salvar(); }

export function criarPerfil(nome, sentido) {
  const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  dados.perfis[id] = {
    nome,
    sentido,
    criado: hojeISO(),
    verbos: {},       // { idDoVerbo: { data } }  — verbos estudados
    base: {},         // { idDoTopico: { data } }
    srs: {},          // { chave: { pt, en, caixa, proxima, ref } }
    erros: [],        // [{ data, ref, tipo, pt, en, resposta }]
    minhas: [],       // [{ data, verbo, texto }] — frases criadas pelo aluno
    dias: {},         // { 'AAAA-MM-DD': quantidade de verbos estudados }
    missoes: {},      // { 'AAAA-MM-DD': true }
    config: { tema: 'auto', meta: 1, velocidade: 1, voz: 'app' }
  };
  dados.ativo = id;
  salvar();
  return id;
}

export function apagarPerfil(id) {
  delete dados.perfis[id];
  if (dados.ativo === id) dados.ativo = null;
  salvar();
}

/** Altera o perfil ativo e salva. */
export function atualizar(funcao) {
  const p = perfilAtivo();
  if (!p) return;
  funcao(p);
  salvar();
}

export function registrarErro(p, erro) {
  p.erros.unshift({ data: hojeISO(), ...erro });
  if (p.erros.length > LIMITE_ERROS) p.erros.length = LIMITE_ERROS;
}

/** Garante os campos novos em perfis antigos ou importados. */
export function completar(p) {
  p.verbos ??= {}; p.base ??= {}; p.srs ??= {}; p.erros ??= []; p.minhas ??= [];
  p.dias ??= {}; p.missoes ??= {};
  p.config = { tema: 'auto', meta: 1, velocidade: 1, voz: 'app', ...(p.config || {}) };
  return p;
}

/** Gera o arquivo de backup. */
export function exportar() {
  return JSON.stringify({ app: 'ponte', exportado: new Date().toISOString(), ...dados }, null, 2);
}

/** Importa um backup. Junta os perfis com os que já existem. */
export function importar(texto) {
  if (texto.length > 2_000_000) throw new Error('grande');
  const d = JSON.parse(texto);
  if (d.app !== 'ponte' || !validar(d)) throw new Error('invalido');
  for (const [id, p] of Object.entries(d.perfis)) {
    if (/^[a-z0-9]{1,40}$/i.test(id)) dados.perfis[id] = p;
  }
  if (!dados.ativo) dados.ativo = Object.keys(d.perfis)[0] || null;
  salvar();
  return Object.keys(d.perfis).length;
}

/** Só para os testes. */
export function _redefinir() { dados = vazio(); }
