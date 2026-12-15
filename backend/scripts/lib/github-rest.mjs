/**
 * The few GitHub REST calls the db-migration workflow's scripts make, with the job's GITHUB_TOKEN (env GH_TOKEN).
 * fetch only; no SDK. 🔴 Never pass a database URL to anything that imports this.
 */
const env = process.env;
const base = () => env.GITHUB_API_URL || 'https://api.github.com';
const headers = () => ({
  Authorization: `Bearer ${env.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
});

/** A call under /repos/<this repo>/. Throws on any status but 2xx, with the status and GitHub's message. */
export async function gh(route, { method = 'GET', body } = {}) {
  const r = await fetch(`${base()}/repos/${env.GITHUB_REPOSITORY}/${route}`, {
    method, headers: { ...headers(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.json()).message ?? ''; } catch { /* no body */ }
    throw new Error(`GitHub API ${method} ${route}: HTTP ${r.status}${msg ? ` (${msg})` : ''}`);
  }
  return r.status === 204 ? null : r.json();
}

/** Every page of a list call. */
export async function ghAll(route) {
  const all = [];
  for (let page = 1; page <= 30; page += 1) {
    const sep = route.includes('?') ? '&' : '?';
    const batch = await gh(`${route}${sep}per_page=100&page=${page}`);
    const items = Array.isArray(batch) ? batch : (batch.items ?? batch.workflow_runs ?? batch.check_runs ?? []);
    all.push(...items);
    if (items.length < 100) break;
  }
  return all;
}

/** A GraphQL call (the REST API cannot mark a draft PR ready for review). */
export async function graphql(query, variables) {
  const r = await fetch(`${base()}/graphql`, {
    method: 'POST', headers: { ...headers(), 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors?.length) throw new Error(`GitHub GraphQL: HTTP ${r.status} ${j.errors?.map((e) => e.message).join('; ') ?? ''}`);
  return j.data;
}
