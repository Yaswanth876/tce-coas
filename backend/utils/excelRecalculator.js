const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');

async function recalculateExcelFormulas(filePath) {
  const command = process.env.SOFFICE_BIN || (process.platform === 'win32'
    ? 'C:\\Program Files\\LibreOffice\\program\\soffice.com' : 'libreoffice');
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'coas-'));
  try {
    const profile = pathToFileURL(path.join(temp, 'profile')).href;
    const { JWT_SECRET, ...env } = process.env;
    await promisify(execFile)(command, [
      '-env:UserInstallation=' + profile, '--headless', '--norestore',
      '--convert-to', 'xlsx', '--outdir', temp, filePath
    ], { timeout: 90000, windowsHide: true, env });
    await fs.copyFile(path.join(temp, path.basename(filePath)), filePath);
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
}
module.exports = { recalculateExcelFormulas };
