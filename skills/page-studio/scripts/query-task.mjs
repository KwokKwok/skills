import process from "node:process";

import { DEFAULT_SITE_CONFIG, getStudioRoot, loadConfig, parseArgs, readIndex } from "./lib.mjs";

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { config, baseDir } = await loadConfig(args.config, process.cwd());
  const effectiveConfig = config ?? DEFAULT_SITE_CONFIG;
  const studioRoot = getStudioRoot(effectiveConfig, baseDir);
  const items = await readIndex(studioRoot);

  const filtered = items.filter((item) => {
    if (args.id && item.id !== args.id) return false;
    if (args.date && item.date !== args.date) return false;
    if (args.title && !String(item.title || "").toLowerCase().includes(String(args.title).toLowerCase())) {
      return false;
    }
    return true;
  });

  console.log(JSON.stringify({ total: filtered.length, items: filtered }, null, 2));
}

await main();
