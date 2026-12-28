// Short codes for opening a plan on another device, where pasting a link is awkward.
// POST /api/code with { search } stores the plan under its code and returns it;
// GET /api/code/:code returns the plan, or a null search for a code that is not known. The push
// tick removes codes once the plan's days have ended.
import type { Config, Context } from '@netlify/functions';
import { normaliseCode, planStillRunning } from '../../src/ui/state.ts';
import { fromThisSite, json, validSearch } from '../lib/api.ts';
import { type StoredCode, codeStore, issueCode } from '../lib/codes.ts';

export default async (req: Request, context: Context): Promise<Response> => {
  if (!fromThisSite(req)) return json({ error: 'forbidden' }, 403);

  if (req.method === 'GET') {
    const code = normaliseCode(context.params.code ?? '');
    if (!code) return json({ error: 'invalid' }, 400);
    const record = (await codeStore().get(code, { type: 'json' })) as StoredCode | null;
    return json({ search: record?.search ?? null });
  }
  if (req.method === 'POST') {
    const body = (await req.json().catch(() => null)) as { search?: unknown } | null;
    if (!validSearch(body?.search)) return json({ error: 'bad-request' }, 400);
    if (!planStillRunning(body.search)) return json({ error: 'ended' }, 400);
    const code = await issueCode(body.search);
    return code ? json({ code }) : json({ error: 'failed' }, 500);
  }
  return json({ error: 'method' }, 405);
};

export const config: Config = { path: ['/api/code', '/api/code/:code'] };
