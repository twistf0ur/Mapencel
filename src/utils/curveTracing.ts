import { CurveNode, CurvePoint } from '../types/animation';

export function makeCurveNode(
  x: number,
  y: number,
  type: 'corner' | 'smooth' = 'corner',
  inHandle: CurvePoint | null = null,
  outHandle: CurvePoint | null = null
): CurveNode {
  return {
    id: `cnode_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
    inHandle,
    outHandle,
    type,
  };
}

function lerpPt(a: CurvePoint, b: CurvePoint, t: number): CurvePoint {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

export function getSegmentControlPoints(
  a: CurveNode,
  b: CurveNode
): { p0: CurvePoint; p1: CurvePoint; p2: CurvePoint; p3: CurvePoint } {
  const p0 = { x: a.x, y: a.y };
  const p3 = { x: b.x, y: b.y };
  const p1 = a.outHandle ? { ...a.outHandle } : { ...p0 };
  const p2 = b.inHandle ? { ...b.inHandle } : { ...p3 };
  return { p0, p1, p2, p3 };
}

export function evalCubicBezier(
  p0: CurvePoint,
  p1: CurvePoint,
  p2: CurvePoint,
  p3: CurvePoint,
  t: number
): CurvePoint {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  const b0 = mt2 * mt;
  const b1 = 3 * mt2 * t;
  const b2 = 3 * mt * t2;
  const b3 = t2 * t;
  return {
    x: b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x,
    y: b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y,
  };
}

export interface CurveSegmentHit {
  /** Index of the starting node of the segment (connects nodes[segIndex] -> nodes[(segIndex+1)%len]) */
  segIndex: number;
  t: number;
  point: CurvePoint;
  distance: number;
}

export function hitTestCurveSegment(
  pt: CurvePoint,
  nodes: CurveNode[],
  closed: boolean,
  zoom: number
): CurveSegmentHit | null {
  if (nodes.length < 2) return null;
  const segCount = closed ? nodes.length : nodes.length - 1;
  const threshold = Math.max(10, 14 / Math.max(0.25, zoom));
  const samples = 30;

  let best: CurveSegmentHit | null = null;

  for (let s = 0; s < segCount; s++) {
    const a = nodes[s];
    const b = nodes[(s + 1) % nodes.length];
    const { p0, p1, p2, p3 } = getSegmentControlPoints(a, b);

    let prev = p0;
    for (let i = 1; i <= samples; i++) {
      const t1 = i / samples;
      const t0 = (i - 1) / samples;
      const curr = evalCubicBezier(p0, p1, p2, p3, t1);

      const vx = curr.x - prev.x;
      const vy = curr.y - prev.y;
      const lenSq = vx * vx + vy * vy;
      let u = 0;
      if (lenSq > 1e-6) {
        u = Math.max(0, Math.min(1, ((pt.x - prev.x) * vx + (pt.y - prev.y) * vy) / lenSq));
      }
      const proj = { x: prev.x + vx * u, y: prev.y + vy * u };
      const dist = Math.hypot(pt.x - proj.x, pt.y - proj.y);

      if (dist <= threshold && (!best || dist < best.distance)) {
        const refinedT = t0 + (t1 - t0) * u;
        best = {
          segIndex: s,
          t: Math.max(0.03, Math.min(0.97, refinedT)),
          point: evalCubicBezier(p0, p1, p2, p3, refinedT),
          distance: dist,
        };
      }
      prev = curr;
    }
  }

  return best;
}

export function hitTestCurveNode(
  pt: CurvePoint,
  nodes: CurveNode[],
  zoom: number
): CurveNode | null {
  const hitR = Math.max(11, 13 / Math.max(0.25, zoom));
  let best: { node: CurveNode; dist: number } | null = null;
  for (const node of nodes) {
    const d = Math.hypot(pt.x - node.x, pt.y - node.y);
    if (d <= hitR && (!best || d < best.dist)) {
      best = { node, dist: d };
    }
  }
  return best ? best.node : null;
}

export function hitTestCurveHandle(
  pt: CurvePoint,
  nodes: CurveNode[],
  selectedNodeId: string | null,
  zoom: number
): { nodeId: string; which: 'in' | 'out' } | null {
  const hitR = Math.max(10, 12 / Math.max(0.25, zoom));
  // Prioritize selected node first, then neighbor handles
  const ordered = [
    ...nodes.filter((n) => n.id === selectedNodeId),
    ...nodes.filter((n) => n.id !== selectedNodeId),
  ];
  for (const node of ordered) {
    if (node.inHandle) {
      const d = Math.hypot(pt.x - node.inHandle.x, pt.y - node.inHandle.y);
      if (d <= hitR) return { nodeId: node.id, which: 'in' };
    }
    if (node.outHandle) {
      const d = Math.hypot(pt.x - node.outHandle.x, pt.y - node.outHandle.y);
      if (d <= hitR) return { nodeId: node.id, which: 'out' };
    }
  }
  return null;
}

/**
 * Inserts a new Turn Point along segment `segIndex` at parameter `t` using
 * de Casteljau subdivision so existing curvature is preserved cleanly.
 */
export function splitCurveSegmentAt(
  nodes: CurveNode[],
  segIndex: number,
  t: number
): { nodes: CurveNode[]; insertedNodeId: string } {
  if (nodes.length < 2 || segIndex < 0 || segIndex >= nodes.length) {
    return { nodes, insertedNodeId: '' };
  }
  const aIdx = segIndex;
  const bIdx = (segIndex + 1) % nodes.length;
  const a = nodes[aIdx];
  const b = nodes[bIdx];
  const hadCurve = Boolean(a.outHandle || b.inHandle);

  const { p0, p1, p2, p3 } = getSegmentControlPoints(a, b);
  const clampedT = Math.max(0.05, Math.min(0.95, t));

  const q0 = lerpPt(p0, p1, clampedT);
  const q1 = lerpPt(p1, p2, clampedT);
  const q2 = lerpPt(p2, p3, clampedT);
  const r0 = lerpPt(q0, q1, clampedT);
  const r1 = lerpPt(q1, q2, clampedT);
  const splitPt = lerpPt(r0, r1, clampedT);

  const newNode = makeCurveNode(
    splitPt.x,
    splitPt.y,
    hadCurve ? 'smooth' : 'corner',
    hadCurve ? { x: Math.round(r0.x * 10) / 10, y: Math.round(r0.y * 10) / 10 } : null,
    hadCurve ? { x: Math.round(r1.x * 10) / 10, y: Math.round(r1.y * 10) / 10 } : null
  );

  const nextA: CurveNode = {
    ...a,
    outHandle: hadCurve ? { x: Math.round(q0.x * 10) / 10, y: Math.round(q0.y * 10) / 10 } : null,
  };
  const nextB: CurveNode = {
    ...b,
    inHandle: hadCurve ? { x: Math.round(q2.x * 10) / 10, y: Math.round(q2.y * 10) / 10 } : null,
  };

  const next = nodes.map((n, idx) => {
    if (idx === aIdx) return nextA;
    if (idx === bIdx) return nextB;
    return n;
  });

  // Insert right after aIdx (works identically for open and closed segments!)
  next.splice(aIdx + 1, 0, newNode);
  return { nodes: next, insertedNodeId: newNode.id };
}

/**
 * Directly bends/curves segment `segIndex` so the point at parameter `t`
 * shifts by `(dx, dy)` pixel-for-pixel with the user's drag.
 */
export function bendCurveSegment(
  baseNodes: CurveNode[],
  segIndex: number,
  t: number,
  dx: number,
  dy: number
): CurveNode[] {
  if (baseNodes.length < 2) return baseNodes;
  const aIdx = segIndex;
  const bIdx = (segIndex + 1) % baseNodes.length;
  const a = baseNodes[aIdx];
  const b = baseNodes[bIdx];

  // Clamp t away from endpoints so handle leverage stays smooth and predictable
  const ct = Math.max(0.18, Math.min(0.82, t));
  const mt = 1 - ct;
  const b1 = 3 * mt * mt * ct;
  const b2 = 3 * mt * ct * ct;
  const denom = Math.max(1e-4, b1 * b1 + b2 * b2);
  const w1 = b1 / denom;
  const w2 = b2 / denom;

  const { p0, p1, p2, p3 } = getSegmentControlPoints(a, b);
  // If segment started straight (handles collapsed on endpoints), seed slight natural outward handles
  const startP1 = a.outHandle ? p1 : lerpPt(p0, p3, 0.33);
  const startP2 = b.inHandle ? p2 : lerpPt(p0, p3, 0.67);

  const nextOut: CurvePoint = {
    x: Math.round((startP1.x + dx * w1) * 10) / 10,
    y: Math.round((startP1.y + dy * w1) * 10) / 10,
  };
  const nextIn: CurvePoint = {
    x: Math.round((startP2.x + dx * w2) * 10) / 10,
    y: Math.round((startP2.y + dy * w2) * 10) / 10,
  };

  return baseNodes.map((n, idx) => {
    if (idx === aIdx) return { ...n, outHandle: nextOut };
    if (idx === bIdx) return { ...n, inHandle: nextIn };
    return n;
  });
}

/**
 * Toggles an individual node between a sharp Turn Point (corner) and a Smooth Curve node.
 */
export function toggleCurveNodeCornerSmooth(
  nodes: CurveNode[],
  nodeId: string,
  closed: boolean
): CurveNode[] {
  const idx = nodes.findIndex((n) => n.id === nodeId);
  if (idx === -1) return nodes;
  const node = nodes[idx];

  const isCurrentlyCurved = node.type === 'smooth' || Boolean(node.inHandle || node.outHandle);
  if (isCurrentlyCurved) {
    return nodes.map((n) =>
      n.id === nodeId ? { ...n, type: 'corner', inHandle: null, outHandle: null } : n
    );
  }

  // Compute natural Catmull-Rom tangents from neighbor points
  const prev =
    idx > 0 ? nodes[idx - 1] : closed && nodes.length > 2 ? nodes[nodes.length - 1] : null;
  const next =
    idx < nodes.length - 1 ? nodes[idx + 1] : closed && nodes.length > 2 ? nodes[0] : null;

  let tx = 28;
  let ty = 0;
  if (prev && next) {
    tx = (next.x - prev.x) * 0.24;
    ty = (next.y - prev.y) * 0.24;
  } else if (next) {
    tx = (next.x - node.x) * 0.28;
    ty = (next.y - node.y) * 0.28;
  } else if (prev) {
    tx = (node.x - prev.x) * 0.28;
    ty = (node.y - prev.y) * 0.28;
  }

  return nodes.map((n) =>
    n.id === nodeId
      ? {
          ...n,
          type: 'smooth',
          inHandle: prev ? { x: node.x - tx, y: node.y - ty } : null,
          outHandle: next ? { x: node.x + tx, y: node.y + ty } : null,
        }
      : n
  );
}

/**
 * Smooths all nodes along the path into continuous Bezier curves using neighbor tangents.
 */
export function smoothAllCurveNodes(nodes: CurveNode[], closed: boolean): CurveNode[] {
  if (nodes.length < 2) return nodes;
  return nodes.map((node, idx) => {
    const prev =
      idx > 0 ? nodes[idx - 1] : closed && nodes.length > 2 ? nodes[nodes.length - 1] : null;
    const next =
      idx < nodes.length - 1 ? nodes[idx + 1] : closed && nodes.length > 2 ? nodes[0] : null;

    if (prev && next) {
      const tx = (next.x - prev.x) * 0.24;
      const ty = (next.y - prev.y) * 0.24;
      return {
        ...node,
        type: 'smooth',
        inHandle: { x: Math.round((node.x - tx) * 10) / 10, y: Math.round((node.y - ty) * 10) / 10 },
        outHandle: { x: Math.round((node.x + tx) * 10) / 10, y: Math.round((node.y + ty) * 10) / 10 },
      };
    }

    if (next) {
      const tx = (next.x - node.x) * 0.28;
      const ty = (next.y - node.y) * 0.28;
      return {
        ...node,
        type: 'smooth',
        inHandle: null,
        outHandle: { x: Math.round((node.x + tx) * 10) / 10, y: Math.round((node.y + ty) * 10) / 10 },
      };
    }

    if (prev) {
      const tx = (node.x - prev.x) * 0.28;
      const ty = (node.y - prev.y) * 0.28;
      return {
        ...node,
        type: 'smooth',
        inHandle: { x: Math.round((node.x - tx) * 10) / 10, y: Math.round((node.y - ty) * 10) / 10 },
        outHandle: null,
      };
    }

    return node;
  });
}

/**
 * Appends a new point to the path and smoothly curves the connecting joint
 * using Catmull-Rom tangents so continuous follow-mouse tracing flows cleanly.
 */
export function appendAutoCurvedNode(
  nodes: CurveNode[],
  x: number,
  y: number
): { nodes: CurveNode[]; newNodeId: string } {
  const rx = Math.round(x * 10) / 10;
  const ry = Math.round(y * 10) / 10;
  if (nodes.length === 0) {
    const first = makeCurveNode(rx, ry, 'smooth');
    return { nodes: [first], newNodeId: first.id };
  }

  const prevLast = nodes[nodes.length - 1];
  const beforeLast = nodes.length >= 2 ? nodes[nodes.length - 2] : null;
  const nextNodes = nodes.map((n) => ({ ...n }));

  if (beforeLast) {
    const tx = (rx - beforeLast.x) * 0.24;
    const ty = (ry - beforeLast.y) * 0.24;
    nextNodes[nextNodes.length - 1] = {
      ...prevLast,
      type: 'smooth',
      inHandle: {
        x: Math.round((prevLast.x - tx) * 10) / 10,
        y: Math.round((prevLast.y - ty) * 10) / 10,
      },
      outHandle: {
        x: Math.round((prevLast.x + tx) * 10) / 10,
        y: Math.round((prevLast.y + ty) * 10) / 10,
      },
    };
  } else {
    const tx = (rx - prevLast.x) * 0.26;
    const ty = (ry - prevLast.y) * 0.26;
    nextNodes[0] = {
      ...prevLast,
      type: 'smooth',
      outHandle: {
        x: Math.round((prevLast.x + tx) * 10) / 10,
        y: Math.round((prevLast.y + ty) * 10) / 10,
      },
    };
  }

  const inTx = (rx - prevLast.x) * 0.24;
  const inTy = (ry - prevLast.y) * 0.24;
  const created = makeCurveNode(
    rx,
    ry,
    'smooth',
    {
      x: Math.round((rx - inTx) * 10) / 10,
      y: Math.round((ry - inTy) * 10) / 10,
    },
    null
  );

  nextNodes.push(created);
  return { nodes: nextNodes, newNodeId: created.id };
}

function buildCanvasBezierSubpath(
  ctx: CanvasRenderingContext2D,
  nodes: CurveNode[],
  closed: boolean
) {
  if (nodes.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);

  const segCount = closed ? nodes.length : nodes.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    if (!a.outHandle && !b.inHandle) {
      ctx.lineTo(b.x, b.y);
    } else {
      const cp1 = a.outHandle || { x: a.x, y: a.y };
      const cp2 = b.inHandle || { x: b.x, y: b.y };
      ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, b.x, b.y);
    }
  }
  if (closed && nodes.length >= 3) {
    ctx.closePath();
  }
}

export function renderCurvePathToContext(
  ctx: CanvasRenderingContext2D,
  nodes: CurveNode[],
  options: {
    closed: boolean;
    fillClosed: boolean;
    strokeWidth: number;
    color: string;
    opacity: number;
  }
) {
  if (nodes.length < 2) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, options.opacity));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  buildCanvasBezierSubpath(ctx, nodes, options.closed);

  if (options.closed && options.fillClosed && nodes.length >= 3) {
    ctx.fillStyle = options.color;
    ctx.fill();
  }

  if (options.strokeWidth > 0) {
    ctx.strokeStyle = options.color;
    ctx.lineWidth = options.strokeWidth;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCurveEditorOverlay(
  ctx: CanvasRenderingContext2D,
  nodes: CurveNode[],
  options: {
    closed: boolean;
    fillClosed: boolean;
    strokeWidth: number;
    color: string;
    opacity: number;
    zoom: number;
    selectedNodeId: string | null;
    hoveredNodeId: string | null;
    hoveredSegmentPoint: CurvePoint | null;
    hoverCloseLoop: boolean;
    mode: 'draw' | 'add-point' | 'edit';
    followMousePt?: CurvePoint | null;
    autoCurve?: boolean;
  }
) {
  if (nodes.length === 0) return;
  const inv = 1 / Math.max(0.35, options.zoom);

  // 1. Live Ink Stroke Preview
  if (nodes.length >= 2) {
    renderCurvePathToContext(ctx, nodes, {
      closed: options.closed,
      fillClosed: options.fillClosed,
      strokeWidth: options.strokeWidth,
      color: options.color,
      opacity: options.opacity,
    });
  }

  // 2. Thin vector guide spine so dark/white strokes stay crisp against any background
  if (nodes.length >= 2) {
    ctx.save();
    buildCanvasBezierSubpath(ctx, nodes, options.closed);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = Math.max(1, 1.3 * inv);
    ctx.setLineDash([4 * inv, 3 * inv]);
    ctx.stroke();
    ctx.restore();
  }

  // 2b. Live Follow-Mouse Rubber-Band Line / Curve Preview from last placed point to cursor
  if (!options.closed && options.followMousePt && nodes.length >= 1) {
    const last = nodes[nodes.length - 1];
    const target = options.followMousePt;
    const prev = nodes.length >= 2 ? nodes[nodes.length - 2] : null;
    let cp1: CurvePoint = last.outHandle ? last.outHandle : { x: last.x, y: last.y };
    let cp2: CurvePoint = { x: target.x, y: target.y };

    if (options.autoCurve) {
      if (!last.outHandle) {
        if (prev) {
          cp1 = {
            x: last.x + (target.x - prev.x) * 0.24,
            y: last.y + (target.y - prev.y) * 0.24,
          };
        } else {
          cp1 = {
            x: last.x + (target.x - last.x) * 0.28,
            y: last.y + (target.y - last.y) * 0.28,
          };
        }
      }
      cp2 = {
        x: target.x - (target.x - last.x) * 0.24,
        y: target.y - (target.y - last.y) * 0.24,
      };
    }

    ctx.save();
    // Translucent ink preview
    ctx.globalAlpha = Math.max(0.18, Math.min(0.75, options.opacity * 0.65));
    ctx.strokeStyle = options.color;
    ctx.lineWidth = options.strokeWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    if (options.autoCurve || last.outHandle) {
      ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, target.x, target.y);
    } else {
      ctx.lineTo(target.x, target.y);
    }
    ctx.stroke();

    // Crisp sky-blue rubber-band guide
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = Math.max(1.2, 1.5 * inv);
    ctx.setLineDash([5 * inv, 4 * inv]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cursor target node ring
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = Math.max(1.2, 1.5 * inv);
    ctx.beginPath();
    ctx.arc(target.x, target.y, Math.max(3.5, 4 * inv), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 3. Bezier Tangent Handles (shown for selected node + neighbors or any active curved handles)
  ctx.save();
  const handleRadius = Math.max(3.5, 4.2 * inv);
  ctx.lineWidth = Math.max(1, 1.25 * inv);

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const isSelected = n.id === options.selectedNodeId;
    const isLast = i === nodes.length - 1;
    // Show handles on selected node, last drawn node, or any node with custom handles in edit mode
    const showHandles = isSelected || isLast || options.mode === 'edit';
    if (!showHandles) continue;

    for (const h of [n.inHandle, n.outHandle]) {
      if (!h) continue;
      ctx.strokeStyle = isSelected ? 'rgba(255, 90, 54, 0.88)' : 'rgba(56, 189, 248, 0.82)';
      ctx.beginPath();
      ctx.moveTo(n.x, n.y);
      ctx.lineTo(h.x, h.y);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = isSelected ? '#FF5A36' : '#0284C7';
      ctx.beginPath();
      ctx.arc(h.x, h.y, handleRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();

  // 4. Hover segment insertion preview dot (when hovering segment in add-point or double-click hint)
  if (options.hoveredSegmentPoint) {
    ctx.save();
    const r = Math.max(4.5, 5.5 * inv);
    ctx.fillStyle = '#10B981';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.2, 1.5 * inv);
    ctx.beginPath();
    ctx.arc(options.hoveredSegmentPoint.x, options.hoveredSegmentPoint.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 5. Turn Points / Anchor Nodes (Diamonds for sharp Turn Points, Circles for Smooth Curve Nodes)
  ctx.save();
  const nodeSize = Math.max(4.5, 5.2 * inv);
  ctx.lineWidth = Math.max(1.4, 1.75 * inv);

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const isSelected = n.id === options.selectedNodeId;
    const isHovered = n.id === options.hoveredNodeId;
    const isFirstCloseTarget = i === 0 && options.hoverCloseLoop && !options.closed && nodes.length >= 3;

    if (isFirstCloseTarget) {
      ctx.strokeStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(n.x, n.y, nodeSize * 1.9, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = isSelected
      ? '#FF5A36'
      : isHovered
      ? '#F59E0B'
      : '#FFFFFF';
    ctx.strokeStyle = isSelected ? '#FFFFFF' : i === 0 ? '#10B981' : '#0284C7';

    if (n.type === 'corner' && !n.inHandle && !n.outHandle) {
      // Crisp diamond turn-point marker
      ctx.beginPath();
      ctx.moveTo(n.x, n.y - nodeSize * 1.15);
      ctx.lineTo(n.x + nodeSize * 1.15, n.y);
      ctx.lineTo(n.x, n.y + nodeSize * 1.15);
      ctx.lineTo(n.x - nodeSize * 1.15, n.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Smooth curved node circle
      ctx.beginPath();
      ctx.arc(n.x, n.y, nodeSize, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}
