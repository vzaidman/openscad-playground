function response(body, status, tag) {
  return new Response(body, { status, headers: {
    'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff', ...(tag && { ETag: tag, 'X-Model-Revision': tag }),
  } });
}

async function replace(bucket, key, old, body) {
  await bucket.put('history/' + old.etag + '.scad', old.body);
  const saved = await bucket.put(key, body, { onlyIf: { etagMatches: old.etag } });
  return saved ? response(null, 204, saved.httpEtag) : response('A newer revision exists.', 412);
}

async function save(req, bucket, key, expected) {
  if (!/^text\/plain\b/.test(req.headers.get('content-type') || '')) return response('Use plain text.', 415);
  const limit = 2 * 1024 * 1024;
  if (!req.body || Number(req.headers.get('content-length')) > limit) return response('Invalid file size.', 413);
  const chunks = [];
  let size = 0;
  for await (const chunk of req.body) {
    size += chunk.byteLength;
    if (size > limit) return response('File too large.', 413);
    chunks.push(chunk);
  }
  if (!size) return response('An empty file cannot replace the shared model.', 400);
  const data = await new Blob(chunks).arrayBuffer();
  try { new TextDecoder('utf-8', { fatal: true }).decode(data); }
  catch { return response('Expect UTF-8 source.', 400); }
  const old = await bucket.get(key);
  if (old?.httpEtag !== expected) return response('A newer revision exists.', 412);
  return replace(bucket, key, old, data);
}

async function handle(req, env) {
  const url = new URL(req.url);
  if (url.pathname !== '/api/model') return env.ASSETS ? env.ASSETS.fetch(req) : response('Not found', 404);
  const { headers, method } = req;
  const email = headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  const editors = (env.DESIGN_EDITORS || '').toLowerCase().split(',').map(email => email.trim());
  if (!headers.get('oai-authenticated-user-id') || !email || !editors.includes(email)) {
    return response('Sign in with a participating account.', 403);
  }
  const slot = url.searchParams.get('slot') ?? 'main';
  if (!['main', 'draft-1', 'draft-2'].includes(slot)) return response('Unknown slot.', 404);
  const bucket = env.BUCKET;
  const mainKey = env.MAIN_OBJECT_KEY || 'design/main.scad';
  const key = slot === 'main' ? mainKey : 'design/slots/' + slot + '.scad';

  if (method === 'GET' || method === 'HEAD') {
    const main = await bucket.get(mainKey);
    if (!main) return response('Upload an initial SCAD file to the configured Main key.', 503);
    let item = slot === 'main' ? main : await bucket.get(key);
    if (!item) {
      await bucket.put(key, main.body, { onlyIf: { etagDoesNotMatch: '*' } });
      item = await bucket.get(key);
    }
    if (!item) return response('Could not load the file.', 503);
    const result = response(method === 'HEAD' ? null : item.body, 200, item.httpEtag);
    result.headers.set('X-Main-Revision', main.httpEtag);
    return result;
  }

  if (method !== 'PUT' && method !== 'POST') return response('Method not allowed', 405);
  if (headers.get('origin') !== url.origin) return response('Invalid origin', 403);
  // Older tabs send If-Match with a weak ETag after proxy compression.
  const expected = (headers.get('X-Model-Revision') ?? headers.get('if-match'))?.replace(/^W\//, '');
  if (!expected || !/^"[0-9a-f-]{16,80}"$/i.test(expected)) return response('A saved version is required.', 428);
  if (method === 'PUT') return save(req, bucket, key, expected);
  if (slot === 'main' || url.searchParams.get('action') !== 'promote') return response('Unknown action.', 400);

  const [draft, main] = await Promise.all([bucket.get(key), bucket.get(mainKey)]);
  if (draft?.httpEtag !== expected) return response('The draft changed. Load latest before promoting.', 412);
  if (main?.httpEtag !== headers.get('X-Main-Revision')) {
    return response('Main changed. Review Main and reopen this draft before promoting.', 412);
  }
  return replace(bucket, mainKey, main, draft.body);
}

export default { fetch: handle };
