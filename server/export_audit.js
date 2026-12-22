/**
 * DuvalWaters Audit Snapshot Exporter (`npm run export-audit`)
 * Builds exports/DuvalWaters_Audit_Snapshot_v<version>_YYYYMMDD.zip containing:
 *   server/, public/, data/, docs/, types/, package.json, package-lock.json,
 *   tsconfig.json, render.yaml, .gitignore, .env.example, README.md
 * Strictly excludes: node_modules/, .env, .env.* (except .env.example),
 *   *.db*, *.sqlite*, *.key, *.pem, exports/, .git/, _backups/
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const EXPORTS_DIR = path.join(ROOT, 'exports');

const INCLUDE_ITEMS = [
  'server',
  'public',
  'data',
  'docs',
  'types',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'render.yaml',
  '.gitignore',
  '.env.example',
  'README.md',
];

const FORBIDDEN_PATTERNS = [
  /(^|[\\/])node_modules([\\/]|$)/i,
  /(^|[\\/])\.env$/i,
  /(^|[\\/])\.env\.(?!example$)[^\\/]+$/i,
  /\.db(-wal|-shm)?$/i,
  /\.sqlite[^\\/]*$/i,
  /\.(key|pem)$/i,
  /(^|[\\/])exports([\\/]|$)/i,
  /(^|[\\/])\.git([\\/]|$)/i,
  /(^|[\\/])_backups([\\/]|$)/i,
];

function isForbidden(relPath) {
  return FORBIDDEN_PATTERNS.some((rx) => rx.test(relPath));
}

async function copyFiltered(src, dst, rootBase) {
  const rel = path.relative(rootBase, src);
  if (rel && isForbidden(rel)) return 0;

  const stat = await fs.stat(src);
  if (stat.isDirectory()) {
    await fs.mkdir(dst, { recursive: true });
    let count = 0;
    const entries = await fs.readdir(src);
    for (const entry of entries) {
      count += await copyFiltered(path.join(src, entry), path.join(dst, entry), rootBase);
    }
    return count;
  }

  await fs.mkdir(path.dirname(dst), { recursive: true });
  await fs.copyFile(src, dst);
  return 1;
}

async function main() {
  const pkg = JSON.parse(await fs.readFile(path.join(ROOT, 'package.json'), 'utf8'));
  const version = pkg.version || '1.6.0';
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const zipName = `DuvalWaters_Audit_Snapshot_v${version}_${ymd}.zip`;
  const zipPath = path.join(EXPORTS_DIR, zipName);

  await fs.mkdir(EXPORTS_DIR, { recursive: true });
  const stageRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'duvalwaters-audit-'));
  const stageProject = path.join(stageRoot, 'DuvalWaters');
  await fs.mkdir(stageProject, { recursive: true });

  let fileCount = 0;
  try {
    for (const item of INCLUDE_ITEMS) {
      const src = path.join(ROOT, item);
      try {
        await fs.access(src);
      } catch {
        continue;
      }
      fileCount += await copyFiltered(src, path.join(stageProject, item), ROOT);
    }

    await fs.rm(zipPath, { force: true });

    if (process.platform === 'win32') {
      const escapedStage = stageProject.replace(/'/g, "''");
      const escapedZip = zipPath.replace(/'/g, "''");
      const psScript = [
        "$ProgressPreference = 'SilentlyContinue'",
        'Add-Type -AssemblyName System.IO.Compression',
        'Add-Type -AssemblyName System.IO.Compression.FileSystem',
        `$base = (Resolve-Path -LiteralPath '${escapedStage}').Path`,
        `$zip = [System.IO.Compression.ZipFile]::Open('${escapedZip}', [System.IO.Compression.ZipArchiveMode]::Create)`,
        'try {',
        '  Get-ChildItem -LiteralPath $base -Recurse -File | ForEach-Object {',
        '    $rel = $_.FullName.Substring($base.Length + 1).Replace([char]92, [char]47)',
        '    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null',
        '  }',
        '} finally { $zip.Dispose() }',
      ].join('; ');
      execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', psScript],
        { stdio: 'inherit' }
      );
    } else {
      execFileSync('zip', ['-r', zipPath, '.'], { cwd: stageProject, stdio: 'inherit' });
    }

    const stat = await fs.stat(zipPath);
    console.log(`Audit snapshot created: ${zipPath}`);
    console.log(`Files archived: ${fileCount} | Size: ${(stat.size / 1024).toFixed(1)} KB`);
  } finally {
    await fs.rm(stageRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Audit export failed:', err);
  process.exit(1);
});
