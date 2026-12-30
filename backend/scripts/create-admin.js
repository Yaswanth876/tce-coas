require('dotenv').config();
const { createInterface } = require('node:readline/promises');
const { Writable } = require('node:stream');
const { Transaction } = require('sequelize');
const { validPassword } = require('../config/security');
const { sequelize, User } = require('../models');
const bcrypt = require('bcrypt');

async function readPassword() {
  if (!process.stdin.isTTY) {
    let input = '';
    for await (const part of process.stdin) input += part;
    return input.replace(/\r?\n$/, '');
  }
  const silent = new Writable({ write(chunk, encoding, done) { done(); } });
  const rl = createInterface({ input: process.stdin, output: silent, terminal: true, historySize: 0 });
  try {
    process.stdout.write('New admin password (hidden): ');
    return await rl.question('');
  } finally {
    rl.close();
    process.stdout.write('\n');
  }
}

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!/^[^@\s]+@tce\.edu$/.test(email || '')) throw new Error();
  const password = await readPassword();
  if (!validPassword(password) || /[\r\n]/.test(password)) throw new Error();
  const hash = await bcrypt.hash(password, 12);
  await sequelize.sync();
  await sequelize.transaction({ type: Transaction.TYPES.IMMEDIATE }, async transaction => {
    if (await User.count({ where: { role: 'admin' }, transaction })) throw new Error();
    await User.create({ email, password_hash: hash, full_name: 'Administrator', role: 'admin' }, { transaction });
  });
  console.log('First administrator created');
}

main().catch(() => {
  console.error('Admin creation refused. Check email, password, existing accounts and database configuration.');
  process.exitCode = 1;
}).finally(() => sequelize.close());
