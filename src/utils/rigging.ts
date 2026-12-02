import {
  BonePose,
  FrameData,
  PuppetBone,
  PuppetRig,
  RigEasingMode,
  RigInteractionMode,
} from '../types/animation';
import { Point } from './drawing';

export const IDENTITY_BONE_POSE: BonePose = {
  dx: 0,
  dy: 0,
  rotationDeg: 0,
  scale: 1,
};

export interface ComputedBoneTransform {
  boneId: string;
  parentId: string | null;
  layerId?: string;
  restPivotX: number;
  restPivotY: number;
  restAngleDeg: number;
  length: number;
  worldPivotX: number;
  worldPivotY: number;
  worldTipX: number;
  worldTipY: number;
  worldDeltaAngle: number; // radians relative to rest pose
  worldScale: number;
  localPose: BonePose;
}

export function normalizeAngleDeg(deg: number): number {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a === -180) a = 180;
  return a;
}

function applyEasing(t: number, mode: RigEasingMode = 'smooth'): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (mode === 'step') return clamped >= 1 ? 1 : 0;
  if (mode === 'linear') return clamped;
  // Smooth cubic Hermite ease-in-out
  return clamped * clamped * (3 - 2 * clamped);
}

/**
 * Returns interpolated pose per bone for a given frameIndex.
 * Keyframes are stored by frame.id; frames between two keyframes smoothly interpolate.
 */
export function getInterpolatedRigPose(
  rig: PuppetRig,
  frames: FrameData[],
  frameIndex: number
): Record<string, BonePose> {
  const result: Record<string, BonePose> = {};
  const safeIdx = Math.max(0, Math.min(frames.length - 1, frameIndex));
  const currentFrame = frames[safeIdx];
  const easing = rig.easing || 'smooth';

  for (const bone of rig.bones) {
    const exact = currentFrame ? rig.keyframes[currentFrame.id]?.[bone.id] : undefined;
    if (exact) {
      result[bone.id] = {
        dx: exact.dx || 0,
        dy: exact.dy || 0,
        rotationDeg: exact.rotationDeg || 0,
        scale: exact.scale ?? 1,
      };
      continue;
    }

    // Find nearest prior keyframe and nearest future keyframe for this bone
    let prevIdx = -1;
    let prevPose: BonePose | null = null;
    for (let i = safeIdx - 1; i >= 0; i--) {
      const kf = rig.keyframes[frames[i].id]?.[bone.id];
      if (kf) {
        prevIdx = i;
        prevPose = kf;
        break;
      }
    }

    let nextIdx = -1;
    let nextPose: BonePose | null = null;
    for (let i = safeIdx + 1; i < frames.length; i++) {
      const kf = rig.keyframes[frames[i].id]?.[bone.id];
      if (kf) {
        nextIdx = i;
        nextPose = kf;
        break;
      }
    }

    if (prevPose && nextPose && nextIdx > prevIdx) {
      const rawT = (safeIdx - prevIdx) / (nextIdx - prevIdx);
      const t = applyEasing(rawT, easing);
      result[bone.id] = {
        dx: (prevPose.dx || 0) + ((nextPose.dx || 0) - (prevPose.dx || 0)) * t,
        dy: (prevPose.dy || 0) + ((nextPose.dy || 0) - (prevPose.dy || 0)) * t,
        rotationDeg:
          (prevPose.rotationDeg || 0) +
          ((nextPose.rotationDeg || 0) - (prevPose.rotationDeg || 0)) * t,
        scale:
          (prevPose.scale ?? 1) + ((nextPose.scale ?? 1) - (prevPose.scale ?? 1)) * t,
      };
    } else if (prevPose) {
      result[bone.id] = {
        dx: prevPose.dx || 0,
        dy: prevPose.dy || 0,
        rotationDeg: prevPose.rotationDeg || 0,
        scale: prevPose.scale ?? 1,
      };
    } else if (nextPose) {
      result[bone.id] = {
        dx: nextPose.dx || 0,
        dy: nextPose.dy || 0,
        rotationDeg: nextPose.rotationDeg || 0,
        scale: nextPose.scale ?? 1,
      };
    } else {
      result[bone.id] = { ...IDENTITY_BONE_POSE };
    }
  }

  return result;
}

/**
 * Computes hierarchical world transforms for all bones in a rig (FK traversal).
 */
export function computeRigWorldTransforms(
  rig: PuppetRig,
  poseMap: Record<string, BonePose>
): Record<string, ComputedBoneTransform> {
  const byId = new Map<string, PuppetBone>();
  for (const b of rig.bones) {
    byId.set(b.id, b);
  }

  const transforms: Record<string, ComputedBoneTransform> = {};
  const visiting = new Set<string>();

  const computeOne = (boneId: string): ComputedBoneTransform | null => {
    if (transforms[boneId]) return transforms[boneId];
    const bone = byId.get(boneId);
    if (!bone) return null;
    if (visiting.has(boneId)) return null;
    visiting.add(boneId);

    const pose = poseMap[bone.id] || IDENTITY_BONE_POSE;
    const localRotRad = ((pose.rotationDeg || 0) * Math.PI) / 180;
    const localScale = pose.scale ?? 1;
    const parentXf = bone.parentId ? computeOne(bone.parentId) : null;
    const parentBone = bone.parentId ? byId.get(bone.parentId) : null;

    let worldPivotX = bone.pivotX + (pose.dx || 0);
    let worldPivotY = bone.pivotY + (pose.dy || 0);
    let worldDeltaAngle = localRotRad;
    let worldScale = localScale;

    if (parentXf && parentBone) {
      const offX = (bone.pivotX - parentBone.pivotX + (pose.dx || 0)) * parentXf.worldScale;
      const offY = (bone.pivotY - parentBone.pivotY + (pose.dy || 0)) * parentXf.worldScale;
      const cos = Math.cos(parentXf.worldDeltaAngle);
      const sin = Math.sin(parentXf.worldDeltaAngle);
      worldPivotX = parentXf.worldPivotX + offX * cos - offY * sin;
      worldPivotY = parentXf.worldPivotY + offX * sin + offY * cos;
      worldDeltaAngle = parentXf.worldDeltaAngle + localRotRad;
      worldScale = parentXf.worldScale * localScale;
    }

    const totalTipRad = (bone.restAngleDeg * Math.PI) / 180 + worldDeltaAngle;
    const scaledLen = Math.max(4, bone.length) * worldScale;
    const worldTipX = worldPivotX + Math.cos(totalTipRad) * scaledLen;
    const worldTipY = worldPivotY + Math.sin(totalTipRad) * scaledLen;

    const xf: ComputedBoneTransform = {
      boneId: bone.id,
      parentId: bone.parentId,
      layerId: bone.layerId,
      restPivotX: bone.pivotX,
      restPivotY: bone.pivotY,
      restAngleDeg: bone.restAngleDeg,
      length: bone.length,
      worldPivotX,
      worldPivotY,
      worldTipX,
      worldTipY,
      worldDeltaAngle,
      worldScale,
      localPose: {
        dx: pose.dx || 0,
        dy: pose.dy || 0,
        rotationDeg: pose.rotationDeg || 0,
        scale: localScale,
      },
    };

    visiting.delete(boneId);
    transforms[boneId] = xf;
    return xf;
  };

  for (const bone of rig.bones) {
    computeOne(bone.id);
  }

  return transforms;
}

/**
 * Builds a lookup from Layer ID -> ComputedBoneTransform across all rigs for rendering.
 */
export function buildLayerBoneTransformMap(
  rigs: PuppetRig[] | undefined,
  frames: FrameData[],
  frameIndex: number
): {
  layerTransformMap: Map<string, ComputedBoneTransform>;
  riggedLayerIds: Set<string>;
} {
  const layerTransformMap = new Map<string, ComputedBoneTransform>();
  const riggedLayerIds = new Set<string>();
  if (!rigs || rigs.length === 0) {
    return { layerTransformMap, riggedLayerIds };
  }

  for (const rig of rigs) {
    const poseMap = getInterpolatedRigPose(rig, frames, frameIndex);
    const transforms = computeRigWorldTransforms(rig, poseMap);
    for (const bone of rig.bones) {
      if (bone.layerId) {
        riggedLayerIds.add(bone.layerId);
        const xf = transforms[bone.id];
        if (xf) {
          layerTransformMap.set(bone.layerId, xf);
        }
      }
    }
  }

  return { layerTransformMap, riggedLayerIds };
}

/**
 * For a rigged layer, if the current frame has no drawn cel override on that layer,
 * inherit the artwork cel from the nearest preceding frame (or first frame containing artwork).
 * Non-rigged layers behave strictly frame-by-frame.
 */
export function resolveCelUrlForFrameLayer(
  frames: FrameData[],
  frameIndex: number,
  layerId: string,
  isRiggedLayer: boolean
): string {
  const current = frames[frameIndex]?.cels[layerId];
  if (current) return current;
  if (!isRiggedLayer) return '';

  for (let i = frameIndex - 1; i >= 0; i--) {
    const url = frames[i]?.cels[layerId];
    if (url) return url;
  }
  for (let i = frameIndex + 1; i < frames.length; i++) {
    const url = frames[i]?.cels[layerId];
    if (url) return url;
  }
  return '';
}

/**
 * Applies a bone's world transform around its rest pivot onto a Canvas2D context.
 */
export function applyBoneTransformToContext(
  ctx: CanvasRenderingContext2D,
  xf: ComputedBoneTransform
): void {
  ctx.translate(xf.worldPivotX, xf.worldPivotY);
  ctx.rotate(xf.worldDeltaAngle);
  ctx.scale(xf.worldScale, xf.worldScale);
  ctx.translate(-xf.restPivotX, -xf.restPivotY);
}

/**
 * Maps a stage point back into rest-pose cel coordinates for a rigged layer.
 */
export function invertBonePoint(pt: Point, xf: ComputedBoneTransform): Point {
  const dx = pt.x - xf.worldPivotX;
  const dy = pt.y - xf.worldPivotY;
  const cos = Math.cos(-xf.worldDeltaAngle);
  const sin = Math.sin(-xf.worldDeltaAngle);
  const invScale = xf.worldScale !== 0 ? 1 / xf.worldScale : 1;
  return {
    x: (dx * cos - dy * sin) * invScale + xf.restPivotX,
    y: (dx * sin + dy * cos) * invScale + xf.restPivotY,
    pressure: pt.pressure,
  };
}

/**
 * Analytical 2-Bone Inverse Kinematics (Law of Cosines).
 * Returns updated local rotationDeg for [parentBone, childBone] while preserving bend sign.
 */
export function solveTwoBoneIK(params: {
  parentBone: PuppetBone;
  childBone: PuppetBone;
  parentXf: ComputedBoneTransform;
  childXf: ComputedBoneTransform;
  grandParentWorldAngleRad: number;
  targetX: number;
  targetY: number;
  preferredBendSign?: 1 | -1;
}): { parentRotationDeg: number; childRotationDeg: number; bendSign: 1 | -1 } {
  const {
    parentBone,
    childBone,
    parentXf,
    childXf,
    grandParentWorldAngleRad,
    targetX,
    targetY,
    preferredBendSign,
  } = params;

  const px = parentXf.worldPivotX;
  const py = parentXf.worldPivotY;
  const restSegLen = Math.hypot(
    childBone.pivotX - parentBone.pivotX,
    childBone.pivotY - parentBone.pivotY
  );
  const L1 = Math.max(4, (restSegLen > 2 ? restSegLen : parentBone.length) * parentXf.worldScale);
  const L2 = Math.max(4, childBone.length * childXf.worldScale);

  // Determine natural bend sign from current pose if not pinned
  let bendSign: 1 | -1 = preferredBendSign ?? 1;
  if (!preferredBendSign) {
    const v1x = childXf.worldPivotX - px;
    const v1y = childXf.worldPivotY - py;
    const v2x = childXf.worldTipX - childXf.worldPivotX;
    const v2y = childXf.worldTipY - childXf.worldPivotY;
    const cross = v1x * v2y - v1y * v2x;
    if (Math.abs(cross) > 1e-3) {
      bendSign = cross >= 0 ? 1 : -1;
    }
  }

  const dx = targetX - px;
  const dy = targetY - py;
  const dist = Math.hypot(dx, dy);
  const minDist = Math.abs(L1 - L2) + 1;
  const maxDist = L1 + L2 - 0.05;
  const d = Math.max(minDist, Math.min(maxDist, dist));

  const thetaTarget = Math.atan2(dy, dx);
  const cosAlpha = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
  const alpha = Math.acos(cosAlpha);

  const cosBeta = Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2)));
  const beta = Math.acos(cosBeta);

  const desiredWorldPToC = thetaTarget - bendSign * alpha;
  const desiredWorldTip = desiredWorldPToC + bendSign * (Math.PI - beta);

  const restPToCAngle =
    restSegLen > 2
      ? Math.atan2(childBone.pivotY - parentBone.pivotY, childBone.pivotX - parentBone.pivotX)
      : (parentBone.restAngleDeg * Math.PI) / 180;
  const parentWorldDelta = desiredWorldPToC - restPToCAngle;
  const parentRotationDeg = normalizeAngleDeg(
    ((parentWorldDelta - grandParentWorldAngleRad) * 180) / Math.PI
  );

  const restChildAngle = (childBone.restAngleDeg * Math.PI) / 180;
  const childWorldDelta = desiredWorldTip - restChildAngle;
  const childRotationDeg = normalizeAngleDeg(
    ((childWorldDelta - parentWorldDelta) * 180) / Math.PI
  );

  return { parentRotationDeg, childRotationDeg, bendSign };
}

export interface RigHitResult {
  boneId: string;
  part: 'pivot' | 'tip' | 'body' | 'ik';
  cursor: string;
}

function distPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

export function hitTestRigBones(
  pt: Point,
  rig: PuppetRig,
  transforms: Record<string, ComputedBoneTransform>,
  zoom: number,
  mode: RigInteractionMode
): RigHitResult | null {
  const scaleInv = 1 / Math.max(0.3, zoom);
  const jointRadius = Math.max(10, 11 * scaleInv);
  const bodyHitRadius = Math.max(11, 13 * scaleInv);

  // Iterate reverse order so visually top/leaf bones win over root
  const bonesRev = [...rig.bones].reverse();

  // 1. Check tips (IK handles in IK mode, tip handles in Setup mode)
  if (mode === 'ik' || mode === 'setup') {
    for (const bone of bonesRev) {
      const xf = transforms[bone.id];
      if (!xf) continue;
      if (mode === 'ik' && !bone.parentId) continue;
      const dTip = Math.hypot(pt.x - xf.worldTipX, pt.y - xf.worldTipY);
      if (dTip <= jointRadius * 1.25) {
        return {
          boneId: bone.id,
          part: mode === 'ik' ? 'ik' : 'tip',
          cursor: mode === 'ik' ? 'grab' : 'crosshair',
        };
      }
    }
  }

  // 2. Check pivot joints
  for (const bone of bonesRev) {
    const xf = transforms[bone.id];
    if (!xf) continue;
    const dPivot = Math.hypot(pt.x - xf.worldPivotX, pt.y - xf.worldPivotY);
    if (dPivot <= jointRadius) {
      if (mode === 'setup') {
        return { boneId: bone.id, part: 'pivot', cursor: 'move' };
      }
      if (!bone.parentId) {
        return { boneId: bone.id, part: 'pivot', cursor: 'move' };
      }
      return { boneId: bone.id, part: 'body', cursor: 'grab' };
    }
  }

  // 3. Check bone body segments
  for (const bone of bonesRev) {
    const xf = transforms[bone.id];
    if (!xf) continue;
    const dSeg = distPointToSegment(
      pt.x,
      pt.y,
      xf.worldPivotX,
      xf.worldPivotY,
      xf.worldTipX,
      xf.worldTipY
    );
    if (dSeg <= bodyHitRadius) {
      return {
        boneId: bone.id,
        part: mode === 'ik' && bone.parentId ? 'ik' : 'body',
        cursor: 'grab',
      };
    }
  }

  return null;
}

export function drawRigOverlay(params: {
  ctx: CanvasRenderingContext2D;
  rig: PuppetRig;
  transforms: Record<string, ComputedBoneTransform>;
  selectedBoneId: string | null;
  hoveredBoneId: string | null;
  mode: RigInteractionMode;
  zoom: number;
  currentFrameId?: string;
}): void {
  const { ctx, rig, transforms, selectedBoneId, hoveredBoneId, mode, zoom, currentFrameId } = params;
  if (!rig.visible) return;

  const inv = 1 / Math.max(0.35, zoom);
  const lineW = Math.max(1.2, 1.8 * inv);
  const headR = Math.max(5.5, 7 * inv);
  const tailR = Math.max(3, 3.8 * inv);
  const frameKeys = currentFrameId ? rig.keyframes[currentFrameId] : undefined;

  ctx.save();

  // 1. Dashed parent-child offset connectors (when child pivot is offset from parent tip)
  for (const bone of rig.bones) {
    if (!bone.parentId) continue;
    const xf = transforms[bone.id];
    const pxf = transforms[bone.parentId];
    if (!xf || !pxf) continue;
    const gap = Math.hypot(xf.worldPivotX - pxf.worldTipX, xf.worldPivotY - pxf.worldTipY);
    if (gap > 6) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = lineW * 0.8;
      ctx.setLineDash([4 * inv, 4 * inv]);
      ctx.beginPath();
      ctx.moveTo(pxf.worldPivotX, pxf.worldPivotY);
      ctx.lineTo(xf.worldPivotX, xf.worldPivotY);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 2. Tapered bone shapes
  for (const bone of rig.bones) {
    const xf = transforms[bone.id];
    if (!xf) continue;

    const isSelected = bone.id === selectedBoneId;
    const isHovered = bone.id === hoveredBoneId;
    const isKeyed = Boolean(frameKeys?.[bone.id]);
    const dx = xf.worldTipX - xf.worldPivotX;
    const dy = xf.worldTipY - xf.worldPivotY;
    const len = Math.hypot(dx, dy);
    const ux = len > 0.001 ? dx / len : 1;
    const uy = len > 0.001 ? dy / len : 0;
    const nx = -uy;
    const ny = ux;

    const accent = bone.color || '#38BDF8';
    const strokeCol = isSelected ? '#FF5A36' : isHovered ? '#F59E0B' : accent;
    const fillAlpha = isSelected ? 0.28 : isHovered ? 0.22 : 0.14;

    if (len > 8) {
      const shoulderDist = Math.min(len * 0.25, Math.max(10, 14 * inv));
      const halfWidth = Math.max(4.5, Math.min(len * 0.16, 7.5 * inv));
      const sX = xf.worldPivotX + ux * shoulderDist;
      const sY = xf.worldPivotY + uy * shoulderDist;

      ctx.beginPath();
      ctx.moveTo(xf.worldPivotX, xf.worldPivotY);
      ctx.lineTo(sX + nx * halfWidth, sY + ny * halfWidth);
      ctx.lineTo(xf.worldTipX, xf.worldTipY);
      ctx.lineTo(sX - nx * halfWidth, sY - ny * halfWidth);
      ctx.closePath();

      ctx.fillStyle = isSelected
        ? `rgba(255, 90, 54, ${fillAlpha})`
        : isHovered
        ? `rgba(245, 158, 11, ${fillAlpha})`
        : `rgba(56, 189, 248, ${fillAlpha})`;
      ctx.fill();

      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = isSelected ? lineW * 1.45 : lineW;
      ctx.stroke();
    }

    // Pivot joint ring
    ctx.beginPath();
    ctx.arc(xf.worldPivotX, xf.worldPivotY, headR, 0, Math.PI * 2);
    ctx.fillStyle = isSelected ? '#FF5A36' : '#0F172A';
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = lineW * 1.3;
    ctx.stroke();

    // Inner dot for root bone or keyed bone
    if (!bone.parentId) {
      ctx.beginPath();
      ctx.arc(xf.worldPivotX, xf.worldPivotY, headR * 1.45, 0, Math.PI * 2);
      ctx.strokeStyle = isSelected ? '#FF5A36' : '#F59E0B';
      ctx.lineWidth = lineW;
      ctx.stroke();
    } else if (isKeyed) {
      ctx.beginPath();
      ctx.arc(xf.worldPivotX, xf.worldPivotY, headR * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = '#F59E0B';
      ctx.fill();
    }

    // Tip handle (Diamond in IK mode for child bones, circle in Setup mode)
    if (mode === 'ik' && bone.parentId) {
      const dR = tailR * 1.75;
      ctx.beginPath();
      ctx.moveTo(xf.worldTipX, xf.worldTipY - dR);
      ctx.lineTo(xf.worldTipX + dR, xf.worldTipY);
      ctx.lineTo(xf.worldTipX, xf.worldTipY + dR);
      ctx.lineTo(xf.worldTipX - dR, xf.worldTipY);
      ctx.closePath();
      ctx.fillStyle = isSelected ? '#FF5A36' : '#34D399';
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = lineW * 0.9;
      ctx.stroke();
    } else if (mode === 'setup') {
      ctx.beginPath();
      ctx.arc(xf.worldTipX, xf.worldTipY, tailR * 1.25, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lineW;
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function frameHasRigKeyframe(rigs: PuppetRig[] | undefined, frameId: string): boolean {
  if (!rigs || rigs.length === 0) return false;
  for (const rig of rigs) {
    const map = rig.keyframes[frameId];
    if (map && Object.keys(map).length > 0) return true;
  }
  return false;
}
