import { box, type Box } from './voxel';

/**
 * Voxel character parts, original design. Each part is built around its pivot (joint) so the
 * rig can rotate it. Units: voxels. Character faces +Z. Total height ≈ 33 voxels (~2 tiles, chibi).
 */
export interface CharacterLook {
  palette: Record<string, string>;
  hair: string;
  outfit: string;
  accessory: string;
}

const EYE = '#1b1e2b';

export const RIG = {
  hipY: 11,
  thigh: 6,
  shin: 5,
  torsoH: 10,
  shoulderX: 6.3,
  shoulderY: 8.6, // relative to torso pivot
  seatDrop: -2.6,
};

const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};

export function thigh(l: CharacterLook): Box[] {
  return [box(-2, -RIG.thigh, -2, 4, RIG.thigh, 4, l.palette.pants!)];
}

export function shin(l: CharacterLook): Box[] {
  return [
    box(-2, -RIG.shin, -2, 4, RIG.shin, 4, l.palette.pants!),
    box(-2.2, -RIG.shin, -2.4, 4.4, 1.6, 5.4, l.palette.shoes!),
    box(-2.2, -RIG.shin - 0.4, -2.4, 4.4, 0.4, 5.4, shade(l.palette.shoes!, 0.6)),
  ];
}

export function torso(l: CharacterLook): Box[] {
  const top = l.palette.top!;
  const acc = l.palette.accent!;
  const dark = shade(top, 0.75);
  const out: Box[] = [
    box(-5, 0, -3, 10, RIG.torsoH, 6, top),
    box(-5.2, -0.6, -3.2, 10.4, 1.4, 6.4, shade(l.palette.pants!, 0.85)),
  ];
  switch (l.outfit) {
    case 'hoodie':
      out.push(
        box(-3.5, 1.5, 2.95, 7, 3, 0.4, dark), // pocket
        box(-4.2, 7.4, -3.9, 8.4, 3, 1.4, dark), // hood
        box(-1.6, 5.4, 3, 0.5, 3.4, 0.3, '#e5e7eb'), box(1.1, 5.4, 3, 0.5, 3.4, 0.3, '#e5e7eb'),
        box(-5.05, 4, -3.05, 10.1, 0.6, 6.1, acc), // chest stripe
      );
      break;
    case 'blazer':
      out.push(
        box(-1.5, 3, 3, 3, 7, 0.3, '#f2f4f7'), // shirt
        box(-0.5, 4, 3.3, 1, 5.5, 0.2, acc), // tie
        box(-5.05, 0, 2.95, 3.4, 10, 0.4, dark), box(1.65, 0, 2.95, 3.4, 10, 0.4, dark), // lapels
      );
      break;
    case 'patterned-jacket':
      out.push(box(-1.2, 0, 3, 2.4, 10, 0.3, shade(top, 1.25)));
      for (let i = 0; i < 6; i++) out.push(box(-4.5 + (i % 3) * 3, 1.5 + Math.floor(i / 3) * 4.5, 3.02, 1.2, 1.2, 0.2, acc));
      break;
    case 'sweater':
      out.push(
        box(-3, 9.4, -2.4, 6, 1.6, 4.8, dark), // turtleneck
        box(-5.05, 0.6, -3.05, 10.1, 0.8, 6.1, dark), // hem rib
        box(-5.05, 5, -3.05, 10.1, 0.6, 6.1, acc), box(-5.05, 6.4, -3.05, 10.1, 0.4, 6.1, acc), // knit bands
      );
      break;
    case 'vest':
      out.push(
        box(-5.05, 0, 2.95, 3.6, 9, 0.4, l.palette.pants!), box(1.45, 0, 2.95, 3.6, 9, 0.4, l.palette.pants!),
        box(-5.05, 0, -3.05, 10.1, 9, 0.4, l.palette.pants!),
      );
      break;
  }
  if (l.accessory.includes('badge')) out.push(box(2, 6, 3.2, 2, 2.6, 0.3, '#f2f4f7'), box(2.3, 7.6, 3.4, 1.4, 0.6, 0.2, acc));
  return out;
}

export function arm(l: CharacterLook): Box[] {
  return [
    box(-1.5, -7.6, -1.5, 3, 7.6, 3, l.palette.top!),
    box(-1.55, -7.8, -1.55, 3.1, 0.8, 3.1, shade(l.palette.top!, 0.8)),
    box(-1.3, -9.8, -1.3, 2.6, 2.2, 2.6, l.palette.skin!),
  ];
}

export function head(l: CharacterLook): Box[] {
  const skin = l.palette.skin!;
  const hair = l.palette.hair!;
  const out: Box[] = [
    box(-1.5, 0, -1.5, 3, 1.2, 3, shade(skin, 0.85)),
    box(-5, 1, -4.5, 10, 9, 9, skin),
    box(-5.6, 4, -0.8, 0.7, 2.2, 1.6, shade(skin, 0.9)), box(4.9, 4, -0.8, 0.7, 2.2, 1.6, shade(skin, 0.9)),
    box(-3.2, 4.4, 4.45, 1.5, 2.2, 0.3, EYE), box(1.7, 4.4, 4.45, 1.5, 2.2, 0.3, EYE),
    box(-2.9, 5.8, 4.5, 0.6, 0.6, 0.2, '#ffffff'), box(2.0, 5.8, 4.5, 0.6, 0.6, 0.2, '#ffffff'),
    box(-1, 2.6, 4.45, 2, 0.5, 0.2, shade(skin, 0.62)),
    box(-4.2, 3.4, 4.42, 1.4, 0.8, 0.15, shade(skin, 0.93)), box(2.8, 3.4, 4.42, 1.4, 0.8, 0.15, shade(skin, 0.93)),
  ];
  const H = (x: number, y: number, z: number, w: number, h: number, d: number, f = 1) => out.push(box(x, y, z, w, h, d, f === 1 ? hair : shade(hair, f)));
  switch (l.hair) {
    case 'messy':
      H(-5.5, 8.5, -5, 11, 2.6, 10); H(-5.5, 3, -5, 11, 6, 2); H(-5.5, 6, -4, 1, 3.5, 7); H(4.5, 6, -4, 1, 3.5, 7);
      H(-3, 10.8, -3, 2, 1.4, 3, 0.85); H(0, 11, -1, 2.4, 1.6, 2.5); H(2.5, 10.6, -4, 2, 1.4, 3, 0.85); H(-4.5, 8, 3.6, 4, 1.5, 1.4); H(0.5, 8.2, 3.6, 3, 1.3, 1.4, 0.9);
      break;
    case 'side-part':
      H(-5.5, 8.4, -5, 11, 2.4, 10); H(-5.5, 3.5, -5, 11, 5, 2); H(-5.5, 6, -4, 1, 3.2, 6); H(4.5, 6.6, -4, 1, 2.6, 6);
      H(-5.5, 7.6, 3.4, 7, 1.6, 1.6); H(1.5, 8.6, 3.4, 4, 1, 1.4, 0.85); H(-1.6, 8.2, -5.2, 0.6, 3, 10.4, 0.75);
      break;
    case 'bob':
      H(-5.6, 8.4, -5.2, 11.2, 2.6, 10.4); H(-5.6, 1.5, -5.2, 11.2, 7.4, 2.2); H(-5.8, 1.5, -4, 1.4, 7.5, 8.4); H(4.4, 1.5, -4, 1.4, 7.5, 8.4);
      H(-5, 7.4, 3.6, 10, 1.8, 1.5); H(-1, 10.8, -2, 3, 1, 3, 1.15);
      break;
    case 'bun':
      H(-5.4, 8.5, -5, 10.8, 2.2, 10); H(-5.4, 3.5, -5, 10.8, 5, 1.8); H(-5.4, 5.5, -4, 0.9, 3.2, 7); H(4.5, 5.5, -4, 0.9, 3.2, 7);
      H(-4.6, 8, 3.6, 9.2, 1, 1.3); H(-2.5, 10.5, -4, 5, 3.6, 4.5); H(-2, 13.9, -3.6, 4, 0.8, 3.6, 0.85);
      break;
    case 'long':
      H(-5.6, 8.4, -5.2, 11.2, 2.6, 10.4); H(-5.6, -2, -5.2, 11.2, 10.6, 2.2); H(-5.8, -1, -4, 1.4, 9.5, 7); H(4.4, -1, -4, 1.4, 9.5, 7);
      H(-5, 7.4, 3.6, 6, 1.8, 1.5); H(1, 7.8, 3.6, 4, 1.4, 1.4, 0.85);
      break;
    case 'curly':
      H(-6, 8.2, -5.6, 12, 3.2, 11.2); H(-6, 3, -5.6, 12, 6, 2.4); H(-6.2, 4.5, -4.5, 1.6, 4.5, 8); H(4.6, 4.5, -4.5, 1.6, 4.5, 8);
      H(-4.5, 11, -4, 3, 1.6, 3, 0.85); H(-1, 11.2, -1, 3, 1.6, 3); H(2, 11, -4, 3, 1.6, 3, 0.85); H(-2.5, 11, 2, 3, 1.4, 2.6, 0.9); H(-5, 8, 3.8, 10, 1.4, 1.4);
      break;
    default: // short
      H(-5.3, 8.6, -4.8, 10.6, 1.8, 9.6); H(-5.3, 4.5, -4.8, 10.6, 4.4, 1.6); H(-5.3, 6.5, -3.5, 0.8, 2.4, 6); H(4.5, 6.5, -3.5, 0.8, 2.4, 6); H(-4.5, 8.2, 3.6, 9, 0.8, 1.2);
  }
  if (l.accessory.includes('glasses')) {
    out.push(
      box(-4, 3.8, 4.6, 3, 3, 0.25, '#cbd5e1'), box(1, 3.8, 4.6, 3, 3, 0.25, '#cbd5e1'),
      box(-3.5, 4.3, 4.7, 2, 2, 0.15, EYE), box(1.5, 4.3, 4.7, 2, 2, 0.15, EYE),
      box(-1, 5.6, 4.6, 2, 0.5, 0.25, '#cbd5e1'),
    );
  }
  if (l.accessory.includes('headphones')) {
    const band = '#1f2937';
    out.push(box(-6.4, 3.2, -1.6, 1.4, 3.6, 3.2, band), box(5, 3.2, -1.6, 1.4, 3.6, 3.2, band), box(-6.2, 6.8, -0.8, 1, 4.2, 1.6, band), box(5.2, 6.8, -0.8, 1, 4.2, 1.6, band), box(-6.2, 11, -0.8, 12.4, 1, 1.6, band));
    out.push(box(-6.6, 4.4, -0.6, 0.3, 1.2, 1.2, l.palette.accent!, { glow: true }), box(6.3, 4.4, -0.6, 0.3, 1.2, 1.2, l.palette.accent!, { glow: true }));
  }
  if (l.accessory.includes('earrings')) out.push(box(-5.6, 2.8, 0, 0.6, 1, 0.6, l.palette.accent!), box(5, 2.8, 0, 0.6, 1, 0.6, l.palette.accent!));
  return out;
}
