import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = path.resolve(scriptDirectory, "..");
const semverPattern =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const installerPrefixPattern =
  /SkyMusicPlay-Lite_\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?_Windows-x64_/g;

function packageInstallerNames(version) {
  return [
    `SkyMusicPlay-Lite_${version}_Windows-x64_Setup.exe`,
    `SkyMusicPlay-Lite_${version}_Windows-x64_WebView2-Offline_Setup.exe`,
  ];
}

function replacePackageJsonVersion(text, version) {
  const data = JSON.parse(text);
  data.version = version;
  return serializeJsonWithOriginalLineEndings(text, data);
}

function replacePackageLockVersion(text, version) {
  const data = JSON.parse(text);
  data.version = version;
  if (data.packages?.[""] === undefined) {
    throw new Error("package-lock.json has no root package entry.");
  }
  data.packages[""].version = version;
  return serializeJsonWithOriginalLineEndings(text, data);
}

function replaceCargoManifestVersion(text, version) {
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const packageVersionLine = findCargoManifestVersionLine(lines);

  if (packageVersionLine === null) {
    throw new Error('Cargo.toml has no [package] version.');
  }
  lines[packageVersionLine] = lines[packageVersionLine].replace(
    /^version\s*=\s*"[^"]*"/,
    `version = "${version}"`,
  );
  return lines.join(newline);
}

function readCargoManifestVersion(text) {
  const lines = text.split(/\r?\n/);
  const line = findCargoManifestVersionLine(lines);
  return line === null
    ? null
    : lines[line].match(/"([^"]+)"/)?.[1] ?? null;
}

function findCargoManifestVersionLine(lines) {
  let inPackageSection = false;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() === "[package]") {
      inPackageSection = true;
      continue;
    }
    if (inPackageSection && line.trim().startsWith("[")) {
      return null;
    }
    if (inPackageSection && /^version\s*=\s*"/.test(line)) {
      return index;
    }
  }

  return null;
}

function replaceCargoLockVersion(text, version) {
  const pattern =
    /(name = "sky-music-play-lite"\r?\nversion = ")[^"]+(")/;
  if (!pattern.test(text)) {
    throw new Error('Cargo.lock has no "sky-music-play-lite" package entry.');
  }
  return text.replace(pattern, `$1${version}$2`);
}

function replaceTauriConfigVersion(text, version) {
  const data = JSON.parse(text);
  data.version = version;
  return serializeJsonWithOriginalLineEndings(text, data);
}

function serializeJsonWithOriginalLineEndings(text, data) {
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const serialized = JSON.stringify(data, null, 2).replace(/\n/g, newline);
  return text.endsWith("\n") ? `${serialized}${newline}` : serialized;
}

function replaceReleaseNotesInstallerVersions(text, version) {
  return text.replace(
    installerPrefixPattern,
    `SkyMusicPlay-Lite_${version}_Windows-x64_`,
  );
}

function readVersions(files) {
  const errors = [];
  let packageVersion = null;

  try {
    packageVersion = JSON.parse(files.packageJson).version;
  } catch (error) {
    errors.push(`package.json: ${error.message}`);
  }

  try {
    const packageLock = JSON.parse(files.packageLock);
    if (packageLock.version !== packageVersion) {
      errors.push(
        `package-lock.json version is ${packageLock.version}, expected ${packageVersion}.`,
      );
    }
    if (packageLock.packages?.[""]?.version !== packageVersion) {
      errors.push(
        `package-lock.json root package version is ${packageLock.packages?.[""]?.version}, expected ${packageVersion}.`,
      );
    }
  } catch (error) {
    errors.push(`package-lock.json: ${error.message}`);
  }

  try {
    const tauriConfig = JSON.parse(files.tauriConfig);
    if (tauriConfig.version !== packageVersion) {
      errors.push(
        `tauri.conf.json version is ${tauriConfig.version}, expected ${packageVersion}.`,
      );
    }
  } catch (error) {
    errors.push(`tauri.conf.json: ${error.message}`);
  }

  const cargoManifestVersion = readCargoManifestVersion(files.cargoManifest);
  if (cargoManifestVersion !== packageVersion) {
    errors.push(
      `Cargo.toml version is ${cargoManifestVersion ?? "missing"}, expected ${packageVersion}.`,
    );
  }

  const cargoLockMatch = files.cargoLock.match(
    /name = "sky-music-play-lite"\r?\nversion = "([^"]+)"/,
  );
  if (cargoLockMatch?.[1] !== packageVersion) {
    errors.push(
      `Cargo.lock version is ${cargoLockMatch?.[1] ?? "missing"}, expected ${packageVersion}.`,
    );
  }

  if (typeof packageVersion !== "string" || !semverPattern.test(packageVersion)) {
    errors.push(`package.json version "${packageVersion}" is not a valid release version.`);
  }

  return { errors, packageVersion };
}

function readReleaseFiles(rootDir) {
  return Promise.all(
    [
      ["packageJson", "package.json"],
      ["packageLock", "package-lock.json"],
      ["cargoManifest", "src-tauri/Cargo.toml"],
      ["cargoLock", "src-tauri/Cargo.lock"],
      ["tauriConfig", "src-tauri/tauri.conf.json"],
      ["releaseNotes", ".github/release-notes.md"],
    ].map(async ([key, relativePath]) => [
      key,
      await readFile(path.join(rootDir, relativePath), "utf8"),
    ]),
  ).then(Object.fromEntries);
}

async function verifyRelease(rootDir, tag) {
  const files = await readReleaseFiles(rootDir);
  const { errors, packageVersion } = readVersions(files);

  if (packageVersion !== null) {
    const installerNames = packageInstallerNames(packageVersion);
    for (const name of installerNames) {
      if (!files.releaseNotes.includes(name)) {
        errors.push(`.github/release-notes.md does not reference ${name}.`);
      }
    }

    const noteVersions = new Set(
      [...files.releaseNotes.matchAll(installerPrefixPattern)].map((match) =>
        match[0].match(/^SkyMusicPlay-Lite_(.+)_Windows-x64_$/)?.[1],
      ),
    );
    for (const noteVersion of noteVersions) {
      if (noteVersion !== packageVersion) {
        errors.push(
          `.github/release-notes.md references installer version ${noteVersion}, expected ${packageVersion}.`,
        );
      }
    }
  }

  if (tag !== undefined && tag !== `v${packageVersion}`) {
    errors.push(`Tag ${tag} does not match package version v${packageVersion}.`);
  }

  if (errors.length > 0) {
    throw new Error(errors.join("\n"));
  }

  console.log(`Release metadata is consistent for ${packageVersion}.`);
}

async function prepareRelease(rootDir, nextVersion) {
  if (!semverPattern.test(nextVersion)) {
    throw new Error(`"${nextVersion}" is not a valid release version.`);
  }

  const files = await readReleaseFiles(rootDir);
  const currentVersion = JSON.parse(files.packageJson).version;
  if (currentVersion === nextVersion) {
    throw new Error(`Version is already ${nextVersion}.`);
  }

  const nextFiles = {
    packageJson: replacePackageJsonVersion(files.packageJson, nextVersion),
    packageLock: replacePackageLockVersion(files.packageLock, nextVersion),
    cargoManifest: replaceCargoManifestVersion(files.cargoManifest, nextVersion),
    cargoLock: replaceCargoLockVersion(files.cargoLock, nextVersion),
    tauriConfig: replaceTauriConfigVersion(files.tauriConfig, nextVersion),
    releaseNotes: replaceReleaseNotesInstallerVersions(
      files.releaseNotes,
      nextVersion,
    ),
  };
  const relativePaths = {
    packageJson: "package.json",
    packageLock: "package-lock.json",
    cargoManifest: "src-tauri/Cargo.toml",
    cargoLock: "src-tauri/Cargo.lock",
    tauriConfig: "src-tauri/tauri.conf.json",
    releaseNotes: ".github/release-notes.md",
  };

  for (const [key, content] of Object.entries(nextFiles)) {
    if (content !== files[key]) {
      await writeFile(path.join(rootDir, relativePaths[key]), content, "utf8");
      console.log(`Updated ${relativePaths[key]}`);
    }
  }

  console.log(
    `Prepared ${nextVersion}. Update the release notes body, then run release:verify.`,
  );
}

function parseArguments(argv) {
  const [command, ...rest] = argv;
  let rootDir = defaultProjectRoot;
  let tag;
  let version;

  for (let index = 0; index < rest.length; index += 1) {
    const argument = rest[index];
    if (argument === "--root" || argument === "--tag") {
      const value = rest[index + 1];
      if (value === undefined) {
        throw new Error(`${argument} requires a value.`);
      }
      if (argument === "--root") {
        rootDir = path.resolve(value);
      } else {
        tag = value;
      }
      index += 1;
    } else if (command === "prepare" && version === undefined) {
      version = argument;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }

  return { command, rootDir, tag, version };
}

async function main() {
  const { command, rootDir, tag, version } = parseArguments(
    process.argv.slice(2),
  );

  if (command === "verify") {
    await verifyRelease(rootDir, tag);
  } else if (command === "prepare") {
    if (version === undefined) {
      throw new Error("Usage: npm run release:prepare -- <version>");
    }
    await prepareRelease(rootDir, version);
  } else {
    throw new Error(
      "Usage: npm run release:prepare -- <version> | npm run release:verify",
    );
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
