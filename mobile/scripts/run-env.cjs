const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const args = process.argv.slice(2);
const separatorIndex = args.indexOf("--");

if (separatorIndex === -1 || separatorIndex === args.length - 1) {
  console.error("Usage: node scripts/run-env.cjs KEY=VALUE ... -- <command> [args...]");
  process.exit(1);
}

const envAssignments = args.slice(0, separatorIndex);
const [command, ...commandArgs] = args.slice(separatorIndex + 1);

const env = { ...process.env };
for (const entry of envAssignments) {
  const eqIndex = entry.indexOf("=");
  if (eqIndex <= 0) {
    console.error(`Invalid env assignment: ${entry}`);
    process.exit(1);
  }
  const key = entry.slice(0, eqIndex);
  const value = entry.slice(eqIndex + 1);
  env[key] = value;
}

const isNode = command === "node";
const localBin = path.resolve(
  __dirname,
  "..",
  "node_modules",
  ".bin",
  process.platform === "win32" ? `${command}.cmd` : command,
);
const targetCmd = isNode
  ? process.execPath
  : fs.existsSync(localBin)
    ? localBin
    : command;

const child =
  process.platform === "win32" && !isNode
    ? spawn(
        "cmd.exe",
        ["/d", "/s", "/c", [targetCmd, ...commandArgs].map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(" ")],
        { stdio: "inherit", env },
      )
    : spawn(targetCmd, commandArgs, { stdio: "inherit", env });

child.on("error", (err) => {
  console.error(`Failed to launch ${command}: ${err.message}`);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
