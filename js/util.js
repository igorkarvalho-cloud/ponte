// Funções pequenas usadas em todo o app.

/** Escapa texto antes de colocar no HTML (evita XSS com o nome digitado). */
export function esc(texto) {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Embaralha uma cópia do array (Fisher–Yates). */
export function embaralhar(lista, aleatorio = Math.random) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Pega n itens aleatórios diferentes. */
export function sortear(lista, n, aleatorio = Math.random) {
  return embaralhar(lista, aleatorio).slice(0, n);
}

/** Data local no formato AAAA-MM-DD. */
export function hojeISO(data = new Date()) {
  const a = data.getFullYear();
  const m = String(data.getMonth() + 1).padStart(2, '0');
  const d = String(data.getDate()).padStart(2, '0');
  return `${a}-${m}-${d}`;
}

/** Soma dias a uma data AAAA-MM-DD. */
export function somarDias(iso, dias) {
  const [a, m, d] = iso.split('-').map(Number);
  const data = new Date(a, m - 1, d + dias);
  return hojeISO(data);
}

/** Número do dia no ano (para escolher a missão do dia). */
export function diaDoAno(data = new Date()) {
  const inicio = new Date(data.getFullYear(), 0, 0);
  return Math.floor((data - inicio) / 86400000);
}

/** Preenche um molde "Eu sou {x}." com uma peça. */
export function preencher(molde, peca) {
  return molde.replace('{x}', peca);
}
