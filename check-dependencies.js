const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = __dirname;
let failures = 0;

function report(status, message) {
  if (status === "FAIL") failures += 1;
  console.log(`[${status}] ${message}`);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    report("FAIL", `Cannot read ${path.basename(file)}: ${error.message}`);
    return null;
  }
}

function supports(value, current) {
  if (!value) return true;
  const list = Array.isArray(value) ? value : [value];
  const deny = list.filter((item) => item.startsWith("!")).map((item) => item.slice(1));
  const allow = list.filter((item) => !item.startsWith("!"));
  if (deny.includes(current)) return false;
  return allow.length === 0 || allow.includes(current);
}

function checkNpm() {
  const result = process.platform === "win32"
    ? spawnSync("where.exe", ["npm"], { encoding: "utf8", windowsHide: true })
    : spawnSync("sh", ["-lc", "command -v npm"], { encoding: "utf8" });
  report(result.status === 0 ? "PASS" : "FAIL", result.status === 0
    ? "npm is available."
    : "npm was not found on PATH; install Node.js with npm.");
}

function checkPackages() {
  const manifest = readJson(path.join(root, "package.json"));
  const lock = readJson(path.join(root, "package-lock.json"));
  if (!manifest || !lock) return;

  const modules = path.join(root, "node_modules");
  if (!fs.existsSync(modules)) {
    report("FAIL", "Client node_modules is missing; run npm ci in DSS_airforce_client.");
    return;
  }

  const declared = { ...manifest.dependencies, ...manifest.devDependencies };
  const missing = [];
  const mismatched = [];
  for (const name of Object.keys(declared)) {
    const packageFile = path.join(modules, ...name.split("/"), "package.json");
    if (!fs.existsSync(packageFile)) {
      missing.push(name);
      continue;
    }
    const installed = readJson(packageFile)?.version;
    const locked = lock.packages?.[`node_modules/${name}`]?.version || lock.dependencies?.[name]?.version;
    if (locked && installed !== locked) mismatched.push(`${name}: installed ${installed}, lockfile ${locked}`);
  }

  const requiredLockEntries = Object.entries(lock.packages || {}).filter(([key, entry]) =>
    key.startsWith("node_modules/") &&
    !entry.optional &&
    supports(entry.os, process.platform) &&
    supports(entry.cpu, process.arch),
  );
  const missingTransitive = requiredLockEntries
    .map(([key]) => key.slice("node_modules/".length))
    .filter((name) => !fs.existsSync(path.join(modules, ...name.split("/"))));

  report(missing.length ? "FAIL" : "PASS", missing.length
    ? `Missing declared client packages: ${missing.join(", ")}. Run npm ci.`
    : `All ${Object.keys(declared).length} declared client packages are installed.`);
  report(missingTransitive.length ? "FAIL" : "PASS", missingTransitive.length
    ? `${missingTransitive.length} required lockfile package(s) are missing for ${process.platform}/${process.arch}: ${missingTransitive.slice(0, 12).join(", ")}. Run npm ci.`
    : `All ${requiredLockEntries.length} required lockfile packages for ${process.platform}/${process.arch} are present.`);
  report(mismatched.length ? "FAIL" : "PASS", mismatched.length
    ? `Installed direct dependency versions differ from the lockfile: ${mismatched.join("; ")}`
    : "Installed direct dependency versions match the lockfile.");
}

console.log(`Client dependency check (${process.platform}/${process.arch}, Node.js ${process.version})`);
const nodeMajor = Number(process.versions.node.split(".")[0]);
report(nodeMajor >= 18 ? "PASS" : "FAIL", nodeMajor >= 18
  ? "Node.js 18 or newer is installed."
  : "Node.js 18 or newer is required; install a current LTS release.");
checkNpm();
checkPackages();
console.log(`\n${failures ? `Dependency check found ${failures} failure(s).` : "All checked client dependencies are installed."}`);
process.exitCode = failures ? 1 : 0;
