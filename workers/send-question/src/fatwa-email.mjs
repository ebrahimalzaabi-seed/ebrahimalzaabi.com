// Server-to-server only. Never expose a directory of recipients or cache responses.
function reply(status, body) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function handleFatwaEmail(request, env, id) {
  if (!env.ADMIN_API_KEY || request.headers.get('Authorization') !== 'Bearer ' + env.ADMIN_API_KEY) {
    return reply(401, { error: 'Unauthorized' });
  }
  if (!/^\d{4}-\d{2}-\d{2}-\d+$/.test(id)) {
    return reply(400, { error: 'Invalid fatwa ID' });
  }

  try {
    switch (request.method) {
      case 'GET':
        return reply(200, { email: await env.FATWA_EMAILS.get(id) });
      case 'PUT': {
        const body = await request.json().catch(() => null);
        const email = typeof body?.email === 'string' ? body.email.trim() : '';
        if (email.length > 254 || !/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(email)) {
          return reply(400, { error: 'Invalid email' });
        }
        await env.FATWA_EMAILS.put(id, email);
        return reply(200, { success: true });
      }
      case 'DELETE':
        await env.FATWA_EMAILS.delete(id);
        return reply(200, { success: true });
      default:
        return reply(405, { error: 'Method not allowed' });
    }
  } catch {
    return reply(503, { error: 'Private email storage unavailable' });
  }
}
