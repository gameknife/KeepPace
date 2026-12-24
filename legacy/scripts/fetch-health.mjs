import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchHistory, planHistory } from '../server/history-sync.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try {
  const options = {};
  let preview = false;
  const args = process.argv.slice(2);
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--preview') preview = true;
    else if (['--from', '--to'].includes(args[index]) && args[index + 1]) options[args[index].slice(2)] = args[++index];
    else throw new Error('Supported arguments: --from YYYY-MM-DD --to YYYY-MM-DD --preview');
  }
  if (preview) console.log(JSON.stringify(planHistory(options), null, 2));
  else {
    const { manifest } = await fetchHistory(root, { ...options, onProgress: progress => console.log(`Fetching ${progress.type}: ${progress.from} to ${progress.to}`) });
    if (manifest) {
      console.log(`Synced ${manifest.from} to ${manifest.to_inclusive}.`);
      for (const result of manifest.results) console.log(`${result.type}: ${result.rows} rows, complete`);
    } else console.log('This date range has already been synced.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
