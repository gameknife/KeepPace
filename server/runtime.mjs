import path from 'node:path';

export const isProcessLaunchError = error => ['ENOENT', 'EACCES', 'EPERM', 'ENOEXEC', 'UNKNOWN'].includes(error?.code);

export function powerShellCandidates(environment = process.env) {
  return [...new Set([
    environment.PERSONAL_HEALTH_PWSH,
    'pwsh.exe',
    path.win32.join(environment.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
  ].filter(command => typeof command === 'string' && command.trim()))];
}

export async function runPowerShell(runCommand, args, environment = process.env) {
  let launchError;
  for (const command of powerShellCandidates(environment)) {
    try { return await runCommand(command, args); }
    catch (error) {
      // Only retry if Windows could not start the executable. A running script
      // may already have fetched data; authentication and query failures must surface.
      if (!isProcessLaunchError(error)) throw error;
      launchError = error;
    }
  }
  throw new Error('无法启动本地同步工具，请检查 Windows PowerShell 是否可用。', { cause: launchError });
}
