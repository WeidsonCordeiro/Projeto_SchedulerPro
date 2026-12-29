import { realpathSync } from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const cwd = realpathSync.native(process.cwd());
process.chdir(cwd);

const require = createRequire(path.join(cwd, "package.json"));
const vitestPackage = require.resolve("vitest/package.json");
const vitestCli = path.join(path.dirname(vitestPackage), "vitest.mjs");

const child = spawn(process.execPath, [vitestCli, ...process.argv.slice(2)], {
  cwd,
  stdio: "inherit",
  env: process.env,
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
