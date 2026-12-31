import type { MorseNode } from "./morseTree";

/**
 * Layout math extracted from the web app's MorseTreeExplorer (which
 * draws directly on an HTML canvas). RN has no canvas, so
 * components/practice/MorseTreeExplorer.tsx renders this same layout
 * with absolutely-positioned Views + rotated line Views instead — but
 * the actual node-position math is identical, pulled out here as its
 * own pure, testable module rather than being embedded in an
 * un-testable RN component.
 */

const TOP_OFFSET = 36;
const BOTTOM_PAD = 32;
const MAX_DEPTH = 6;
/** Horizontal breathing room kept around the widest row. */
export const TREE_SIDE_PADDING = 24;
/** Radius of a non-active node (the current one is drawn larger). */
export const TREE_NODE_RADIUS = 18;

export interface LayoutNode {
  node: MorseNode;
  x: number;
  y: number;
}

function treeMaxDepth(node: MorseNode, limit: number): number {
  if (node.depth >= limit) return node.depth;
  let d = node.depth;
  if (node.dot) d = Math.max(d, treeMaxDepth(node.dot, limit));
  if (node.dash) d = Math.max(d, treeMaxDepth(node.dash, limit));
  return d;
}

/**
 * Lays the tree out for a viewport of `width` x `containerHeight`.
 *
 * `minGap` is the minimum centre-to-centre distance between two nodes
 * in the same row. The original port capped the spread at 88% of the
 * viewport width, which on a ~360dp portrait phone squeezed the 16
 * leaves at depth 4 to ~20dp apart while their circles are 36dp across
 * — the bottom row rendered as one overlapping blob. A row may now
 * spread wider than the viewport (the explorer wraps the canvas in a
 * horizontal ScrollView and keeps the active node centred), so nodes
 * never collide on a vertical phone.
 */
export function layoutTree(
  root: MorseNode,
  width: number,
  containerHeight: number,
  minGap: number = 46
): LayoutNode[] {
  const maxD = Math.min(treeMaxDepth(root, MAX_DEPTH), MAX_DEPTH);
  const availableH = containerHeight - TOP_OFFSET - BOTTOM_PAD;
  const vSpacing = Math.min(60, Math.max(22, Math.floor(availableH / Math.max(maxD, 1))));
  const rows: MorseNode[][] = [];
  const stack = [root];
  while (stack.length > 0) {
    const n = stack.pop()!;
    if (n.depth > maxD) continue;
    if (!rows[n.depth]) rows[n.depth] = [];
    rows[n.depth].push(n);
    if (n.dot) stack.push(n.dot);
    if (n.dash) stack.push(n.dash);
  }
  // One canvas width shared by every row, so each row is centred on the
  // same axis and the root sits directly above the middle of the deepest
  // (widest) row. Deriving it per row instead let narrow rows centre in
  // the viewport while wide rows centred in the wider scrolled canvas,
  // which skews the whole tree sideways.
  let widestSpread = 0;
  for (const row of rows) {
    if (!row) continue;
    const spread = Math.max(Math.min(width * 0.88, (row.length - 1) * 55), (row.length - 1) * minGap);
    if (spread > widestSpread) widestSpread = spread;
  }
  const contentWidth = Math.max(width, widestSpread + TREE_SIDE_PADDING * 2);

  const result: LayoutNode[] = [];
  const visited = new Set<MorseNode>();
  const q = [root];
  visited.add(root);
  while (q.length > 0) {
    const n = q.shift()!;
    if (n.depth > maxD) continue;
    const row = rows[n.depth];
    const count = row?.length ?? 1;
    const spread = Math.max(Math.min(width * 0.88, (count - 1) * 55), (count - 1) * minGap);
    const left = (contentWidth - spread) / 2;
    const idx = row?.indexOf(n) ?? 0;
    const x = count > 1 ? left + (idx / (count - 1)) * spread : contentWidth / 2;
    const y = TOP_OFFSET + n.depth * vSpacing;
    result.push({ node: n, x, y });
    if (n.dot && !visited.has(n.dot)) {
      visited.add(n.dot);
      q.push(n.dot);
    }
    if (n.dash && !visited.has(n.dash)) {
      visited.add(n.dash);
      q.push(n.dash);
    }
  }
  return result;
}

/** Canvas width actually needed for `laid` — the right-most node
 * extent plus padding. The explorer uses it for both the horizontal
 * scroll extent and the absolutely-positioned tree container. */
export function treeLayoutWidth(laid: LayoutNode[]): number {
  let maxX = 0;
  for (const ln of laid) if (ln.x > maxX) maxX = ln.x;
  return maxX + TREE_SIDE_PADDING + TREE_NODE_RADIUS;
}

export function treeLayoutHeight(laid: LayoutNode[]): number {
  let maxY = 0;
  for (const ln of laid) {
    if (ln.y > maxY) maxY = ln.y;
  }
  return maxY + BOTTOM_PAD;
}

/** A straight-line description between two laid-out nodes, expressed
 * as an RN-friendly absolutely-positioned rectangle (left/top/width)
 * plus a rotation angle in degrees — the standard "rotated thin View"
 * technique for drawing a line without an SVG dependency. */
export interface LineSegment {
  left: number;
  top: number;
  length: number;
  angleDeg: number;
}

export function lineBetween(x1: number, y1: number, x2: number, y2: number): LineSegment {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.sqrt(dx * dx + dy * dy);
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { left: x1, top: y1, length, angleDeg };
}
