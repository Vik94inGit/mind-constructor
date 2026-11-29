// "Download" in the presentation's ⋯ menu: the slides as they play now (the
// owner's order, hidden slides left out, the zone or types picked) as one
// HTML file that runs on its own in any browser: ← and → or the buttons step
// through it, and printing it gives one slide per page. Text only: pictures
// live behind the user's sign-in, so they stay on the map.
import type { NodeType } from "../types";
import { nodeRefId } from "./nodeType";
import type { SlideGroup } from "./presentation";

export interface ExportStrings {
  types: Record<NodeType, string>;
  prev: string;
  next: string;
  under: (parent: string) => string;
  slideCount: (current: number, total: number) => string;
  note: string;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** A string safe to use as a file name, ending in .html. */
export function presentationFileName(title: string): string {
  const base = title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${base || "presentation"}.html`;
}

export function presentationHtml(
  title: string,
  slides: SlideGroup[],
  colors: Record<NodeType, string>,
  s: ExportStrings,
): string {
  const byId = new Map(slides.flatMap((g) => [g.node, ...g.children]).map((n) => [n.nodeId, n] as const));
  const label = (n: { title?: string; text?: string }) => n.title || n.text || "";
  const sections = slides
    .map((g, i) => {
      const n = g.node;
      const parentId = nodeRefId(n.parentId);
      const parent = parentId ? byId.get(parentId) : undefined;
      const kids = g.children
        .map(
          (c) =>
            `<li style="border-color:${esc(colors[c.type])}"><span class="type" style="color:${esc(colors[c.type])}">${esc(s.types[c.type])}</span><p class="kid">${esc(label(c))}</p>${
              c.title && c.text ? `<p class="sub">${esc(c.text)}</p>` : ""
            }</li>`,
        )
        .join("");
      return `<section class="slide" data-i="${i}">${parent ? `<p class="under">↑ ${esc(s.under(label(parent)))}</p>` : ""}<span class="type big" style="color:${esc(colors[n.type])}">${esc(s.types[n.type])}</span><h2>${esc(label(n))}</h2>${
        n.title && n.text ? `<p class="sub">${esc(n.text)}</p>` : ""
      }${kids ? `<ul>${kids}</ul>` : ""}<p class="count">${esc(s.slideCount(i + 1, slides.length))}</p></section>`;
    })
    .join("\n");
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
:root{color-scheme:light dark;--bg:#fbfaf7;--ink:#1f2328;--soft:#5f6670;--line:#d9d6cf}
@media (prefers-color-scheme:dark){:root{--bg:#17191c;--ink:#eceae6;--soft:#a3a8ae;--line:#3a3d42}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
header{padding:12px 16px;display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline}header h1{margin:0;font-size:1rem}header p{margin:0;font-size:.8rem;color:var(--soft)}
.slide{display:none;min-height:calc(100vh - 140px);flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;text-align:center}
.slide.on{display:flex}
.type{font-size:.75rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase}.type.big{font-size:1rem}
h2{margin:0;max-width:900px;font-size:clamp(1.4rem,4vw,2.6rem);line-height:1.15;white-space:pre-line;overflow-wrap:anywhere}
.sub{margin:0;max-width:760px;color:var(--soft);white-space:pre-line;overflow-wrap:anywhere}.under{margin:0;color:var(--soft)}
ul{list-style:none;margin:8px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;width:100%;max-width:900px;text-align:left}
li{border:2px solid;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:6px}.kid{margin:0;font-weight:600;overflow-wrap:anywhere}
.count{margin:0;font-size:.85rem;color:var(--soft)}
nav{display:flex;justify-content:center;gap:16px;padding:16px}
button{font:inherit;font-weight:600;padding:8px 16px;border-radius:8px;border:1px solid var(--line);background:transparent;color:var(--ink);cursor:pointer}button:disabled{opacity:.4;cursor:default}
@media print{header p,nav{display:none}.slide{display:flex;min-height:auto;page-break-after:always;break-after:page;padding:48px 16px}}
</style></head>
<body>
<header><h1>${esc(title)}</h1><p>${esc(s.note)}</p></header>
<main>
${sections}
</main>
<nav><button type="button" id="prev">← ${esc(s.prev)}</button><button type="button" id="next">${esc(s.next)} →</button></nav>
<script>
(function(){var all=document.querySelectorAll(".slide"),i=0,p=document.getElementById("prev"),n=document.getElementById("next");
function show(k){i=Math.max(0,Math.min(all.length-1,k));for(var j=0;j<all.length;j++)all[j].classList.toggle("on",j===i);p.disabled=i===0;n.disabled=i>=all.length-1;}
p.onclick=function(){show(i-1)};n.onclick=function(){show(i+1)};
document.addEventListener("keydown",function(e){if(e.key==="ArrowRight"||e.key===" "){e.preventDefault();show(i+1)}else if(e.key==="ArrowLeft"){show(i-1)}});
show(0);})();
</script>
</body></html>
`;
}

/** Hands the browser `html` as a file to save. */
export function downloadHtml(fileName: string, html: string): void {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
