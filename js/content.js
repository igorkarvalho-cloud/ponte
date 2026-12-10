// Carrega o conteúdo dos arquivos JSON da pasta "conteudo".
// Para adicionar conteúdo novo, basta editar esses arquivos.

let cache = null;

async function lerJSON(caminho) {
  const resposta = await fetch(caminho, { cache: 'no-cache' });
  if (!resposta.ok) throw new Error(`Não consegui abrir ${caminho} (${resposta.status})`);
  return resposta.json();
}

export async function carregarConteudo() {
  if (cache) return cache;
  const [indice, base, construtor] = await Promise.all([
    lerJSON('conteudo/verbos/indice.json'),
    lerJSON('conteudo/base.json'),
    lerJSON('conteudo/construtor.json')
  ]);
  const arquivos = await Promise.all(indice.arquivos.map((a) => lerJSON(`conteudo/verbos/${a}`)));
  const verbos = arquivos.flatMap((a) => a.verbos).map((v, i) => ({ ...v, numero: i + 1 }));
  let pessoal = { frasesEspeciais: [], missoes: [] };
  try { pessoal = await lerJSON('conteudo/pessoal.json'); } catch { /* opcional */ }
  cache = { verbos, base: base.topicos, construtor, pessoal };
  return cache;
}

export const acharVerbo = (conteudo, id) => conteudo.verbos.find((v) => v.id === id);
export const acharBase = (conteudo, id) => conteudo.base.find((b) => b.id === id);
