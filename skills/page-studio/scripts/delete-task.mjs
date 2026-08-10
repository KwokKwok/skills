import process from "node:process";

import {
  createS3Client,
  DEFAULT_SITE_CONFIG,
  deleteRemoteKeys,
  getSiteRoot,
  getStudioRoot,
  loadConfig,
  parseArgs,
  readIndex,
  remoteTaskKeys,
  removeTaskLocal,
  uploadSiteDir,
  writeIndexFiles
} from "./lib.mjs";

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.id) {
    console.error("Missing required arg: --id");
    process.exit(1);
  }

  const { config, found, baseDir } = await loadConfig(args.config, process.cwd());
  const effectiveConfig = config ?? DEFAULT_SITE_CONFIG;
  const studioRoot = getStudioRoot(effectiveConfig, baseDir);
  const items = await readIndex(studioRoot);
  const target = items.find((item) => item.id === args.id && (!args.date || item.date === args.date));

  if (!target) {
    console.error(`Task not found: ${args.id}`);
    process.exit(1);
  }

  await removeTaskLocal(studioRoot, target);
  const nextItems = items.filter((item) => !(item.id === target.id && item.date === target.date));
  await writeIndexFiles(studioRoot, nextItems, nextItems[0] ?? null);

  const shouldDeleteRemote = found && !args["local-only"] && !args["no-upload"];
  if (shouldDeleteRemote) {
    const client = createS3Client(config);
    await deleteRemoteKeys(client, config, remoteTaskKeys(config, target));
    await uploadSiteDir(client, config, getSiteRoot(config, baseDir));
  }

  console.log(`Deleted task: ${target.id}`);
  console.log(`Remote updated: ${shouldDeleteRemote ? "yes" : "no"}`);
}

await main();
