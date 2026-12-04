import path from 'node:path';

/** True when `candidate` resolves inside `root` (path traversal protection). */
export function isInside(root: string, candidate: string): boolean {
  const r = path.resolve(root);
  const c = path.resolve(r, candidate);
  const rel = path.relative(r, c);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * A project folder becomes the agent's whole world (cwd + guard root). Refuse folders that would expose far more than
 * a project: disk roots, the user's home itself, system folders, and the Bitcrew installation (its data and token).
 */
export function isSafeProjectDir(dir: string, nexusRoot: string, home = process.env.USERPROFILE ?? process.env.HOME ?? ''): boolean {
  return projectDirProblem(dir, nexusRoot, home) === null;
}

/** Same rule as isSafeProjectDir, with the reason in pt-BR (null = allowed). */
export function projectDirProblem(dir: string, nexusRoot: string, home = process.env.USERPROFILE ?? process.env.HOME ?? ''): string | null {
  const d = path.resolve(dir);
  const same = (a: string, b: string) => path.relative(a, b) === '';
  if (same(d, path.parse(d).root)) return 'é a raiz do disco';
  if (home && same(d, path.resolve(home))) return 'é a sua pasta de usuário inteira';
  const projectsDir = path.join(nexusRoot, 'projects');
  const inProjects = isInside(projectsDir, d) && !same(d, projectsDir);
  if (!inProjects && isInside(nexusRoot, d)) return 'fica dentro da instalação da Bitcrew (use uma subpasta de projects/)';
  if (!inProjects && isInside(d, nexusRoot)) return 'contém a instalação da Bitcrew (escolha uma subpasta própria para o projeto)';
  const sys = [process.env.SystemRoot, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramData, '/etc', '/usr', '/bin', '/var']
    .filter((x): x is string => !!x);
  return sys.some((p) => isInside(p, d) || isInside(d, p)) ? 'é uma pasta do sistema' : null;
}

/** Cleans a path pasted from Windows Explorer ("Copiar como caminho" adds quotes) or with trailing separators. */
export function cleanLocalPath(raw: string): string {
  let p = raw.trim();
  if (p.length >= 2 && ((p.startsWith('"') && p.endsWith('"')) || (p.startsWith("'") && p.endsWith("'")))) p = p.slice(1, -1).trim();
  if (p.length > 3) p = p.replace(/[\\/]+$/, '');
  return p;
}
