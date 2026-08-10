import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

import {
  assertMarkdownReportPath,
  buildTaskUrls,
  createS3Client,
  createTaskMeta,
  DEFAULT_SITE_CONFIG,
  ensureFavicon,
  ensureStudioScaffold,
  formatDate,
  getStudioRoot,
  inferSummary,
  inferTitle,
  loadConfig,
  makeTaskId,
  parseArgs,
  readIndex,
  uploadTask,
  writeIndexFiles
} from "./lib.mjs";

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { config, found, baseDir } = await loadConfig(args.config, process.cwd());
  const effectiveConfig = config ?? DEFAULT_SITE_CONFIG;

  const reportPath = args.report ? path.resolve(args.report) : null;
  const pagePath = args.page ? path.resolve(args.page) : null;

  if (!reportPath || !pagePath) {
    console.error("Missing required args: --report and --page");
    process.exit(1);
  }

  try {
    assertMarkdownReportPath(reportPath);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }

  const markdown = await readFile(reportPath, "utf8");
  const title = args.title || inferTitle(markdown, reportPath);
  const summary = args.summary || inferSummary(markdown);
  const date = args.date || formatDate();
  const id = args.id || makeTaskId();
  const tags = args.tag ?? [];

  const studioRoot = getStudioRoot(effectiveConfig, baseDir);
  const taskRoot = path.join(studioRoot, "pages", date, id);
  const assetsRoot = path.join(taskRoot, "assets");

  await ensureStudioScaffold(studioRoot, path.join(process.cwd(), "assets", "favicon.svg"));
  await mkdir(assetsRoot, { recursive: true });

  const shouldUpload = !args["no-upload"] && found;
  const urls = buildTaskUrls(shouldUpload ? config : null, date, id, studioRoot);
  const assets = [];
  const assetsWithFullPath = [];

  for (const assetPathValue of args.asset ?? []) {
    const source = path.resolve(assetPathValue);
    const fileName = path.basename(source);
    await copyFile(source, path.join(assetsRoot, fileName));
    assets.push({
      label: fileName.toLowerCase().includes("poster") ? "Poster" : fileName,
      path: `assets/${fileName}`,
      url: `${urls.assetsBaseUrl}/${fileName}`
    });
    assetsWithFullPath.push({
      label: fileName.toLowerCase().includes("poster") ? "Poster" : fileName,
      path: `assets/${fileName}`,
      fullPath: path.join(assetsRoot, fileName)
    });
  }

  await writeFile(path.join(taskRoot, "index.md"), markdown, "utf8");
  const pageHtml = ensureFavicon(await readFile(pagePath, "utf8"));
  await writeFile(path.join(taskRoot, "index.html"), pageHtml, "utf8");

  const meta = createTaskMeta({ id, date, title, summary, tags, urls, assets });
  await writeFile(path.join(taskRoot, "meta.json"), JSON.stringify(meta, null, 2), "utf8");

  const items = [meta, ...(await readIndex(studioRoot))];
  await writeIndexFiles(studioRoot, items, meta);

  if (shouldUpload) {
    const client = createS3Client(config);
    await uploadTask(client, config, studioRoot, meta, assetsWithFullPath);
  }

  console.log(`Task dir: ${taskRoot}`);
  console.log(`Task page: ${meta.page_url}`);
  console.log(`Report: ${meta.report_url}`);
  console.log(`Overview: ${urls.overviewUrl}`);
  console.log(`Uploaded: ${shouldUpload ? "yes" : "no"}`);
  if (!found) {
    console.log("Publish config not found; returned local file URLs.");
  }
}

await main();
