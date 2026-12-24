import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { HealthStore } from './store.mjs';
import { collectHistory, planHistory } from '../../src/domain/history.js';
export { DEFAULT_HISTORY_DAYS, MAX_HISTORY_DAYS, planHistory } from '../../src/domain/history.js';

const execute = promisify(execFile);
const readJSON = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));

function cliRunner(root) {
  const environment = { ...process.env, GHEALTH_CONFIG_DIR: path.join(root, '.private', 'ghealth'), GHEALTH_PROFILE: 'default' };
  for (const key of ['GHEALTH_ACCESS_TOKEN', 'GHEALTH_CREDENTIALS_FILE', 'GHEALTH_BASE_URL', 'GHEALTH_FORMAT']) delete environment[key];
  return async args => {
    try { await execute(path.join(root, '.tools', 'ghealth.exe'), args, { cwd: root, env: environment, windowsHide: true, timeout: 120000, maxBuffer: 1024 * 1024 }); }
    catch (error) {
      const output = `${error.stderr ?? ''}\n${error.stdout ?? ''}`;
      const reason = /invalid_grant|invalid_token|not authenticated|expired|401|authorization|authenticate/i.test(output) ? 'authorization: Google login needs to be renewed.'
        : /403|permission|scope/i.test(output) ? 'permission: Google rejected the requested read access.'
          : error.killed ? 'Health request timed out.' : 'Health request failed. Check the network and try again.';
      throw Object.assign(new Error(reason, { cause: error }), { status: Number(output.match(/"status"\s*:\s*(\d+)/)?.[1]) || null });
    }
  };
}

export async function fetchHistory(root, { from, to, runCli = cliRunner(root), onProgress } = {}) {
  const plan = planHistory({ from, to });
  const archive = path.join(root, 'data');
  await mkdir(archive, { recursive: true });
  const directory = await mkdtemp(path.join(archive, new Date().toISOString().replace(/[-:.]/g, '') + '-'));
  await mkdir(path.join(directory, '.parts'));
  await runCli(['config', 'set', 'timezone', 'Asia/Singapore']);
  const manifest = await collectHistory(plan, async ({ type, operation, from, to, token, id }, file) => {
    const args = operation === 'identity' ? ['user', 'identity'] : ['data', type, operation, '--raw', '--format', 'json'];
    if (from) args.push('--from', from, '--to', to);
    if (id) args.push('--id', id);
    if (operation === 'list') args.push('--limit', '500');
    if (token) args.push('--page-token', token);
    const output = path.join(directory, file);
    await runCli([...args, '--output', output]);
    const response = await readJSON(output);
    if (operation === 'daily-rollup' && response.nextPageToken) throw new Error('Rollup pagination did not finish.');
    return response;
  }, async (file, value) => {
    const target = path.join(directory, file);
    await writeFile(target + '.tmp', JSON.stringify(value));
    await rename(target + '.tmp', target);
  }, { onProgress, readCoverage(account, start, end) {
    const store = new HealthStore(root);
    try { store.importExports(); return store.coveredDays(account, start, end); }
    finally { store.close(); }
  } });
  if (!manifest) {
    // Only this invocation's unique scratch directory exists for an already completed range.
    await unlink(path.join(directory, 'identity.json'));
    await rmdir(path.join(directory, '.parts'));
    await rmdir(directory);
    return { directory: null, manifest: null };
  }
  return { directory, manifest };
}
