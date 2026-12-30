require('dotenv').config();
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const backend = path.resolve(__dirname, '..');
const { SQLITE_DB_PATH, UPLOADS_DIR, OUTPUTS_DIR, BACKUP_DIR, PYTHON_BIN } = process.env;

async function run(operation, ...args) {
  if (operation === 'backup') {
    if (!BACKUP_DIR || !path.isAbsolute(BACKUP_DIR)) throw new Error('Set an absolute BACKUP_DIR');
    args = [BACKUP_DIR, path.resolve(backend, SQLITE_DB_PATH || 'attainment.db'),
      path.resolve(backend, UPLOADS_DIR || 'uploads'), path.resolve(backend, OUTPUTS_DIR || 'outputs')];
  } else if (operation !== 'restore' || args.length !== 2) {
    throw new Error('Expected restore source and new target');
  }
  const { JWT_SECRET, ...env } = process.env;
  const { stdout } = await promisify(execFile)(PYTHON_BIN || 'python',
    [path.join(__dirname, 'snapshot.py'), operation, ...args],
    { env, windowsHide: true, timeout: 30 * 60 * 1000 });
  console.log(JSON.stringify({ event: operation + '_complete', ...JSON.parse(stdout) }));
}

function schedule() {
  if (!BACKUP_DIR) return;
  const fs = require('node:fs/promises');
  async function due() {
    if (!path.isAbsolute(BACKUP_DIR)) throw new Error('Invalid backup destination');
    await fs.mkdir(BACKUP_DIR, { mode: 0o700, recursive: true });
    const latest = (await fs.readdir(BACKUP_DIR)).filter(n => /^\d{8}T\d{6}Z-[a-f0-9]{32}$/.test(n)).sort().pop();
    if (latest) {
      const info = await fs.stat(path.join(BACKUP_DIR, latest, 'manifest.json')).catch(() => null);
      if (info && Date.now() - info.mtimeMs < 86400000) return;
    }
    await run('backup');
  }
  const check = () => due().catch(() => console.error(JSON.stringify({ event: 'backup_failed' })));
  check();
  const timer = setInterval(check, 3600000);
  timer.unref();
}

if (require.main === module) {
  run(...process.argv.slice(2)).catch(() => {
    console.error(JSON.stringify({ event: 'snapshot_operation_failed' }));
    process.exitCode = 1;
  });
}
module.exports = { schedule };
