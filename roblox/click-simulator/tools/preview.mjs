// Desenha as telas gravadas por tools/dump_ui e confere textos cortados, sobreposição, bordas e tamanho dos botões.
// Aproximação em HTML do layout do Roblox, com as artes e a fonte reais; não é o motor.
//   lune run tools/dump_ui ui.json && node tools/preview.mjs ui.json Montserrat.ttf <pasta de saída>
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const [dumpPath, fontPath, out] = process.argv.slice(2);
const iconDir = new URL("../../../.claude/skills/folk-toybox-ui/assets/icons/", import.meta.url);
const b64 = (path, type) => `data:${type};base64,${readFileSync(path).toString("base64")}`;
const png = (name) => b64(new URL(name, iconDir), "image/png");

const art = { 128798997810646: "var(--shadow)" };
const css = [`--shadow:url(${png("softshadow.png")})`];
for (const [, file, id] of readFileSync(new URL("ICONS.md", iconDir), "utf8").matchAll(/\| (\w+\.png) \| (\d+) \|/g)) {
  css.push(`--i${id}:url(${png(file)})`); art[id] = `var(--i${id})`;
}
// Studs e raios não vêm em PNG no kit: imitações.
const STUD = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect x="9" y="9" width="22" height="22" fill="none" stroke="#fff" stroke-width="2"/><path d="M9 31h22V9" fill="none" stroke="#000" stroke-width="2"/></svg>')}")`;
css.push(`--stud:${STUD}`);
const num = (v) => +v.toFixed(3);
const rgb = (c, t = 0) => `rgba(${c.map((v) => Math.round(v * 255)).join(",")},${num(1 - t)})`;
const px = (s, o) => `calc(${num(s * 100)}% + ${num(o)}px)`;

function html(n) {
  if (!Array.isArray(n.kids)) n.kids = []; // tabela vazia do Lune vira {}
  const p = n.p, kid = (c) => n.kids.find((k) => k.class === c)?.p;
  if (n.class === "Folder") return n.kids.map(html).join("");
  if (!p.Size || p.Visible === false || /^UI/.test(n.class)) return "";
  const st = ["position:absolute", "box-sizing:border-box"], a = p.AnchorPoint;
  st.push(`left:${px(p.Position[0], p.Position[1])}`, `top:${px(p.Position[2], p.Position[3])}`, `width:${px(p.Size[0], p.Size[1])}`, `height:${px(p.Size[2], p.Size[3])}`);
  const scale = kid("UIScale")?.Scale ?? 1;
  st.push(`transform-origin:${a[0] * 100}% ${a[1] * 100}%`, `transform:translate(${-a[0] * 100}%,${-a[1] * 100}%) scale(${scale}) rotate(${p.Rotation}deg)`, `z-index:${p.ZIndex}`);
  if (p.ClipsDescendants || n.class === "ScrollingFrame") st.push("overflow:hidden");
  if (kid("UICorner")) st.push(`border-radius:${kid("UICorner").CornerRadius[0] ? "50%" : kid("UICorner").CornerRadius[1] + "px"}`);
  const g = kid("UIGradient");
  if (p.BackgroundTransparency < 1) {
    const stops = g && (Array.isArray(g.Transparency) && g.Transparency.some((k) => k[1] > 0)
      ? g.Transparency.map(([t, v]) => `${rgb(p.BackgroundColor3, v)} ${t * 100}%`)
      : g.Color.map(([t, c]) => `${rgb(c.map((v, i) => v * p.BackgroundColor3[i]), p.BackgroundTransparency)} ${t * 100}%`));
    st.push(stops ? `background:linear-gradient(180deg,${stops})` : `background:${rgb(p.BackgroundColor3, p.BackgroundTransparency)}`);
  }
  const stroke = kid("UIStroke");
  if (stroke && stroke.ApplyStrokeMode === "Border") {
    const t = stroke.Thickness;
    st.push(stroke.BorderStrokePosition === "Inner" ? `box-shadow:inset 0 0 0 ${t}px #000` : stroke.BorderStrokePosition === "Center" ? `box-shadow:0 0 0 ${t / 2}px #000,inset 0 0 0 ${t / 2}px #000` : `box-shadow:0 0 0 ${t}px #000`);
  }
  let inner = "";
  if (n.class === "ImageLabel" && p.ImageTransparency < 1) {
    const id = p.Image.replace(/\D/g, ""), o = `opacity:${num(1 - p.ImageTransparency)}`;
    let look;
    if (p.Image.startsWith("rbxthumb")) look = "background:radial-gradient(circle at 50% 38%,#ffe0bd 0 24%,transparent 25%),radial-gradient(circle at 50% 100%,#3f7fe0 0 42%,transparent 43%),#cfe3ff;border-radius:50%";
    else if (id === "128798997810646") look = `border-style:solid;border-width:${64 * p.SliceScale}px;border-image:var(--shadow) 64 fill`;
    else if (id === "101267161684975") look = `background:repeating-conic-gradient(${rgb(p.ImageColor3)} 0 9deg,transparent 9deg 18deg);mask:radial-gradient(circle,#000 20%,transparent 70%)`;
    else if (id === "6927295847" || id === "110613161164843") look = `background:var(--stud);background-size:${p.TileSize[1] / 4}px ${p.TileSize[3] / 4}px`;
    else if (art[id]) look = `background:${art[id]} center/contain no-repeat;${p.ImageColor3[0] + p.ImageColor3[1] + p.ImageColor3[2] < 0.1 ? "filter:brightness(0)" : ""}`;
    else throw new Error("arte desconhecida: " + p.Image);
    inner += `<div style="position:absolute;inset:0;box-sizing:border-box;${o};${look}"></div>`;
  }
  if (n.class === "TextLabel" && p.Text) {
    const align = { Left: "flex-start", Right: "flex-end" }[p.TextXAlignment] ?? "center";
    // No Roblox o TextSize é a altura da linha; na Montserrat isso dá ~0,82 do font-size do CSS.
    inner += `<div class="t${p.TextTruncate === "AtEnd" ? " cut" : ""}" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:${align};white-space:${n.name === "Label" && p.TextSize === 26 && p.Text.length > 60 ? "normal" : p.TextTruncate === "AtEnd" ? "nowrap;overflow:hidden" : "nowrap"};font-size:${num(p.TextSize * 0.82)}px;color:${rgb(p.TextColor3)};opacity:${num(1 - p.TextTransparency)};-webkit-text-stroke:${stroke ? num(stroke.Thickness * 2) : 0}px #000;paint-order:stroke fill"><span>${p.Text.replace("<", "&lt;").replace(">", "&gt;")}</span></div>`;
  }
  if (n.class === "TextBox") {
    inner += `<div class=t style="position:absolute;inset:0;display:flex;align-items:center;font-size:${num(p.TextSize * 0.82)}px;color:${p.Text ? "#fff" : "#8fa0bf"};white-space:nowrap"><span>${p.Text || p.PlaceholderText}</span></div>`;
  }
  return `<div data-n="${n.name}" data-c="${n.class}" style="${st.join(";")}">${inner}${n.kids.map(html).join("")}</div>`;
}

const browser = await chromium.launch();
let bad = 0;
for (const s of JSON.parse(readFileSync(dumpPath))) {
  const page = await browser.newPage({ viewport: { width: s.w, height: s.h } });
  const touch = s.w <= 1024, small = s.h <= 500, jump = small ? [s.w - 95, s.h - 90, 70] : [s.w - 170, s.h - 210, 120];
  const area = s.hud ? `left:${s.notch}px;right:${s.notch}px;top:58px;bottom:0` : "inset:0";
  await page.setContent(`<style>@font-face{font-family:M;src:url(${b64(fontPath, "font/ttf")});font-weight:100 900}body{margin:0;font:800 16px M;${css.join(";")}}</style>
    <body><div style="position:absolute;inset:0;background:linear-gradient(#4aa3e8,#a8d8ee 45%,#5fb653 45%,#4c9a43);${s.hud ? "" : "filter:blur(6px)"}"></div>
    ${touch && s.hud ? `<div id=jump style="position:absolute;left:${jump[0]}px;top:${jump[1]}px;width:${jump[2]}px;height:${jump[2]}px;border-radius:50%;border:3px dashed #fffa;box-sizing:border-box"></div>` : ""}
    <div id=area style="position:absolute;${area}">${s.tree.kids.map(html).join("")}</div>`);
  await page.evaluate(() => document.fonts.ready);
  const issues = await page.evaluate(({ hud, touch, notch, s_id }) => {
    const found = [], box = (e) => e.getBoundingClientRect(), all = (q) => [...document.querySelectorAll(q)];
    const cross = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    for (const e of all(".t")) {
      if (e.classList.contains("cut")) continue; // o Roblox corta com reticências
      const t = box(e.firstChild), b = box(e), panel = box(e.parentElement.parentElement);
      if (t.width > b.width + 2) found.push(`texto maior que a caixa: "${e.textContent}" ${Math.round(t.width)}/${Math.round(b.width)}`);
      if (e.closest('[data-n="Gain"],[data-n="GainCopy"]')) continue;
      if (t.left < panel.left - 1 || t.right > panel.right + 1) found.push(`texto sai do painel: "${e.textContent}"`);
      for (const i of all('[data-n="Icon"]')) {
        if (i.parentElement === e.parentElement.parentElement && !/LOJA|REBIRTH|AJUSTES|CLIQUE|ADMIN/.test(e.textContent) && cross({ left: t.left, right: t.right, top: t.top + 4, bottom: t.bottom - 4 }, box(i))) found.push(`texto em cima do ícone: "${e.textContent}"`);
      }
    }
    if (touch) for (const e of all('[data-c="TextButton"]')) {
      const b = box(e);
      if (!/Tag|Warning/.test(e.dataset.n) && Math.min(b.width, b.height) < (s_id.includes("Admin") ? 27 : 43)) found.push(`botão pequeno: ${e.dataset.n} ${Math.round(b.width)}x${Math.round(b.height)}`);
    }
    const names = hud ? ["CoinBar", "Goal", "SaveWarning", "EventTag", "Banner", "OpenAdmin", "ClickButton", "TrainingTag", "OpenShop", "OpenSettings"] : ["Window"];
    const items = names.map((n) => [n, document.querySelector(`[data-n="${n}"]`)]).filter((x) => x[1]).map(([n, e]) => [n, box(e)]);
    for (const [n, b] of items) if (b.left < notch - 1 || b.top < 57 || b.right > innerWidth - notch + 1 || b.bottom > innerHeight + 1) found.push(`fora da área segura: ${n}`);
    const j = document.getElementById("jump"); if (j) items.push(["botão de pulo", box(j)]);
    for (let i = 0; i < items.length; i++) for (let k = i + 1; k < items.length; k++) {
      const pair = items[i][0] + " x " + items[k][0];
      if (pair !== "ClickButton x TrainingTag" && cross(items[i][1], items[k][1])) found.push("sobrepõe: " + pair);
    }
    return [...new Set(found)];
  }, { hud: s.hud, touch, notch: s.notch, s_id: s.id });
  bad += issues.length;
  console.log(issues.length ? "FALHA" : "ok   ", s.id, issues.join("; "));
  await page.screenshot({ path: `${out}/${s.id}.png` });
  await page.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
