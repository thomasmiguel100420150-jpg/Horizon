// Desenha a Hud em vários tamanhos de tela e confere se algo sai da tela ou se sobrepõe.
// Aproximação em HTML do layout do Roblox (UDim2, AnchorPoint, UISizeConstraint, UIListLayout); não é o motor real.
//   node tools/preview.mjs <pasta de saída>
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const out = process.argv[2] ?? ".";
const hud = JSON.parse(readFileSync(new URL("../src/gui/Hud.model.json", import.meta.url)));

const texts = {
  Coins: "999.9K moedas", Rate: "+1.2K por clique  +840/s", SaveWarning: "Studio sem DataStore: o progresso não será salvo",
  Effect: "10 → 11 cliques por segundo", Level: "Nível 10 de 50", Buy: "999.9K", Progress: "99.9K / 100K moedas",
  Info: "Zera moedas e upgrades. Seu multiplicador vai de x1 para x2, para sempre.",
};
const rgb = (c) => `rgb(${c.Color3.map((v) => Math.round(v * 255)).join(",")})`;
const px = ([s, o]) => `calc(${s * 100}% + ${o}px)`;

function html(n, state) {
  const p = n.properties ?? {};
  const kids = n.children ?? [];
  const of = (c) => kids.find((k) => k.className === c)?.properties;
  if (/^UI/.test(n.className)) return "";
  const visible = p.Visible !== false || n.name === state.open || (n.name === "SaveWarning" && state.warn);
  if (!visible) return "";
  if (n.name === state.open) p.Visible = true;
  const st = ["position:absolute", "box-sizing:border-box"];
  const pos = p.Position?.UDim2 ?? [[0, 0], [0, 0]], size = p.Size.UDim2, a = p.AnchorPoint ?? [0, 0];
  st.push(`left:${px(pos[0])}`, `top:${px(pos[1])}`, `width:${px(size[0])}`, `height:${px(size[1])}`);
  st.push(`transform:translate(${-a[0] * 100}%,${-a[1] * 100}%)`, `z-index:${p.ZIndex ?? 1}`);
  const max = of("UISizeConstraint")?.MaxSize;
  if (max) st.push(`max-width:${max[0]}px`, `max-height:${max[1]}px`);
  if (p.BackgroundColor3 && p.BackgroundTransparency !== 1) st.push(`background:${rgb(p.BackgroundColor3)}`);
  const r = of("UICorner"); if (r) st.push(`border-radius:${r.CornerRadius.UDim[1]}px`);
  const s = of("UIStroke");
  if (s && s.ApplyStrokeMode === "Border") st.push(`box-shadow:0 0 0 ${s.Thickness}px ${rgb(s.Color)}`);
  let inner = kids.map((k) => html(k, state)).join("");
  if (n.className === "ScrollingFrame") {
    const rows = kids.filter((k) => k.className === "Frame").map((k) => html(k, state).replace("position:absolute", "position:relative;flex-shrink:0")).join("");
    st.push("overflow:auto", "display:flex", "flex-direction:column", "gap:8px", "padding:8px");
    inner = rows;
  }
  if (p.TextColor3) {
    const t = texts[n.name] ?? p.Text, lim = of("UITextSizeConstraint")?.MaxTextSize ?? 100, pad = of("UIPadding") ? 6 : 0;
    const align = p.TextXAlignment === "Left" ? "flex-start" : "center";
    inner = `<span class=t data-max=${lim} style="position:absolute;inset:${pad}px;display:flex;align-items:center;justify-content:${align};text-align:${align === "center" ? "center" : "left"};color:${rgb(p.TextColor3)}">${t}</span>` + inner;
  }
  return `<div data-n="${n.name}" style="${st.join(";")}">${inner}</div>`;
}

// [nome, largura, altura, recuos seguros: esquerda, topo, direita, baixo]
const screens = [
  ["celular-deitado", 667, 375, 0, 36, 0, 0], ["celular-notch", 844, 390, 47, 36, 47, 21], ["celular-em-pe", 390, 844, 0, 90, 0, 34],
  ["celular-pequeno", 320, 568, 0, 58, 0, 0], ["tablet", 1024, 768, 0, 58, 0, 0], ["pc", 1920, 1080, 0, 58, 0, 0],
];
const browser = await chromium.launch();
let bad = 0;
for (const [name, w, h, l, t, r, b] of screens) {
  for (const state of [{ warn: true }, { open: "ShopPanel" }, { open: "RebirthPanel" }]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    const gui = JSON.parse(JSON.stringify(hud));
    // Controles do Roblox no toque: analógico à esquerda e pulo à direita, só para referência visual.
    const small = Math.min(w, h) <= 500, touch = w <= 1024;
    const jump = small ? [w - 95, h - 90, 70] : [w - 170, h - 210, 120];
    const jumpHtml = touch ? `<div id=jump style="position:absolute;left:${jump[0]}px;top:${jump[1]}px;width:${jump[2]}px;height:${jump[2]}px;border-radius:50%;border:3px dashed #fff8"></div>` : "";
    await page.setContent(`<body style="margin:0;background:#6fae6a;font:400 16px 'Arial Rounded MT Bold',Arial;font-weight:700">${jumpHtml}
      <div id=safe style="position:absolute;left:${l}px;top:${t}px;right:${r}px;bottom:${b}px">${gui.children.map((c) => html(c, state)).join("")}</div>`);
    const problems = await page.evaluate(() => {
      const issues = [], safe = document.getElementById("safe").getBoundingClientRect();
      for (const e of document.querySelectorAll(".t")) {
        let size = +e.dataset.max;
        const fits = () => { const g = document.createRange(); g.selectNodeContents(e); const q = g.getBoundingClientRect(), c = e.getBoundingClientRect(); return q.width <= c.width + 1 && q.height <= c.height + 1; };
        e.style.lineHeight = "1"; e.style.fontSize = size + "px";
        while (size > 9 && !fits()) e.style.fontSize = --size + "px";
        if (!fits()) issues.push("texto não cabe: " + e.textContent);
      }
      const box = (n) => document.querySelector(`[data-n="${n}"]`)?.getBoundingClientRect();
      for (const e of document.querySelectorAll("#safe>[data-n]")) {
        const q = e.getBoundingClientRect();
        if (q.left < safe.left - 1 || q.top < safe.top - 1 || q.right > safe.right + 1 || q.bottom > safe.bottom + 1) issues.push("fora da tela: " + e.dataset.n);
      }
      const j = document.getElementById("jump")?.getBoundingClientRect();
      const items = ["CoinBar", "SaveWarning", "Menu", "TrainingHint", "ClickButton"].map((n) => [n, box(n)]).concat([["botão de pulo", j]]).filter((x) => x[1]);
      for (let i = 0; i < items.length; i++) for (let k = i + 1; k < items.length; k++) {
        const [p, q] = [items[i][1], items[k][1]];
        if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) issues.push(`sobrepõe: ${items[i][0]} x ${items[k][0]}`);
      }
      for (const n of ["Shop", "Rebirth", "ClickButton", "Close", "Buy", "Confirm"]) { const q = box(n); if (q && Math.min(q.width, q.height) < 44) issues.push(`botão menor que 44 px: ${n}`); }
      return issues;
    });
    bad += problems.length;
    const id = `${name}-${state.open ?? "hud"}`;
    console.log(problems.length ? "FALHA" : "ok   ", id, problems.join("; "));
    await page.screenshot({ path: `${out}/${id}.png` });
    await page.close();
  }
}
await browser.close();
process.exit(bad ? 1 : 0);
