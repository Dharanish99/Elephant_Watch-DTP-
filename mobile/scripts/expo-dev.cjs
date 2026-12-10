const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const env = { ...process.env };

if (env.REPLIT_DEV_DOMAIN) {
  env.EXPO_PACKAGER_PROXY_URL = `https://${env.REPLIT_DEV_DOMAIN}`;
  env.REACT_NATIVE_PACKAGER_HOSTNAME = env.REPLIT_DEV_DOMAIN;
  env.EXPO_PUBLIC_DOMAIN = `${env.REPLIT_DEV_DOMAIN}:5000`;
} else if (!env.EXPO_PUBLIC_DOMAIN) {
  env.EXPO_PUBLIC_DOMAIN = `localhost:${env.PORT || "5000"}`;
}

const expoCli = path.resolve(
  __dirname,
  "..",
  "node_modules",
  ".bin",
  process.platform === "win32" ? "expo.cmd" : "expo",
);

const extraArgs = process.argv.slice(2);
const expoArgs = ["start", ...(extraArgs.length > 0 ? extraArgs : ["--localhost"])];
const hasLocalCli = fs.existsSync(expoCli);
const targetCmd = hasLocalCli ? expoCli : "npx";
const finalArgs = hasLocalCli ? expoArgs : ["expo", ...expoArgs];

const child =
  process.platform === "win32"
    ? spawn(
        "cmd.exe",
        ["/d", "/s", "/c", [targetCmd, ...finalArgs].map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(" ")],
        { stdio: "inherit", env },
      )
    : spawn(targetCmd, finalArgs, { stdio: "inherit", env });

child.on("error", (err) => {
  console.error(`Failed to launch Expo: ${err.message}`);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
