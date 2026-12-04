import { Fragment, type ReactNode } from 'react';

/**
 * Minimal, safe markdown renderer (read-only knowledge base and reports).
 * Builds React elements only — no HTML injection, no links that navigate, no new dependency.
 * Supports: headings, paragraphs, lists, blockquotes, fenced code, tables, rules, **bold**, *em*, `code`, [text](url).
 */
function inline(text: string, key = 0): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = key * 1000;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (m[1]) out.push(<code key={i++} className="rounded bg-elevated px-1 font-mono text-[0.9em]">{t.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={i++} className="font-semibold text-text">{inline(t.slice(2, -2), i)}</strong>);
    else if (m[3]) out.push(<em key={i++}>{t.slice(1, -1)}</em>);
    else if (m[4]) {
      const label = /^\[([^\]]+)\]/.exec(t)?.[1] ?? t;
      const href = /\(([^)]+)\)$/.exec(t)?.[1] ?? '';
      out.push(<span key={i++} className="text-accent-2 underline decoration-dotted" title={href}>{label}</span>);
    }
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (row: string) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) { i++; continue; }
    const fence = /^```/.exec(line);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i]!)) body.push(lines[i++]!);
      i++;
      blocks.push(<pre key={k++} className="scroll-thin overflow-x-auto rounded-md border border-border-subtle bg-bg p-3 font-mono text-2xs leading-relaxed">{body.join('\n')}</pre>);
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const size = ['text-lg', 'text-base', 'text-sm', 'text-xs'][h[1]!.length - 1];
      blocks.push(<div key={k++} role="heading" aria-level={h[1]!.length} className={`${size} mt-4 font-semibold text-text first:mt-0`}>{inline(h[2]!, k)}</div>);
      i++;
      continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) { blocks.push(<hr key={k++} className="border-border-subtle" />); i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1]!)) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]!)) rows.push(cells(lines[i++]!));
      blocks.push(
        <div key={k++} className="scroll-thin overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr>{head.map((c, j) => <th key={j} className="border-b border-border px-2 py-1 text-left font-semibold text-text-2">{inline(c, j)}</th>)}</tr></thead>
            <tbody>{rows.map((r, ri) => <tr key={ri} className="border-b border-border-subtle">{r.map((c, j) => <td key={j} className="px-2 py-1 align-top">{inline(c, j)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^>\s?/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i]!)) body.push(lines[i++]!.replace(/^>\s?/, ''));
      blocks.push(<blockquote key={k++} className="border-l-2 border-accent-2/60 pl-3 text-text-2">{inline(body.join(' '), k)}</blockquote>);
      continue;
    }
    const li = /^\s*([-*]|\d+[.)])\s+/;
    if (li.test(line)) {
      const ordered = /^\s*\d/.test(line);
      const items: string[] = [];
      while (i < lines.length && li.test(lines[i]!)) items.push(lines[i++]!.replace(li, ''));
      const List = ordered ? 'ol' : 'ul';
      blocks.push(<List key={k++} className={`${ordered ? 'list-decimal' : 'list-disc'} space-y-0.5 pl-5`}>{items.map((t, j) => <li key={j}>{inline(t, j)}</li>)}</List>);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,4}\s|```|>|\s*([-*]|\d+[.)])\s+|\s*\|)/.test(lines[i]!)) para.push(lines[i++]!);
    if (!para.length) para.push(lines[i++]!);
    blocks.push(<p key={k++}>{inline(para.join(' '), k)}</p>);
  }
  return <div className="space-y-2.5 text-[13px] leading-relaxed text-text-2">{blocks.map((b, j) => <Fragment key={j}>{b}</Fragment>)}</div>;
}
