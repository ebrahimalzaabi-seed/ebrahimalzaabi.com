const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const id = '2026-04-01-1';
const key = 'test-only';
const email = 'reader@example.org';

test('published fatawa contain no email metadata', () => {
  const lib = require('../scripts/fatwa-lib');
  const matter = require('gray-matter');
  for (const name of fs.readdirSync(lib.FATAWA_DIR).filter(name => name.endsWith('.md'))) {
    const { data } = matter.read(path.join(lib.FATAWA_DIR, name));
    assert.ok(!Object.hasOwn(data, 'email'), 'Remove private email metadata from ' + name);
  }
});

test('the email endpoint is private, per fatwa, and never cacheable', async () => {
  const { handleFatwaEmail } = await import('../workers/send-question/src/fatwa-email.mjs');
  const read = (token, name = id) => handleFatwaEmail(new Request('https://example.org/', {
    headers: token ? { Authorization: 'Bearer ' + token } : {},
  }), { ADMIN_API_KEY: key, FATWA_EMAILS: { get: async () => email } }, name);

  assert.equal((await read()).status, 401);
  assert.equal((await read('wrong')).status, 401);
  assert.equal((await read(key, '')).status, 400);
  assert.equal((await read(key, '../questions')).status, 400);
  const result = await read(key);
  assert.match(result.headers.get('Cache-Control'), /no-store/);
  assert.deepEqual(await result.json(), { email });
});

test('create, edit, clear and delete keep the address private across failures', async t => {
  const { handleFatwaEmail } = await import('../workers/send-question/src/fatwa-email.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fatwa-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.mkdirSync(path.join(tmp, 'scripts'));
  for (const file of ['fatwa-lib.js', 'fatwa-email.js']) {
    fs.copyFileSync(path.join(__dirname, '../scripts', file), path.join(tmp, 'scripts', file));
  }
  fs.symlinkSync(path.resolve(__dirname, '../node_modules'), path.join(tmp, 'node_modules'), 'dir');
  const lib = require(path.join(tmp, 'scripts/fatwa-lib'));
  const contacts = require(path.join(tmp, 'scripts/fatwa-email'));
  fs.mkdirSync(lib.FATAWA_DIR, { recursive: true });

  const db = new Map();
  const env = { ADMIN_API_KEY: key, FATWA_EMAILS: {
    get: k => db.get(k) ?? null, put: (k, v) => db.set(k, v), delete: k => db.delete(k),
  }};
  t.mock.method(global, 'fetch', (url, opts) =>
    handleFatwaEmail(new Request(url, opts), env, new URL(url).pathname.split('/').pop()));
  const savedKey = process.env.ADMIN_API_KEY;
  t.after(() => {
    if (savedKey === undefined) delete process.env.ADMIN_API_KEY;
    else process.env.ADMIN_API_KEY = savedKey;
  });
  delete process.env.ADMIN_API_KEY;
  const data = { date: '2026-04-01', title: 'عنوان', question: 'سؤال', answer: 'جواب' };
  const file = path.join(lib.FATAWA_DIR, id + '.md');
  assert.equal((await lib.createFatwa({ ...data, email })).success, false);
  assert.deepEqual(fs.readdirSync(lib.FATAWA_DIR), []);
  process.env.ADMIN_API_KEY = key;
  assert.equal((await lib.createFatwa({ ...data, email })).success, true);
  assert.equal(db.get(id), email);
  assert.equal(await contacts.get(id), email);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /email:|example.org/);
  assert.ok(!JSON.stringify(lib.getFatwaList()).includes(email));

  assert.equal((await lib.updateFatwa(id, data)).success, true);
  assert.equal(await contacts.get(id), email);
  assert.equal((await lib.updateFatwa(id, { ...data, email: '' })).success, true);
  assert.equal(await contacts.get(id), '');
  assert.equal((await lib.updateFatwa(id, { ...data, email })).success, true);

  const kv = env.FATWA_EMAILS;
  env.FATWA_EMAILS = undefined;
  await assert.rejects(contacts.get(id), /503/);
  assert.equal((await lib.updateFatwa(id, { ...data, title: 'changed', email })).success, false);
  assert.equal((await lib.deleteFatwa(id)).success, false);
  assert.equal(lib.getFatwa(id).title, data.title);
  env.FATWA_EMAILS = kv;
  assert.equal((await lib.deleteFatwa(id)).success, true);
  assert.equal(fs.existsSync(file), false);
  assert.equal(db.size, 0);
});
