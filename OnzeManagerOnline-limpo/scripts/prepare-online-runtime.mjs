import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const sourceRoot = join(rootDir, "desktop-dist");
const targetDir = join(rootDir, "desktop", "online");
const executableName = "OnzeManagerOnlineTest.exe";

async function main() {
  const sourceDir = await findLatestOnlineBuild();
  if (!sourceDir) {
    throw new Error("Nenhum build online encontrado em desktop-dist/online-test-v*. Gere o build Unity online antes.");
  }

  await mkdir(dirname(targetDir), { recursive: true });
  await rm(targetDir, { recursive: true, force: true });
  await cp(sourceDir, targetDir, { recursive: true });

  console.log(`Online runtime copiado para ${targetDir}`);
}

async function findLatestOnlineBuild() {
  if (!existsSync(sourceRoot)) {
    return "";
  }

  const entries = await readdir(sourceRoot, { withFileTypes: true });
  const candidates = entries
    .filter((entry) => entry.isDirectory() && /^online-test-v\d+$/i.test(entry.name))
    .map((entry) => ({
      name: entry.name,
      version: Number(entry.name.match(/\d+$/)?.[0] || 0),
      path: join(sourceRoot, entry.name)
    }))
    .filter((entry) => existsSync(join(entry.path, executableName)))
    .sort((a, b) => b.version - a.version);

  return candidates[0]?.path || "";
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
