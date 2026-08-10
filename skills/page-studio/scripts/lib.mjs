import { createReadStream } from "node:fs";
import {
  access,
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  writeFile
} from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import crypto from "node:crypto";

import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import mime from "mime-types";

export const DEFAULT_SITE_CONFIG = { uploadPrefix: "page-studio", siteDir: "./output" };
const MARKDOWN_EXTENSIONS = new Set([".md", ".markdown", ".mdx"]);

export function parseArgs(argv) {
  const parsed = {};

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) continue;

    const key = token.slice(2);
    const value = argv[index + 1];

    if (value == null || value.startsWith("--")) {
      parsed[key] = true;
      continue;
    }

    if (key === "asset" || key === "tag") {
      if (!Array.isArray(parsed[key])) parsed[key] = [];
      parsed[key].push(value);
    } else {
      parsed[key] = value;
    }

    index += 1;
  }

  return parsed;
}

export async function loadConfig(explicitPath, cwd = process.cwd()) {
  const SKILL_ROOT = path.resolve(import.meta.dirname, "..");

  const searchPaths = explicitPath
    ? [path.resolve(explicitPath)]
    : [
        path.join(cwd, "config", "publish.config.json"),
        path.join(SKILL_ROOT, "config", "publish.config.json")
      ];

  for (const configPath of searchPaths) {
    try {
      const config = JSON.parse(await readFile(configPath, "utf8"));
      const baseDir = configPath.startsWith(SKILL_ROOT) ? SKILL_ROOT : cwd;
      return { config, configPath, found: true, baseDir };
    } catch {
      // try next path
    }
  }

  return { config: null, configPath: searchPaths[0], found: false, baseDir: cwd };
}

export function normalizePrefix(prefix = "page-studio") {
  return prefix.replace(/^\/+|\/+$/g, "");
}

export function formatDate(date = new Date()) {
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

export function makeTaskId() {
  return crypto.randomUUID().split("-")[0];
}

export function assertMarkdownReportPath(reportPath) {
  const extension = path.extname(reportPath).toLowerCase();
  if (!MARKDOWN_EXTENSIONS.has(extension)) {
    throw new Error("The --report input must be a Markdown file (.md, .markdown, or .mdx).");
  }
}

export function inferTitle(markdown, reportPath) {
  const heading = markdown
    .split("\n")
    .find((line) => line.trim().startsWith("# "))
    ?.replace(/^#\s+/, "")
    .trim();

  if (heading) return heading;
  return path.basename(reportPath, path.extname(reportPath));
}

export function inferSummary(markdown) {
  const paragraphs = markdown
    .split(/\n\s*\n/)
    .map((part) => part.replace(/^#+\s+/gm, "").trim())
    .filter(Boolean);

  for (const paragraph of paragraphs) {
    if (paragraph.length > 20) return paragraph.slice(0, 120);
  }

  return "Generated page task";
}

export function ensureFavicon(html, href = "../../../favicon.svg") {
  if (html.includes('rel="icon"') || html.includes("rel='icon'")) return html;
  const faviconTag = `    <link rel="icon" href="${href}" type="image/svg+xml" />\n`;
  if (html.includes("</head>")) {
    return html.replace("</head>", `${faviconTag}</head>`);
  }
  return `${faviconTag}${html}`;
}

export function getSiteRoot(config, baseDir) {
  return path.resolve(baseDir, config?.siteDir || "./output");
}

export function getStudioRoot(config, baseDir) {
  return path.join(getSiteRoot(config, baseDir), normalizePrefix(config?.uploadPrefix || "page-studio"));
}

export function buildRemoteUrl(config, relativePath) {
  const normalizedPath = String(relativePath || "").replace(/^\/+/, "");
  if (!normalizedPath) return null;
  if (config?.customDomain) {
    return `${config.customDomain.replace(/\/+$/, "")}/${normalizedPath}`;
  }
  if (config?.endpoint && config?.bucket) {
    return `${config.endpoint.replace(/\/+$/, "")}/${config.bucket}/${normalizedPath}`;
  }
  return null;
}

export function getStudioBaseUrl(config) {
  const prefix = normalizePrefix(config?.uploadPrefix || "page-studio");
  return buildRemoteUrl(config, prefix);
}

export function buildTaskUrls(config, date, id, studioRootPath) {
  const baseUrl = getStudioBaseUrl(config);
  if (baseUrl) {
    const pageBase = `${baseUrl}/pages/${date}/${id}`;
    return {
      overviewUrl: `${baseUrl}/index.html`,
      pageUrl: `${pageBase}/index.html`,
      reportUrl: `${pageBase}/index.md`,
      metaUrl: `${pageBase}/meta.json`,
      assetsBaseUrl: `${pageBase}/assets`
    };
  }

  const localStudio = pathToFileURL(studioRootPath.endsWith(path.sep) ? studioRootPath : `${studioRootPath}${path.sep}`).href;
  const localTaskDir = path.join(studioRootPath, "pages", date, id);
  return {
    overviewUrl: pathToFileURL(path.join(studioRootPath, "index.html")).href,
    pageUrl: pathToFileURL(path.join(localTaskDir, "index.html")).href,
    reportUrl: pathToFileURL(path.join(localTaskDir, "index.md")).href,
    metaUrl: pathToFileURL(path.join(localTaskDir, "meta.json")).href,
    assetsBaseUrl: `${localStudio}pages/${date}/${id}/assets`
  };
}

export function buildUploadUrls(config, date, fileName, studioRootPath) {
  const relativePath = `uploads/${date}/${fileName}`;
  const baseUrl = getStudioBaseUrl(config);
  if (baseUrl) {
    return {
      fileUrl: `${baseUrl}/${relativePath}`,
      relativePath
    };
  }

  return {
    fileUrl: pathToFileURL(path.join(studioRootPath, relativePath)).href,
    relativePath
  };
}

export function createTaskMeta({ id, date, title, summary, tags, urls, assets }) {
  return {
    id,
    date,
    created_at: new Date().toISOString(),
    title,
    summary,
    tags,
    page_url: urls.pageUrl,
    report_url: urls.reportUrl,
    meta_url: urls.metaUrl,
    assets
  };
}

export async function readIndex(studioRoot) {
  const indexJsonPath = path.join(studioRoot, "index.json");
  try {
    const existing = JSON.parse(await readFile(indexJsonPath, "utf8"));
    return Array.isArray(existing.items) ? existing.items : [];
  } catch {
    return [];
  }
}

export async function writeIndexFiles(studioRoot, items, latestItem) {
  const updatedAt = new Date().toISOString();
  await mkdir(studioRoot, { recursive: true });
  await writeFile(
    path.join(studioRoot, "index.json"),
    JSON.stringify({ updated_at: updatedAt, items }, null, 2),
    "utf8"
  );
  await writeFile(
    path.join(studioRoot, "latest.json"),
    JSON.stringify({ updated_at: updatedAt, latest: latestItem ?? null }, null, 2),
    "utf8"
  );
  await writeFile(path.join(studioRoot, "index.html"), renderOverviewHtml({ updated_at: updatedAt, items }), "utf8");
}

function serializeInlineJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function renderOverviewHtml(payload = { updated_at: null, items: [] }) {
  const inlineJson = serializeInlineJson(payload);
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Page Studio</title>
<link rel="icon" href="./favicon.svg" type="image/svg+xml">
<style>
@font-face{font-family:'Noto Serif SC';font-weight:400;src:local('Noto Serif SC'),local('NotoSerifSC-Regular'),url('./fonts/NotoSerifSC-Regular.woff2') format('woff2');font-display:swap}
@font-face{font-family:'Noto Serif SC';font-weight:700;src:local('Noto Serif SC Bold'),local('NotoSerifSC-Bold'),url('./fonts/NotoSerifSC-Bold.woff2') format('woff2');font-display:swap}
@font-face{font-family:'Noto Sans SC';font-weight:300;src:local('Noto Sans SC Light'),local('NotoSansSC-Light'),url('./fonts/NotoSansSC-Light.woff2') format('woff2');font-display:swap}
@font-face{font-family:'Noto Sans SC';font-weight:400;src:local('Noto Sans SC'),local('NotoSansSC-Regular'),url('./fonts/NotoSansSC-Regular.woff2') format('woff2');font-display:swap}
@font-face{font-family:'Noto Sans SC';font-weight:500;src:local('Noto Sans SC Medium'),local('NotoSansSC-Medium'),url('./fonts/NotoSansSC-Medium.woff2') format('woff2');font-display:swap}
@font-face{font-family:'Noto Sans SC';font-weight:700;src:local('Noto Sans SC Bold'),local('NotoSansSC-Bold'),url('./fonts/NotoSansSC-Bold.woff2') format('woff2');font-display:swap}
@font-face{font-family:'IBM Plex Mono';font-weight:400;src:local('IBM Plex Mono'),local('IBMPlexMono-Regular'),url('./fonts/IBMPlexMono-Regular.woff2') format('woff2');font-display:swap}
@font-face{font-family:'IBM Plex Mono';font-weight:500;src:local('IBM Plex Mono Medium'),local('IBMPlexMono-Medium'),url('./fonts/IBMPlexMono-Medium.woff2') format('woff2');font-display:swap}
:root{--bg-paper:#F5F0E8;--bg-card:#FAF7F2;--bg-deep:#EDE8DF;--ink:#1A1714;--ink-soft:#4A453E;--ink-faint:#8A8478;--ink-ghost:#B5AFA3;--rust:#A0522D;--ochre:#C4956A;--sage:#7A8B6E;--border:rgba(26,23,20,.08);--border-strong:rgba(26,23,20,.15);--shadow-card:0 4px 24px rgba(26,23,20,.08);--serif:'Noto Serif SC','Songti SC',Georgia,serif;--sans:'Noto Sans SC',-apple-system,'PingFang SC',sans-serif;--mono:'IBM Plex Mono','SF Mono',Consolas,monospace}
*{margin:0;padding:0;box-sizing:border-box}html{scroll-behavior:smooth}
body{font-family:var(--sans);background:var(--bg-paper);color:var(--ink);line-height:1.7;-webkit-font-smoothing:antialiased;overflow-x:hidden}
body::after{content:'';position:fixed;inset:0;background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.025'/%3E%3C/svg%3E");pointer-events:none;z-index:9999;opacity:.6}
.wrap{max-width:1200px;margin:0 auto;padding:0 24px}
.site-header{padding:24px 0 16px;border-bottom:1px solid var(--border)}
.header-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}
.brand{display:flex;align-items:center;gap:0}
.brand-logo{height:28px;width:auto;flex-shrink:0}
.header-stats{display:flex;gap:24px;font-family:var(--mono);font-size:.68rem;color:var(--ink-ghost);letter-spacing:.06em;text-transform:uppercase}
.header-stats .num{color:var(--ink-soft);font-weight:500}
.featured-section{padding:40px 0 0}
.featured{background:var(--bg-card);border:1px solid var(--border-strong);position:relative;overflow:hidden;transition:box-shadow .4s ease}
.featured:hover{box-shadow:var(--shadow-card)}
.featured-ribbon{position:absolute;top:14px;right:-26px;background:var(--rust);color:#fff;font-family:var(--mono);font-size:.58rem;letter-spacing:.1em;padding:3px 30px;transform:rotate(45deg);z-index:2}
.featured-visual{width:100%;aspect-ratio:16/9;overflow:hidden}
.featured-visual img{width:100%;height:100%;object-fit:cover;display:block;filter:saturate(.85) contrast(1.05);transition:filter .5s ease}
.featured:hover .featured-visual img{filter:saturate(1) contrast(1.05)}
.featured.no-image .featured-visual{display:none}
.featured-body{padding:24px 26px 22px}
.featured-meta{display:flex;align-items:center;gap:10px;margin-bottom:10px}
.featured-date{font-family:var(--mono);font-size:.68rem;color:var(--ink-ghost);letter-spacing:.04em}
.featured-tag{font-family:var(--mono);font-size:.58rem;color:var(--sage);border:1px solid rgba(122,139,110,.3);padding:2px 8px;letter-spacing:.04em}
.featured-title{font-family:var(--serif);font-size:1.25rem;font-weight:600;line-height:1.4;margin-bottom:8px}
.featured-excerpt{font-size:.85rem;color:var(--ink-soft);line-height:1.75;margin-bottom:18px}
.featured-tags{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px}
.featured-actions{display:flex;gap:10px;flex-wrap:wrap}
.btn{display:inline-flex;align-items:center;gap:5px;font-family:var(--sans);font-size:.8rem;font-weight:500;padding:8px 16px;text-decoration:none;transition:all .3s ease;letter-spacing:.02em;cursor:pointer;border:none}
.btn-primary{background:var(--ink);color:var(--bg-paper)}
.btn-primary:hover{background:var(--rust)}
.btn-ghost{background:transparent;color:var(--ink-soft);border:1px solid var(--border-strong)}
.btn-ghost:hover{border-color:var(--ink-faint);color:var(--ink)}
.sec-head{display:flex;align-items:center;gap:14px;margin-bottom:24px;padding-top:40px}
.sec-title{font-family:var(--serif);font-size:1.1rem;font-weight:600;white-space:nowrap}
.sec-line{flex:1;height:1px;background:var(--border)}
.sec-count{font-family:var(--mono);font-size:.68rem;color:var(--ink-ghost);letter-spacing:.06em}
.archive-list{border-top:1px solid var(--border)}
.archive-row{display:grid;grid-template-columns:72px 1fr 130px 90px;gap:20px;align-items:center;padding:18px 0;border-bottom:1px solid var(--border);text-decoration:none;color:inherit;transition:background .3s ease;position:relative}
.archive-row::before{content:'';position:absolute;left:-16px;top:0;bottom:0;width:2px;background:var(--ochre);opacity:0;transition:opacity .3s ease}
.archive-row:hover{background:rgba(250,247,242,.5)}
.archive-row:hover::before{opacity:1}
.archive-thumb{width:72px;height:50px;object-fit:cover;border-radius:1px;filter:saturate(.8);transition:filter .3s ease}
.archive-row:hover .archive-thumb{filter:saturate(1)}
.archive-nothumb{width:72px;height:50px;border:1px solid var(--border);background:var(--bg-deep);display:flex;align-items:center;justify-content:center;border-radius:1px}
.archive-nothumb svg{width:20px;height:20px;color:var(--ink-ghost)}
.archive-info{min-width:0}
.archive-title-text{font-family:var(--serif);font-size:.95rem;font-weight:600;margin-bottom:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.archive-excerpt{font-size:.8rem;color:var(--ink-faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.archive-tags{display:flex;flex-wrap:wrap;gap:5px}
.archive-tag{font-family:var(--mono);font-size:.58rem;color:var(--ink-faint);background:rgba(26,23,20,.04);padding:2px 8px}
.archive-date{font-family:var(--mono);font-size:.72rem;color:var(--ink-ghost);text-align:right;letter-spacing:.02em}
.tag-section{padding-bottom:48px}
.tag-cloud{display:flex;flex-wrap:wrap;gap:8px}
.tag-pill{font-family:var(--mono);font-size:.72rem;color:var(--ink-soft);border:1px solid var(--border);padding:5px 13px;text-decoration:none;transition:all .3s ease}
.tag-pill:hover{border-color:var(--ochre);color:var(--rust);background:rgba(196,149,106,.06)}
.tag-pill .cnt{color:var(--ink-ghost);margin-left:4px;font-size:.66rem}
.site-footer{border-top:1px solid var(--border);padding:28px 0 40px;text-align:center}
.footer-logo{height:18px;width:auto;margin-bottom:6px;opacity:.5}
.footer-copy{font-family:var(--mono);font-size:.66rem;color:var(--ink-ghost);letter-spacing:.06em}
.empty-state{padding:56px 0;text-align:center}
.empty-state p{font-size:.9rem;color:var(--ink-faint)}
@media(max-width:900px){.archive-row{grid-template-columns:1fr;gap:8px;padding:14px 0}.archive-thumb,.archive-nothumb,.archive-tags,.archive-date{display:none}}
@media(max-width:600px){.wrap{padding:0 16px}.header-row{flex-direction:column;align-items:flex-start}.featured-section{padding:28px 0 0}.featured-body{padding:18px}.featured-actions{flex-direction:column}.btn{justify-content:center}.sec-head{padding-top:28px}}
</style>
</head>
<body>

<header class="site-header">
  <div class="wrap">
    <div class="header-row">
      <div class="brand">
        <img class="brand-logo" src="./favicon.svg" alt="Page Studio">
      </div>
      <div class="header-stats" id="header-stats"></div>
    </div>
  </div>
</header>

<section class="featured-section">
  <div class="wrap">
    <div id="featured"></div>
  </div>
</section>

<section>
  <div class="wrap">
    <div class="sec-head">
      <h2 class="sec-title">内容档案</h2>
      <div class="sec-line"></div>
      <span class="sec-count" id="archive-count"></span>
    </div>
    <div class="archive-list" id="list"></div>
  </div>
</section>

<section class="tag-section">
  <div class="wrap">
    <div class="sec-head">
      <h2 class="sec-title">内容索引</h2>
      <div class="sec-line"></div>
      <span class="sec-count" id="tag-count"></span>
    </div>
    <div class="tag-cloud" id="tag-cloud"></div>
  </div>
</section>

<footer class="site-footer">
  <div class="wrap">
    <img class="footer-logo" src="./favicon.svg" alt="">
    <div class="footer-copy">所有成果均在此归档</div>
  </div>
</footer>

<script id="initial-data" type="application/json">${inlineJson}</script>
<script>
(function(){
  var data = JSON.parse(document.getElementById("initial-data").textContent || '{"updated_at":null,"items":[]}');
  var items = Array.isArray(data.items) ? data.items : [];

  function esc(v){return String(v==null?"":v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
  function fmtDate(v){var d=new Date(v);if(isNaN(d.getTime()))return v;var m=d.getMonth()+1,day=d.getDate();return d.getFullYear()+"."+String(m).padStart(2,"0")+"."+String(day).padStart(2,"0")}
  function fmtDateShort(v){return String(v||"").replace(/^\\d{4}(\\d{2})(\\d{2})$/,"$1.$2")}
  function poster(item){var a=Array.isArray(item.assets)?item.assets:[];return a.find(function(x){return String(x.label||"").toLowerCase()==="poster"})||a[0]||null}

  // header stats
  var tags=[],latest="";items.forEach(function(it){if(Array.isArray(it.tags))it.tags.forEach(function(t){if(tags.indexOf(t)<0)tags.push(t)});if(it.date&&it.date>latest)latest=it.date});
  document.getElementById("header-stats").innerHTML='<span>任务 <span class="num">'+esc(items.length)+'</span></span><span>标签 <span class="num">'+esc(tags.length)+'</span></span><span>更新 <span class="num">'+esc(fmtDateShort(latest)||"--")+'</span></span>';

  // featured
  var f=items[0]||null,fe=document.getElementById("featured");
  if(f){
    var p=poster(f),hasImg=p&&p.url;
    fe.innerHTML='<article class="featured'+(hasImg?"":" no-image")+'"><div class="featured-ribbon">new</div>'+(hasImg?'<div class="featured-visual"><img src="'+esc(p.url)+'" alt="'+esc(f.title||"")+'"></div>':'')+'<div class="featured-body"><div class="featured-meta"><span class="featured-date">'+esc(fmtDate(f.created_at))+'</span><span class="featured-tag">'+esc(f.date+" / "+f.id)+'</span></div><h2 class="featured-title">'+esc(f.title||"Untitled")+'</h2><p class="featured-excerpt">'+esc(f.summary||"")+'</p>'+(Array.isArray(f.tags)&&f.tags.length?'<div class="featured-tags">'+f.tags.map(function(t){return'<span class="featured-tag">'+esc(t)+'</span>'}).join("")+"</div>":"")+'<div class="featured-actions"><a href="'+esc(f.page_url||"#")+'" class="btn btn-primary">查看 →</a>'+(f.report_url?'<a href="'+esc(f.report_url)+'" class="btn btn-ghost">原始文档</a>':"")+"</div></div></article>"
  }else{
    fe.innerHTML='<article class="featured no-image"><div class="featured-body" style="text-align:center;padding:48px"><p style="color:var(--ink-faint);font-size:.9rem">暂无内容</p></div></article>'
  }

  // archive list
  var listEl=document.getElementById("list");
  document.getElementById("archive-count").textContent=(items.length>1?items.length-1:0)+" 条记录";
  if(items.length<=1){
    listEl.innerHTML='<div class="empty-state"><p>暂无更多条目</p></div>'
  }else{
    listEl.innerHTML=items.slice(1).map(function(it){
      var p=poster(it),hasImg=p&&p.url;
      return'<a href="'+esc(it.page_url||"#")+'" class="archive-row">'+(hasImg?'<img class="archive-thumb" src="'+esc(p.url)+'" alt="">':'<div class="archive-nothumb"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="3" y="3" width="18" height="18" rx="1"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg></div>')+'<div class="archive-info"><div class="archive-title-text">'+esc(it.title||"Untitled")+'</div><div class="archive-excerpt">'+esc(it.summary||"")+'</div></div>'+(Array.isArray(it.tags)&&it.tags.length?'<div class="archive-tags">'+it.tags.map(function(t){return'<span class="archive-tag">'+esc(t)+'</span>'}).join("")+"</div>":"")+'<div class="archive-date">'+esc(fmtDateShort(it.date))+'</div></a>'
    }).join("")
  }

  // tag cloud
  var tagMap={};items.forEach(function(it){if(Array.isArray(it.tags))it.tags.forEach(function(t){tagMap[t]=(tagMap[t]||0)+1})});
  var tagArr=Object.keys(tagMap).sort(function(a,b){return tagMap[b]-tagMap[a]});
  document.getElementById("tag-count").textContent=tagArr.length+" 个标签";
  document.getElementById("tag-cloud").innerHTML=tagArr.map(function(t){return'<a href="#" class="tag-pill">'+esc(t)+' <span class="cnt">'+tagMap[t]+'</span></a>'}).join("");

  // fetch fresh data if remote
  if(location.protocol!=="file:"){
    fetch("./index.json",{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json()}).then(function(d){data=d;items=Array.isArray(d.items)?d.items:[];render()}).catch(function(){})
  }
})();
</script>
</body>
</html>`;
}

export async function ensureStudioScaffold(studioRoot, faviconSource) {
  await mkdir(studioRoot, { recursive: true });
  await mkdir(path.join(studioRoot, "pages"), { recursive: true });
  await mkdir(path.join(studioRoot, "uploads"), { recursive: true });
  if (faviconSource) {
    await copyFile(faviconSource, path.join(studioRoot, "favicon.svg"));
  }
}

export function taskDir(studioRoot, date, id) {
  return path.join(studioRoot, "pages", date, id);
}

export async function resolveTaskFromIndex(studioRoot, { id, date, title }) {
  const items = await readIndex(studioRoot);
  return items.filter((item) => {
    if (id && item.id !== id) return false;
    if (date && item.date !== date) return false;
    if (title && !String(item.title || "").toLowerCase().includes(title.toLowerCase())) return false;
    return true;
  });
}

export function taskPathsFromItem(studioRoot, item) {
  return {
    dir: taskDir(studioRoot, item.date, item.id),
    report: path.join(taskDir(studioRoot, item.date, item.id), "index.md"),
    page: path.join(taskDir(studioRoot, item.date, item.id), "index.html"),
    meta: path.join(taskDir(studioRoot, item.date, item.id), "meta.json")
  };
}

export async function removeTaskLocal(studioRoot, item) {
  await rm(taskDir(studioRoot, item.date, item.id), { recursive: true, force: true });
}

export async function collectFiles(dir, root = dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(fullPath, root)));
      continue;
    }
    files.push({
      fullPath,
      relativePath: path.relative(root, fullPath).replaceAll(path.sep, "/")
    });
  }
  return files;
}

export function resolveContentType(filePath) {
  const detected = mime.lookup(filePath) || "application/octet-stream";
  if (
    detected.startsWith("text/") ||
    detected === "application/json" ||
    detected === "application/javascript" ||
    detected === "image/svg+xml"
  ) {
    return `${detected}; charset=utf-8`;
  }
  return detected;
}

export function resolveCacheControl(key, uploadPrefix = "page-studio") {
  const prefix = normalizePrefix(uploadPrefix);
  if (key === `${prefix}/index.json` || key === `${prefix}/latest.json`) return "no-cache";
  if (key === `${prefix}/index.html`) return "public, max-age=300";
  return "public, max-age=31536000, immutable";
}

export function createS3Client(config) {
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.secretId,
      secretAccessKey: config.secretKey
    }
  });
}

export async function uploadSiteDir(client, config, siteDir) {
  const files = await collectFiles(siteDir);
  for (const file of files) {
    const fileStat = await stat(file.fullPath);
    await client.send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: file.relativePath,
        Body: createReadStream(file.fullPath),
        ContentType: resolveContentType(file.fullPath),
        ContentLength: fileStat.size,
        CacheControl: resolveCacheControl(file.relativePath, config.uploadPrefix)
      })
    );
    console.log(`uploaded ${file.relativePath}`);
  }
}

export async function fileHash(filePath) {
  const content = await readFile(filePath);
  return crypto.createHash("md5").update(content).digest("hex");
}

export async function uploadOneFile(client, config, fullPath, key) {
  const fileStat = await stat(fullPath);
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: createReadStream(fullPath),
      ContentType: resolveContentType(fullPath),
      ContentLength: fileStat.size,
      CacheControl: resolveCacheControl(key, config.uploadPrefix)
    })
  );
  console.log(`uploaded ${key}`);
}

export async function uploadIfChanged(client, config, fullPath, key, manifest = {}) {
  try {
    const hash = await fileHash(fullPath);
    if (manifest[key] === hash) {
      console.log(`unchanged ${key}`);
      return false;
    }
    await uploadOneFile(client, config, fullPath, key);
    manifest[key] = hash;
    return true;
  } catch (e) {
    // fallback: upload anyway
    await uploadOneFile(client, config, fullPath, key);
    return true;
  }
}

export async function uploadTask(client, config, studioRoot, newItem, assetFiles = []) {
  const prefix = normalizePrefix(config.uploadPrefix || "page-studio");
  const taskPrefix = `${prefix}/pages/${newItem.date}/${newItem.id}`;
  const baseDir = path.dirname(studioRoot); // parent of studioRoot (siteRoot)
  const manifestPath = path.join(baseDir, ".page-studio-manifest.json");

  let manifest = {};
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  } catch {}

  const upload = (fullPath, key) => uploadIfChanged(client, config, fullPath, key, manifest);

  // 1. New task files (always new, always upload)
  for (const file of ["index.html", "index.md", "meta.json"]) {
    const localPath = path.join(studioRoot, "pages", newItem.date, newItem.id, file);
    await upload(localPath, `${taskPrefix}/${file}`);
  }

  // 2. Task assets
  for (const assetFile of assetFiles) {
    const key = `${taskPrefix}/${assetFile.path}`;
    await upload(assetFile.fullPath, key);
  }

  // 3. Only index.json + latest.json (always updated, skip if unchanged)
  // index.html + favicon are骨架 never change; uploaded once via publish-to-cos
  for (const file of ["index.json", "latest.json"]) {
    const localPath = path.join(studioRoot, file);
    await upload(localPath, `${prefix}/${file}`);
  }

  // Save manifest
  await writeFile(manifestPath, JSON.stringify(manifest), "utf8");
}

export async function deleteRemoteKeys(client, config, keys) {
  for (const key of keys) {
    await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    console.log(`deleted remote ${key}`);
  }
}

export function remoteTaskKeys(config, item) {
  const prefix = normalizePrefix(config.uploadPrefix || "page-studio");
  const base = `${prefix}/pages/${item.date}/${item.id}`;
  const assetKeys = Array.isArray(item.assets)
    ? item.assets
        .map((asset) => asset.path)
        .filter(Boolean)
        .map((assetPath) => `${base}/${assetPath}`)
    : [];

  return [
    `${base}/index.html`,
    `${base}/index.md`,
    `${base}/meta.json`,
    ...assetKeys
  ];
}

export async function writeJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(value, null, 2), "utf8");
}

export async function readMarkdown(filePath) {
  return readFile(filePath, "utf8");
}

export function localUrl(filePath) {
  return pathToFileURL(filePath).href;
}

export function buildUploadKey(config, date, fileName) {
  const prefix = normalizePrefix(config?.uploadPrefix || "page-studio");
  return `${prefix}/uploads/${date}/${fileName}`;
}
