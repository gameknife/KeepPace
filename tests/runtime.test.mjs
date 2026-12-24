import test from 'node:test';
import assert from 'node:assert/strict';
import { powerShellCandidates, runPowerShell } from '../legacy/server/runtime.mjs';

const environment = { PERSONAL_HEALTH_PWSH: 'C:\\old-runtime\\pwsh.exe', SystemRoot: 'C:\\Windows' };

test('PowerShell includes the configured runtime, current PATH and built-in Windows fallback', () => {
  assert.deepEqual(powerShellCandidates(environment), [environment.PERSONAL_HEALTH_PWSH, 'pwsh.exe', 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe']);
  assert.equal(powerShellCandidates({ PERSONAL_HEALTH_PWSH: 'pwsh.exe' }).length, 2);
  assert.equal(powerShellCandidates({ PERSONAL_HEALTH_PWSH: '' })[0], 'pwsh.exe');
});

test('a broken cached executable and unavailable PATH fall back without changing sync arguments', async () => {
  const attempts = [], args = ['-NoProfile', '-File', 'health.ps1', '-Action', 'Fetch'];
  const result = await runPowerShell(async (command, receivedArgs) => {
    attempts.push(command);
    assert.deepEqual(receivedArgs, args);
    if (attempts.length <= 2) throw Object.assign(new Error('spawn failed'), { code: attempts.length === 1 ? 'UNKNOWN' : 'ENOENT' });
    return 'synced';
  }, args, environment);
  assert.equal(result, 'synced');
  assert.deepEqual(attempts, powerShellCandidates(environment));
});

test('authentication, query and timeout failures do not retry a script that already ran', async () => {
  for (const message of ['Google 授权已失效', 'Google 拒绝了访问', '同步等待超时']) {
    let attempts = 0;
    const failure = new Error(message);
    await assert.rejects(runPowerShell(async () => { attempts++; throw failure; }, [], environment), error => error === failure);
    assert.equal(attempts, 1);
  }
});

test('unavailable runtimes report an actionable error without exposing local executable paths', async () => {
  await assert.rejects(runPowerShell(async () => { throw Object.assign(new Error('spawn C:\\private-path failed'), { code: 'EACCES' }); }, [], environment), error => {
    assert.match(error.message, /无法启动本地同步工具/);
    assert.doesNotMatch(error.message, /private-path/);
    assert.equal(error.cause.code, 'EACCES');
    return true;
  });
});
