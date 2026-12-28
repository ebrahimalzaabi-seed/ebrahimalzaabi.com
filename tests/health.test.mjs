import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/send-question/src/index.js';

for (const failed of [[], ['FATWA_QUESTIONS'], ['FATWA_EMAILS'], ['FATWA_QUESTIONS', 'FATWA_EMAILS']]) {
  test('health check with ' + (failed.join(' and ') || 'no namespace') + ' unavailable', async t => {
    t.mock.method(globalThis, 'fetch', async url => {
      if (url === 'https://api.resend.com/domains') {
        return Response.json({ data: [{
          name: 'notifications.ebrahimalzaabi.com', status: 'verified', capabilities: { sending: 'enabled' }
        }] });
      }
      assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
      return Response.json({ success: false, 'error-codes': ['invalid-input-response'] });
    });

    const calls = [];
    const env = { ADMIN_API_KEY: 'test-only' };
    for (const name of ['FATWA_QUESTIONS', 'FATWA_EMAILS']) {
      env[name] = {
        async list(options) {
          calls.push({ name, options });
          if (failed.includes(name)) throw new Error('private-service-details');
          return { keys: [], list_complete: true };
        },
      };
    }

    const response = await worker.fetch(new Request('https://example.org/health', {
      headers: { Authorization: 'Bearer test-only' },
    }), env);
    const data = await response.json();
    assert.equal(response.status, failed.length ? 503 : 200);
    assert.equal(data.status, failed.length ? 'unhealthy' : 'healthy');
    assert.equal(data.checks.kv.ok, !failed.includes('FATWA_QUESTIONS'));
    assert.equal(data.checks.emailKv.ok, !failed.includes('FATWA_EMAILS'));
    assert.doesNotMatch(JSON.stringify(data), /private-service-details/);
    assert.deepEqual(calls, ['FATWA_QUESTIONS', 'FATWA_EMAILS'].map(name => ({
      name, options: { prefix: '__health__', limit: 1 },
    })));
  });
}
