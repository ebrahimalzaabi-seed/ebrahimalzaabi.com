// Used only by the local admin server and CLI. Never send the key to the browser.
const WORKER_URL = 'https://blue-dew-502c.ebrahimalzaabi-seed.workers.dev';

async function request(id, method, email) {
  if (!/^\d{4}-\d{2}-\d{2}-\d+$/.test(id)) throw new Error('Invalid fatwa ID');
  const key = process.env.ADMIN_API_KEY?.trim();
  if (!key) throw new Error('Set ADMIN_API_KEY in scripts/.env to manage private emails.');

  const res = await fetch(WORKER_URL + '/fatwa-emails/' + id, {
    method,
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: method === 'PUT' ? JSON.stringify({ email }) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 400) throw new Error('Invalid fatwa ID or email address.');
  if (!res.ok) throw new Error('Private email request failed (HTTP ' + res.status + ').');
  const data = await res.json();
  if (method === 'GET') {
    if (data.email === null) return '';
    if (typeof data.email === 'string' && data.email) return data.email;
  } else if (data.success === true) {
    return;
  }
  throw new Error('Unexpected response from private email storage.');
}

module.exports = {
  WORKER_URL,
  get: id => request(id, 'GET'),
  save: (id, email) => request(id, 'PUT', email),
  remove: id => request(id, 'DELETE'),
};
