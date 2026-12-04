/**
 * 10×10 pixel-art portrait generated from the character palette (original, no external assets).
 * Rows: '.' empty, h hair, s skin, e eye, t top, a accent, g glasses.
 */
const SHAPES: Record<string, string[]> = {
  "side-part": ["..hhhhhh..", ".hhhhhhhh.", ".hhssssss.", "..ssssss..", "..esssse..", "..ssssss..", "...ssss...", "....ss....", "..ttaatt..", "ttttaatttt"],
  bob: ["..hhhhhh..", ".hhhhhhhh.", ".hhssssshh", ".hssssssh.", ".hesssseh.", ".hssssssh.", ".h.ssss.h.", "....ss....", "..ttaatt..", "ttttaatttt"],
  messy: [".h.hh.hh..", ".hhhhhhhh.", ".hssssssh.", "..ssssss..", ".ggeggegg.", "..ssssss..", "...ssss...", "....ss....", "..tttttt..", "tttttttttt"],
  bun: ["....hh....", "..hhhhhh..", ".hhssssssh", "..ssssss..", "..esssse..", "..ssssss..", "...ssss...", "....ss....", "..ttaatt..", "ttttaatttt"],
  long: ["..hhhhhh..", ".hhhhhhhh.", ".hssssssh.", ".hssssssh.", ".hesssseh.", ".hssssssh.", "hh.ssss.hh", "hh..ss..hh", "hhttaatthh", "ttttaatttt"],
  curly: [".hh.hh.hh.", "hhhhhhhhhh", "hhssssssh.", ".hssssssh.", "..esssse..", "..ssssss..", "...ssss...", "....ss....", "..ttaatt..", "ttttaatttt"],
  short: ["...hhhh...", "..hhhhhh..", "..hssssh..", "..ssssss..", "..esssse..", "..ssssss..", "...ssss...", "....ss....", "..ttaatt..", "tttaaatttt"],
};

export function PixelAvatar({ palette, hair = 'short', size = 28, ring }: { palette?: Record<string, string>; hair?: string; size?: number; ring?: string }) {
  const p = palette ?? { hair: '#555', skin: '#ccc', top: '#444', accent: '#888' };
  const shape = SHAPES[hair] ?? SHAPES.short!;
  const color: Record<string, string> = { h: p.hair!, s: p.skin!, e: '#1b1e2b', t: p.top!, a: p.accent!, g: '#cbd5e1' };
  return (
    <span className="inline-flex shrink-0 overflow-hidden rounded-md bg-elevated" style={{ width: size, height: size, boxShadow: ring ? `0 0 0 1.5px ${ring}` : undefined }}>
      <svg viewBox="0 0 10 10" width={size} height={size} shapeRendering="crispEdges" aria-hidden>
        {shape.flatMap((row, y) => [...row].map((c, x) => (color[c] ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={color[c]} /> : null)))}
      </svg>
    </span>
  );
}
