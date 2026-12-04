const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = __dirname;
const checks = [];

function report(status, message) {
  checks.push(status);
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

function readEnvironment() {
  const values = {};
  for (const fileName of [".env", ".env.local", ".env.production"]) {
    const envFile = path.join(root, fileName);
    if (!fs.existsSync(envFile)) continue;

    for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
      const match = line.match(
        /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/,
      );
      if (!match) continue;
      values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2").trim();
    }
  }
  return values;
}

function supportsPlatform(constraint, current) {
  if (!constraint) return true;
  const values = Array.isArray(constraint) ? constraint : [constraint];
  const negatives = values
    .filter((v) => v.startsWith("!"))
    .map((v) => v.slice(1));
  const positives = values.filter((v) => !v.startsWith("!"));

  if (negatives.includes(current)) return false;
  if (positives.length > 0) return positives.includes(current);
  return true;
}

function isInstalled(command) {
  const result =
    process.platform === "win32"
      ? spawnSync("where.exe", [command], {
          encoding: "utf8",
          windowsHide: true,
        })
      : spawnSync("sh", ["-lc", `command -v ${command}`], { encoding: "utf8" });
  return result.status === 0;
}

console.log("Client dependency and offline-readiness check");
console.log(
  `OS: ${os.type()} ${os.release()} (${process.platform}/${process.arch})`,
);
console.log(`Node.js: ${process.version}`);

if (process.platform !== "win32" && process.platform !== "linux") {
  report(
    "WARN",
    "This checker targets Windows and Linux/Ubuntu; review compatibility manually.",
  );
}

const manifest = readJson(path.join(root, "package.json"));
const lock = readJson(path.join(root, "package-lock.json"));

const minNodeMajor = Number(manifest?.engines?.node?.match(/(\d+)/)?.[1]) || 18;
const currentNodeMajor = Number(process.versions.node.split(".")[0]);
if (currentNodeMajor < minNodeMajor) {
  report(
    "FAIL",
    `Node.js ${minNodeMajor} or newer is required (detected ${process.version}).`,
  );
} else {
  report(
    "PASS",
    `Node.js version (${process.version}) satisfies minimum requirement (>= ${minNodeMajor}).`,
  );
}

if (isInstalled("npm")) {
  report("PASS", "npm is available.");
} else {
  report("FAIL", "npm was not found on PATH.");
}

if (manifest && lock) {
  const installedRoot = path.join(root, "node_modules");
  const lockPackages = lock.packages || {};
  const dependencies = {
    ...(manifest.dependencies || {}),
    ...(manifest.devDependencies || {}),
  };
  const missing = [];
  const mismatched = [];

  if (lock.lockfileVersion < 2) {
    report(
      "WARN",
      `package-lock.json uses lockfile version ${lock.lockfileVersion}; only direct packages will be checked.`,
    );
  }

  for (const [name, expectedRange] of Object.entries(dependencies)) {
    const packagePath = path.join(
      installedRoot,
      ...name.split("/"),
      "package.json",
    );
    const lockEntry = lockPackages[`node_modules/${name}`];
    const expectedVersion =
      lockEntry?.version || lock.dependencies?.[name]?.version;

    if (!fs.existsSync(packagePath)) {
      missing.push(name);
      continue;
    }

    let installedVersion;
    try {
      installedVersion = JSON.parse(
        fs.readFileSync(packagePath, "utf8"),
      ).version;
    } catch {
      missing.push(`${name} (unreadable package metadata)`);
      continue;
    }

    if (expectedVersion && installedVersion !== expectedVersion) {
      mismatched.push(
        `${name}: installed ${installedVersion}, lockfile ${expectedVersion}`,
      );
    } else if (!expectedVersion) {
      report(
        "WARN",
        `${name} (${expectedRange}) is installed but has no matching lockfile entry.`,
      );
    }
  }

  if (missing.length) {
    report(
      "FAIL",
      `Missing client packages (${missing.length}): ${missing.join(", ")}`,
    );
  } else {
    report(
      "PASS",
      `All ${Object.keys(dependencies).length} declared client packages are installed.`,
    );
  }
  if (mismatched.length) {
    report(
      "FAIL",
      `Installed package versions differ from package-lock.json: ${mismatched.join("; ")}`,
    );
  } else if (!missing.length) {
    report("PASS", "Installed direct package versions match the lockfile.");
  }

  const lockedPackages = Object.entries(lockPackages).filter(
    ([name, entry]) =>
      name.startsWith("node_modules/") &&
      !entry.optional &&
      supportsPlatform(entry.os, process.platform) &&
      supportsPlatform(entry.cpu, process.arch),
  );
  const missingLocked = lockedPackages
    .map(([name]) => name)
    .filter(
      (name) =>
        !fs.existsSync(
          path.join(installedRoot, name.slice("node_modules/".length)),
        ),
    );

  if (missingLocked.length) {
    report(
      "FAIL",
      `Missing required transitive packages (${missingLocked.length}): ${missingLocked.slice(0, 20).join(", ")}${missingLocked.length > 20 ? ", ..." : ""}`,
    );
  } else if (lockedPackages.length) {
    report(
      "PASS",
      `All ${lockedPackages.length} required lockfile packages for this OS/CPU are present.`,
    );
  }

  if (lock.packages?.[""]?.name && lock.packages[""].name !== manifest.name) {
    report(
      "FAIL",
      "package.json and package-lock.json describe different projects.",
    );
  }

  const binDir = path.join(installedRoot, ".bin");
  const expectedTool = dependencies.vite
    ? "vite"
    : dependencies["react-scripts"]
      ? "react-scripts"
      : null;
  if (expectedTool) {
    const binName =
      process.platform === "win32" ? `${expectedTool}.cmd` : expectedTool;
    if (fs.existsSync(path.join(binDir, binName))) {
      report(
        "PASS",
        `Local bundler binary "${expectedTool}" is present in node_modules/.bin.`,
      );
    } else {
      report(
        "FAIL",
        `Local bundler binary "${expectedTool}" is missing from node_modules/.bin.`,
      );
    }
  }
}

const buildCandidates = [
  { dir: "dist", label: "Vite (dist/index.html)" },
  { dir: "build", label: "CRA/Standard (build/index.html)" },
];
const foundBuild = buildCandidates.find(({ dir }) =>
  fs.existsSync(path.join(root, dir, "index.html")),
);

if (foundBuild) {
  report(
    "PASS",
    `A prebuilt client is present at ${foundBuild.label} for static localhost serving.`,
  );
} else {
  report(
    "WARN",
    "No production build found (checked dist/index.html and build/index.html); run the local build script or dev server.",
  );
}

const env = readEnvironment();
const apiEntries = Object.entries(env).filter(([key]) =>
  /^(VITE_|REACT_APP_).*(URL|HOST|API|SOCKET|WS)/i.test(key),
);
for (const [key, value] of apiEntries) {
  if (/^https?:\/\/(?!localhost|127\.0\.0\.1|\[::1\])/i.test(value)) {
    report(
      "WARN",
      `${key} points to a non-local endpoint (${value}); offline operation may fail.`,
    );
  } else if (value) {
    report(
      "PASS",
      `${key} is configured for local/relative endpoint (${value}).`,
    );
  }
}

const failures = checks.filter((status) => status === "FAIL").length;
console.log(
  `\nResult: ${failures ? `${failures} failure(s) — client may not run offline.` : "No blocking dependency failures detected."}`,
);
process.exitCode = failures ? 1 : 0;
