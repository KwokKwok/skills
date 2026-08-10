import { access } from "node:fs/promises";
import process from "node:process";

import { createS3Client, getSiteRoot, loadConfig, parseArgs, uploadSiteDir } from "./lib.mjs";

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { config, found, baseDir } = await loadConfig(args.config, process.cwd());

  if (args["no-upload"]) {
    console.log("Upload skipped by --no-upload");
    process.exit(0);
  }

  if (!found) {
    console.log("Publish config not found; skipped upload.");
    process.exit(0);
  }

  const siteRoot = getSiteRoot(config, baseDir);
  await access(siteRoot);

  const client = createS3Client(config);
  await uploadSiteDir(client, config, siteRoot);

  console.log("");
  console.log("Publish complete");
  console.log(`Overview: ${config.customDomain.replace(/\/+$/, "")}/${config.overviewPath.replace(/^\/+/, "")}`);
}

await main();
