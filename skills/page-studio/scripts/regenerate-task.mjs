import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";

import { DEFAULT_SITE_CONFIG, getStudioRoot, loadConfig, parseArgs, readIndex, taskPathsFromItem } from "./lib.mjs";

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.id) {
    console.error("Missing required arg: --id");
    process.exit(1);
  }

  const { config, baseDir } = await loadConfig(args.config, process.cwd());
  const effectiveConfig = config ?? DEFAULT_SITE_CONFIG;
  const studioRoot = getStudioRoot(effectiveConfig, baseDir);
  const items = await readIndex(studioRoot);
  const target = items.find((item) => item.id === args.id && (!args.date || item.date === args.date));

  if (!target) {
    console.error(`Task not found: ${args.id}`);
    process.exit(1);
  }

  const paths = taskPathsFromItem(studioRoot, target);
  const reportPath = args.report ? path.resolve(args.report) : paths.report;
  const pagePath = args.page ? path.resolve(args.page) : paths.page;

  const createArgs = ["./scripts/create-task.mjs", "--report", reportPath, "--page", pagePath];
  for (const tag of target.tags || []) createArgs.push("--tag", tag);
  createArgs.push("--title", args.title || target.title);
  createArgs.push("--summary", args.summary || target.summary);
  if (args["no-upload"]) createArgs.push("--no-upload");
  if (args.config) createArgs.push("--config", path.resolve(args.config));

  const createResult = spawnSync(process.execPath, createArgs, { cwd: process.cwd(), stdio: "inherit" });
  if (createResult.status !== 0) process.exit(createResult.status ?? 1);

  const deleteArgs = ["./scripts/delete-task.mjs", "--id", target.id, "--date", target.date];
  if (args.config) deleteArgs.push("--config", path.resolve(args.config));
  if (args["local-only"] || args["no-upload"]) deleteArgs.push("--local-only");
  const deleteResult = spawnSync(process.execPath, deleteArgs, { cwd: process.cwd(), stdio: "inherit" });
  if (deleteResult.status !== 0) process.exit(deleteResult.status ?? 1);
}

await main();
