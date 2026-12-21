// Faz o Node carregar os scripts do mod trocando o Minecraft pelo mundo de mentira.
// O "?v=N" passa de arquivo em arquivo: cada teste ganha uma cópia zerada de tudo.
const FALSOS = {
  "@minecraft/server": new URL("./minecraft_falso.mjs", import.meta.url).href,
  "@minecraft/server-ui": new URL("./janelas_falsas.mjs", import.meta.url).href,
};

export async function resolve(nome, contexto, proximo) {
  const vez = contexto.parentURL && new URL(contexto.parentURL).search;
  const alvo = FALSOS[nome] ?? (nome.startsWith(".") ? new URL(nome, contexto.parentURL).href : undefined);
  if (!alvo) return proximo(nome, contexto);
  return { url: alvo.includes("?") ? alvo : alvo + (vez ?? ""), format: "module", shortCircuit: true };
}

export async function load(url, contexto, proximo) {
  return proximo(url, contexto.format === "module" ? contexto : { ...contexto });
}
