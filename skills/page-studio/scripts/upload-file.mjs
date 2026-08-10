import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

import {
  buildUploadKey,
  buildUploadUrls,
  createS3Client,
  DEFAULT_SITE_CONFIG,
  ensureStudioScaffold,
  formatDate,
  getStudioRoot,
  loadConfig,
  parseArgs,
  uploadOneFile
} from "./lib.mjs";

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.file) {
    console.error("Missing required arg: --file");
    process.exit(1);
  }

  const { config, found, baseDir } = await loadConfig(args.config, process.cwd());
  const effectiveConfig = config ?? DEFAULT_SITE_CONFIG;
  const studioRoot = getStudioRoot(effectiveConfig, baseDir);
  const sourcePath = path.resolve(args.file);
  const date = args.date || formatDate();
  const fileName = path.basename(args.name ? String(args.name) : sourcePath);
  const targetDir = path.join(studioRoot, "uploads", date);
  const targetPath = path.join(targetDir, fileName);

  await ensureStudioScaffold(studioRoot, path.join(process.cwd(), "assets", "favicon.svg"));
  await mkdir(targetDir, { recursive: true });
  await copyFile(sourcePath, targetPath);

  const shouldUpload = found && !args["no-upload"];
  const urls = buildUploadUrls(shouldUpload ? config : null, date, fileName, studioRoot);

  if (shouldUpload) {
    const client = createS3Client(config);
    await uploadOneFile(client, config, targetPath, buildUploadKey(config, date, fileName));
  }

  console.log(`File path: ${targetPath}`);
  console.log(`File URL: ${urls.fileUrl}`);
  console.log(`Uploaded: ${shouldUpload ? "yes" : "no"}`);
  if (!found) {
    console.log("Publish config not found; returned local file URL.");
  }
}

await main();
