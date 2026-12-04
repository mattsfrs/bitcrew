import { execFileSync } from 'node:child_process';

/**
 * Local secret storage for integration tokens.
 * On Windows the token is encrypted with DPAPI (CurrentUser scope): only this Windows user, on this machine,
 * can decrypt it, so a copy of data/nexus.db taken elsewhere is useless. No dependency: it uses PowerShell/.NET.
 * The secret travels through stdin, never through command-line arguments (which other processes can read).
 * On other systems it is stored as-is (the UI says so).
 */
export interface SecretBox {
  kind: 'dpapi' | 'plain';
  seal(plain: string): string;
  open(sealed: string): string;
}

const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command'];
const ADD_TYPE = 'Add-Type -AssemblyName System.Security;';

function ps(script: string, input: string): string {
  return execFileSync('powershell.exe', [...PS, script], { input, encoding: 'utf8', windowsHide: true, timeout: 20_000, maxBuffer: 1 << 20 }).trim();
}

export const dpapiBox: SecretBox = {
  kind: 'dpapi',
  seal(plain) {
    const out = ps(`${ADD_TYPE}$t=[Console]::In.ReadToEnd();$b=[Text.Encoding]::UTF8.GetBytes($t);` +
      `[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($b,$null,'CurrentUser'))`, plain);
    if (!/^[A-Za-z0-9+/=]+$/.test(out)) throw new Error('Falha ao proteger o token com o Windows.');
    return `dpapi:${out}`;
  },
  open(sealed) {
    if (sealed.startsWith('plain:')) return sealed.slice(6);
    if (!sealed.startsWith('dpapi:')) throw new Error('Formato de token desconhecido.');
    return ps(`${ADD_TYPE}$s=[Console]::In.ReadToEnd().Trim();$b=[Convert]::FromBase64String($s);` +
      `[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect($b,$null,'CurrentUser'))`, sealed.slice(6));
  },
};

export const plainBox: SecretBox = {
  kind: 'plain',
  seal: (plain) => `plain:${plain}`,
  open: (sealed) => {
    if (sealed.startsWith('plain:')) return sealed.slice(6);
    throw new Error('Este token foi protegido pelo Windows e só pode ser lido no computador e usuário que o salvaram.');
  },
};

export function defaultSecretBox(): SecretBox {
  return process.platform === 'win32' ? dpapiBox : plainBox;
}

export function sealedKind(sealed: string | null | undefined): 'dpapi' | 'plain' | null {
  if (!sealed) return null;
  return sealed.startsWith('dpapi:') ? 'dpapi' : 'plain';
}
