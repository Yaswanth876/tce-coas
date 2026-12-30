const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');

const random = () => randomBytes(40).toString('base64url');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coas-test-'));
const storage = {
  SQLITE_DB_PATH: path.join(root, 'test.db'), UPLOADS_DIR: path.join(root, 'uploads'),
  OUTPUTS_DIR: path.join(root, 'outputs')
};
Object.assign(process.env, storage, {
  JWT_SECRET: random(), NODE_ENV: 'production', CORS_ORIGIN: 'https://ui.example.org',
  PYTHON_STAGE_DIR: path.resolve(__dirname, '..'), PYTHON_BIN: process.env.PYTHON_BIN || (process.platform === 'win32' ? 'python' : 'python3')
});
const app = require('../server');
const { sequelize, User, Report } = require('../models');
const pw = random();
const backupDir = path.join(root, 'snapshots');
const snapshot = (...args) => spawnSync(process.execPath, [
  path.join(__dirname, '../scripts/backup.js'), ...args
], { env: { ...process.env, BACKUP_DIR: backupDir } }).status;

// Exercise the actual startup path with independent processes and no in-memory state.
async function verifyAfterStart(paths, token, reportId, expected) {
  const child = spawn(process.execPath, [path.join(__dirname, '../server.js')], {
    env: { ...process.env, ...paths, PORT: '0', BACKUP_DIR: '' },
    stdio: ['ignore', 'pipe', 'ignore']
  });
  const exit = once(child, 'exit');
  try {
    const line = await Promise.race([once(child.stdout, 'data'), exit]);
    const port = String(line[0]).match(/Listening on port (\d+)/)?.[1];
    assert.ok(port, 'Server did not start');
    const request = route => fetch('http://127.0.0.1:' + port + route, {
      headers: { Authorization: 'Bearer ' + token }
    });
    const response = await request('/api/reports/download/' + reportId);
    assert.equal(response.status, 200);
    assert.ok(expected.equals(Buffer.from(await response.arrayBuffer())));
    const courses = await (await request('/api/subjects')).json();
    assert.equal(courses.subjects[0].files.length, 5);
    for (const name of fs.readdirSync(storage.UPLOADS_DIR)) {
      assert.ok(fs.readFileSync(path.join(storage.UPLOADS_DIR, name)).equals(
        fs.readFileSync(path.join(paths.UPLOADS_DIR, name))));
    }
  } finally {
    child.kill();
    await exit;
  }
}
const email = label => label + '@tce.edu';
const bootstrap = () => spawnSync(process.execPath, [path.join(__dirname, '../scripts/create-admin.js'), email('synthetic-admin')], { input: pw }).status;

test('production accounts, assignment and individual file boundaries', async t => {
  await sequelize.sync();
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    await sequelize.close();
  });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  async function call(route, token, body, status = 200, method = body ? 'POST' : 'GET') {
    const form = body instanceof FormData;
    const response = await fetch(base + route, {
      method, headers: {
        // Synchronous fixture conversions can exceed the server's idle socket timeout.
        Connection: 'close',
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(!form && { 'Content-Type': 'application/json' })
      }, body: form ? body : body ? JSON.stringify(body) : undefined
    });
    assert.equal(response.status, status, method + ' ' + route + ' returned ' + response.status);
    if (response.headers.get('content-type')?.includes('application/json')) {
      const data = await response.json();
      assert.ok(!JSON.stringify(data).includes('report_file_path'));
      return data;
    }
    return Buffer.from(await response.arrayBuffer());
  }
  const login = async name => (await call('/api/auth/login', null, { email: email(name), password: pw })).token;
  const allowed = await fetch(base + '/api/health', { headers: { Origin: process.env.CORS_ORIGIN } });
  assert.equal(allowed.headers.get('access-control-allow-origin'), process.env.CORS_ORIGIN);
  assert.equal(allowed.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(allowed.headers.get('cache-control'), 'no-store');
  const denied = await fetch(base + '/api/health', { headers: { Origin: 'https://other.example.org' } });
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
  for (const key of ['', 'x'.repeat(48), 'placeholder'.repeat(5)]) {
    const check = spawnSync(process.execPath, ['-e', "require('./config/security')"], {
      cwd: path.join(__dirname, '..'), env: { ...process.env, JWT_SECRET: key }
    });
    assert.equal(check.status, 1);
    assert.ok(check.stderr.toString().includes('JWT_SECRET'));
  }
  assert.equal(await User.count(), 0);
  assert.equal(bootstrap(), 0);
  assert.notEqual(bootstrap(), 0);
  await call('/api/auth/register', null, {}, 404);
  await call('/api/auth/dev-login', null, {}, 404);
  const admin = await login('synthetic-admin');
  const add = async name => (await call('/api/admin/faculty', admin, { name, email: email(name), password: pw }, 201)).faculty;
  const first = await add('synthetic-one');
  const second = await add('synthetic-two');
  const a = await login('synthetic-one');
  const b = await login('synthetic-two');
  await call('/api/admin/faculty', a, null, 403);
  const { course } = await call('/api/admin/courses', admin, {
    course_code: 'FAKE101', course_name: 'Synthetic course', semester: 1, academic_year: '2099'
  }, 201);
  const assign = async faculty => (await call('/api/admin/assignments', admin, { faculty_id: faculty.id, course_id: course.id }, 201)).assignment;
  const assignment = await assign(first);
  const subject = { subject_id: course.id };
  const workbook = (name, file = name) => {
    const form = new FormData();
    form.append('subject_id', String(course.id));
    form.append('file', new Blob([fs.readFileSync(path.join(root, file))]), name);
    return form;
  };
  const fixture = (...args) => spawnSync(process.env.PYTHON_BIN, [path.join(__dirname, 'fake.py'), root, ...args]).status;
  assert.equal(fixture(), 0);
  await call('/api/uploads/cat1', null, workbook('cat.xlsx'), 401);
  await call('/api/uploads/cat1', b, workbook('cat.xlsx'), 403);
  await call('/api/processing/early-sem', b, subject, 403);
  assert.equal(fs.readdirSync(storage.UPLOADS_DIR).length, 0);
  await assign(second);
  for (const name of ['../cat.xlsx', 'file.docx', 'invalid..xlsx']) {
    await call('/api/uploads/cat1', a, workbook(name, 'cat.xlsx'), 400);
  }
  await call('/api/uploads/cat1', a, workbook('formula.xlsx'), 400);
  const spoof = workbook('cat.xlsx');
  spoof.set('file', new Blob([fs.readFileSync(path.join(root, 'cat.xlsx'))], { type: 'text/plain' }), 'cat.xlsx');
  await call('/api/uploads/cat1', a, spoof, 400);
  for (const [bytes, code] of [[Buffer.from('fake'), 400], [Buffer.alloc(10485761), 413]]) {
    const form = workbook('cat.xlsx');
    form.set('file', new Blob([bytes]), 'cat.xlsx');
    await call('/api/uploads/cat1', a, form, code);
  }
  assert.equal(fs.readdirSync(storage.UPLOADS_DIR).length, 0);
  await call('/api/uploads/cat1', a, workbook('cat.xlsx'), 201);
  await call('/api/uploads/ass1', a, workbook('assignment.xlsx'), 201);
  assert.equal((await call('/api/subjects/' + course.id, b)).subject.files.length, 0);
  await call('/api/processing/early-sem', b, subject, 400);
  await call('/api/reports/clear-process/' + course.id, b, {}, 403);
  await call('/uploads/' + fs.readdirSync(storage.UPLOADS_DIR)[0], null, null, 404);
  await call('/api/processing/early-sem', a, subject);
  const report = await Report.findOne();
  assert.ok(report);
  await call('/outputs/' + path.basename(report.report_file_path), null, null, 404);
  for (const route of ['download/' + report.id, 'download-file/' + report.id,
    'download/' + course.id + '/EARLY_SEM_REPORT', 'latest/' + course.id + '/EARLY_SEM_REPORT']) {
    await call('/api/reports/' + route, null, null, 401);
    await call('/api/reports/' + route, b, null, 404);
    await call('/api/reports/' + route, admin);
    await call('/api/reports/' + route, a);
  }
  assert.equal((await call('/api/reports/' + course.id, b)).count, 0);
  await call('/api/reports/' + report.id + '/submit', b, {}, 404);
  await call('/api/reports/' + report.id + '/submit', a, {});
  await call('/api/admin/reports/' + report.id + '/review', b, { action: 'Approve' }, 403);
  await call('/api/admin/reports/' + report.id + '/review', admin, { action: 'Approve' });
  await call('/api/uploads/cat2', a, workbook('cat.xlsx'), 201);
  await call('/api/uploads/ass2', a, workbook('assignment.xlsx'), 201);
  await call('/api/processing/mid-sem', a, subject);
  await call('/api/uploads/terminal', a, workbook('terminal.xlsx'), 201);
  await call('/api/processing/terminal-preview', b, subject, 400);
  const preview = await call('/api/processing/terminal-preview', a, subject);
  assert.equal(preview.data.percentages.A, 50);
  await call('/api/processing/terminal', a, { ...subject, selected_percentage: 50 });
  const result = await call('/api/reports/download/' + course.id + '/CO_ATTAINMENT_COMPLETE', a);
  fs.writeFileSync(path.join(root, 'download.xlsx'), result);
  assert.equal(fixture('verify'), 0);
  const final = await Report.findOne({ order: [['id', 'DESC']] });
  assert.equal(snapshot('backup'), 0);
  const saved = path.join(backupDir, fs.readdirSync(backupDir)[0]);
  const restored = path.join(root, 'restored');
  assert.equal(snapshot('restore', saved, restored), 0);
  assert.notEqual(snapshot('restore', saved, restored), 0);
  await verifyAfterStart(storage, a, final.id, result);
  await verifyAfterStart({
    SQLITE_DB_PATH: path.join(restored, 'attainment.db'),
    UPLOADS_DIR: path.join(restored, 'uploads'), OUTPUTS_DIR: path.join(restored, 'outputs')
  }, a, final.id, result);
  t.diagnostic('Fresh process and separate restore returned identical report bytes and five uploads');
  assert.equal((await call('/api/reports/faculty/my-reports', a)).reports.length, 3);
  await call('/api/admin/assignments/' + assignment.id, admin, undefined, 200, 'DELETE');
  await call('/api/reports/download/' + report.id, a, null, 403);
  assert.equal((await call('/api/reports/faculty/my-reports', a)).reports.length, 0);
  const office = process.env.SOFFICE_BIN || (process.platform === 'win32'
    ? 'C:\\Program Files\\LibreOffice\\program\\soffice.com' : 'libreoffice');
  const profile = require('node:url').pathToFileURL(path.join(root, 'profile')).href;
  const convert = require('node:util').promisify(require('node:child_process').execFile);
  await convert(office, ['-env:UserInstallation=' + profile, '--headless',
    '--convert-to', 'xls', '--outdir', root, path.join(root, 'terminal.xlsx')], { timeout: 60000 });
  await call('/api/uploads/cat1', b, workbook('terminal.xls'), 400);
  await call('/api/uploads/terminal', b, workbook('terminal.xls'), 201);
  assert.equal((await call('/api/processing/terminal-preview', b, subject)).data.percentages.A, 50);
  const misplaced = await Report.create({ course_id: course.id, faculty_id: second.id,
    report_name: 'Synthetic', report_file_path: path.join(root, 'download.xlsx') });
  await call('/api/reports/download/' + misplaced.id, b, null, 404);
  await call('/api/reports/download-file/' + misplaced.id, admin, null, 404);
  await call('/api/admin/faculty/' + first.id + '/reset-password', admin, { password: random() });
  await call('/api/auth/me', a, null, 401);
  for (let i = 0; i < 11; i++) {
    await call('/api/auth/login', null, { email: email('absent'), password: random() }, i < 10 ? 401 : 429);
  }
});

test('monitoring omits error text, file paths and request values', () => {
  const { errorHandler } = require('../middleware/errorHandler');
  const marker = random();
  const original = console.error;
  const events = [];
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  try {
    console.error = entry => events.push(JSON.parse(entry));
    errorHandler(new Error(marker), { method: 'GET', path: marker, route: { path: '/download/:id' } }, res);
  } finally {
    console.error = original;
  }
  assert.equal(res.code, 500);
  assert.equal(events[0].event, 'request_failed');
  assert.equal(events[0].requestId, res.body.requestId);
  assert.ok(!JSON.stringify([events, res]).includes(marker));
});
