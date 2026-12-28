// Plan codes in the blob store, issued to the page and to the connector. A code is worked out from its
// plan, so asking for the same plan again gives the same code and stores nothing more.
import { type Store, getStore } from '@netlify/blobs';
import { createHash } from 'node:crypto';
import { PLAN_CODE } from '../../src/config.ts';

const CODE_STORE = 'codes';
// A clash with another plan is rare, so a few tries always suffice.
const ATTEMPTS = 5;

export interface StoredCode {
  // The plan as a query string, the same one the page carries.
  search: string;
  createdAt: number;
}

export type CodeStore = Pick<Store, 'get' | 'setJSON'>;

export const codeStore = (): Store => getStore(CODE_STORE);

export function codeFor(search: string, attempt = 0): string {
  const digest = createHash('sha256').update(`${attempt}${search}`).digest();
  return [...digest.subarray(0, PLAN_CODE.length)]
    .map((b) => PLAN_CODE.alphabet[b % PLAN_CODE.alphabet.length])
    .join('');
}

// The code that opens a plan, or null when every try was taken by another plan.
export async function issueCode(search: string, store: CodeStore = codeStore()): Promise<string | null> {
  const record: StoredCode = { search, createdAt: Date.now() };
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const code = codeFor(search, attempt);
    const { modified } = await store.setJSON(code, record, { onlyIfNew: true });
    if (modified) return code;
    const existing = (await store.get(code, { type: 'json' })) as StoredCode | null;
    if (existing?.search === search) return code;
  }
  return null;
}
