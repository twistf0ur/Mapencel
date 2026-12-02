import { BonePose, Layer, PuppetBone, PuppetRig } from '../types/animation';

export type PuppetTemplateId = 'character' | 'mecha' | 'blank';
export type PuppetMotionPresetId = 'idle' | 'wave' | 'walk';

export interface GeneratedPuppetResult {
  rig: PuppetRig;
  layers: Layer[];
  /** Map of layerId -> PNG dataUrl to place on frame 0 (or current frame) */
  cels: Record<string, string>;
}

function makeLayerCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function drawCapsuleLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r1: number,
  r2: number,
  fill: string,
  stroke = '#1E293B',
  lineWidth = 3.2
) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const perp = angle + Math.PI / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x1, y1, r1, perp, perp + Math.PI);
  ctx.arc(x2, y2, r2, perp + Math.PI, perp);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

export function createPuppetFromTemplate(
  templateId: PuppetTemplateId,
  width: number,
  height: number
): GeneratedPuppetResult {
  const now = Date.now();
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const unit = Math.max(0.45, Math.min(1.8, Math.min(width, height) / 540));
  const s = (n: number) => n * unit;

  if (templateId === 'blank') {
    const rigId = `rig_${now}`;
    const rootId = `bone_${now}_root`;
    const childId = `bone_${now}_part1`;
    const bones: PuppetBone[] = [
      {
        id: rootId,
        name: 'Root',
        parentId: null,
        pivotX: cx,
        pivotY: Math.round(cy + s(40)),
        length: Math.round(s(85)),
        restAngleDeg: -90,
        color: '#F59E0B',
      },
      {
        id: childId,
        name: 'Upper Part',
        parentId: rootId,
        pivotX: cx,
        pivotY: Math.round(cy - s(45)),
        length: Math.round(s(75)),
        restAngleDeg: -90,
        color: '#38BDF8',
      },
    ];
    return {
      rig: {
        id: rigId,
        name: 'Custom Rig',
        visible: true,
        easing: 'smooth',
        bones,
        keyframes: {},
      },
      layers: [],
      cels: {},
    };
  }

  if (templateId === 'mecha') {
    const rigId = `rig_${now}`;
    const mkId = (tag: string) => `bone_${now}_${tag}`;
    const mkLayerId = (tag: string) => `layer_${now}_${tag}`;

    const hipX = cx;
    const hipY = Math.round(cy + s(22));
    const chestX = cx;
    const chestY = Math.round(cy - s(44));
    const headX = cx;
    const headY = Math.round(cy - s(88));

    const shLX = Math.round(cx + s(38));
    const shLY = Math.round(cy - s(52));
    const elLX = Math.round(cx + s(58));
    const elLY = Math.round(cy + s(2));
    const handLX = Math.round(cx + s(64));
    const handLY = Math.round(cy + s(58));

    const shRX = Math.round(cx - s(38));
    const shRY = Math.round(cy - s(52));
    const elRX = Math.round(cx - s(58));
    const elRY = Math.round(cy + s(2));
    const handRX = Math.round(cx - s(64));
    const handRY = Math.round(cy + s(58));

    const thighLX = Math.round(cx + s(20));
    const thighLY = Math.round(cy + s(34));
    const kneeLX = Math.round(cx + s(24));
    const kneeLY = Math.round(cy + s(96));
    const footLX = Math.round(cx + s(24));
    const footLY = Math.round(cy + s(160));

    const thighRX = Math.round(cx - s(20));
    const thighRY = Math.round(cy + s(34));
    const kneeRX = Math.round(cx - s(24));
    const kneeRY = Math.round(cy + s(96));
    const footRX = Math.round(cx - s(24));
    const footRY = Math.round(cy + s(160));

    const cels: Record<string, string> = {};
    const layers: Layer[] = [];
    const addPartLayer = (tag: string, name: string, drawFn: (ctx: CanvasRenderingContext2D) => void) => {
      const layerId = mkLayerId(tag);
      const [canvas, ctx] = makeLayerCanvas(width, height);
      drawFn(ctx);
      layers.push({
        id: layerId,
        name,
        visible: true,
        locked: false,
        opacity: 1,
        blendMode: 'source-over',
      });
      cels[layerId] = canvas.toDataURL('image/png');
      return layerId;
    };

    const strokeCol = '#18181B';
    const lw = Math.max(2, s(3));

    // Depth-ordered layers (back to front)
    const legRId = addPartLayer('bot_legr', 'Bot Thigh R', (ctx) => {
      drawCapsuleLimb(ctx, thighRX, thighRY, kneeRX, kneeRY, s(14), s(12), '#475569', strokeCol, lw);
    });
    const shinRId = addPartLayer('bot_shinr', 'Bot Shin R', (ctx) => {
      drawCapsuleLimb(ctx, kneeRX, kneeRY, footRX, footRY, s(12), s(14), '#64748B', strokeCol, lw);
      ctx.save();
      ctx.fillStyle = '#0EA5E9';
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(footRX - s(18), footRY - s(10), s(34), s(18), s(6));
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
    const armRId = addPartLayer('bot_armr', 'Bot Arm R', (ctx) => {
      drawCapsuleLimb(ctx, shRX, shRY, elRX, elRY, s(13), s(10), '#475569', strokeCol, lw);
    });
    const foreRId = addPartLayer('bot_forer', 'Bot Claw R', (ctx) => {
      drawCapsuleLimb(ctx, elRX, elRY, handRX, handRY, s(10), s(12), '#94A3B8', strokeCol, lw);
      ctx.save();
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(handRX, handRY + s(4), s(10), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
    const chassisId = addPartLayer('bot_chassis', 'Bot Chassis', (ctx) => {
      ctx.save();
      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(cx - s(36), chestY - s(24), s(72), s(84), s(14));
      ctx.fill();
      ctx.stroke();
      // Core reactor circle
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(cx, chestY + s(8), s(12), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
    const headId = addPartLayer('bot_head', 'Bot Visor Head', (ctx) => {
      ctx.save();
      ctx.fillStyle = '#F1F5F9';
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(headX - s(32), headY - s(52), s(64), s(48), s(12));
      ctx.fill();
      ctx.stroke();
      // Visor screen
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(headX - s(24), headY - s(40), s(48), s(20), s(6));
      ctx.fill();
      // Glowing eyes
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(headX - s(10), headY - s(30), s(4.5), 0, Math.PI * 2);
      ctx.arc(headX + s(10), headY - s(30), s(4.5), 0, Math.PI * 2);
      ctx.fill();
      // Antenna
      ctx.beginPath();
      ctx.moveTo(headX, headY - s(52));
      ctx.lineTo(headX, headY - s(66));
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(headX, headY - s(68), s(5), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
    const legLId = addPartLayer('bot_legl', 'Bot Thigh L', (ctx) => {
      drawCapsuleLimb(ctx, thighLX, thighLY, kneeLX, kneeLY, s(14), s(12), '#64748B', strokeCol, lw);
    });
    const shinLId = addPartLayer('bot_shinl', 'Bot Shin L', (ctx) => {
      drawCapsuleLimb(ctx, kneeLX, kneeLY, footLX, footLY, s(12), s(14), '#94A3B8', strokeCol, lw);
      ctx.save();
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(footLX - s(14), footLY - s(10), s(34), s(18), s(6));
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
    const armLId = addPartLayer('bot_arml', 'Bot Arm L', (ctx) => {
      drawCapsuleLimb(ctx, shLX, shLY, elLX, elLY, s(13), s(10), '#64748B', strokeCol, lw);
    });
    const foreLId = addPartLayer('bot_forel', 'Bot Claw L', (ctx) => {
      drawCapsuleLimb(ctx, elLX, elLY, handLX, handLY, s(10), s(12), '#CBD5E1', strokeCol, lw);
      ctx.save();
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(handLX, handLY + s(4), s(10), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    const bones: PuppetBone[] = [
      {
        id: mkId('chassis'),
        name: 'Chassis (Root)',
        parentId: null,
        pivotX: hipX,
        pivotY: hipY,
        length: Math.round(Math.hypot(chestX - hipX, chestY - hipY)),
        restAngleDeg: -90,
        layerId: chassisId,
        color: '#F59E0B',
      },
      {
        id: mkId('head'),
        name: 'Head',
        parentId: mkId('chassis'),
        pivotX: headX,
        pivotY: headY + s(12),
        length: Math.round(s(58)),
        restAngleDeg: -90,
        layerId: headId,
        color: '#38BDF8',
      },
      {
        id: mkId('arml'),
        name: 'Upper Arm L',
        parentId: mkId('chassis'),
        pivotX: shLX,
        pivotY: shLY,
        length: Math.round(Math.hypot(elLX - shLX, elLY - shLY)),
        restAngleDeg: Math.round((Math.atan2(elLY - shLY, elLX - shLX) * 180) / Math.PI),
        layerId: armLId,
        color: '#34D399',
      },
      {
        id: mkId('forel'),
        name: 'Forearm L',
        parentId: mkId('arml'),
        pivotX: elLX,
        pivotY: elLY,
        length: Math.round(Math.hypot(handLX - elLX, handLY - elLY)),
        restAngleDeg: Math.round((Math.atan2(handLY - elLY, handLX - elLX) * 180) / Math.PI),
        layerId: foreLId,
        color: '#34D399',
      },
      {
        id: mkId('armr'),
        name: 'Upper Arm R',
        parentId: mkId('chassis'),
        pivotX: shRX,
        pivotY: shRY,
        length: Math.round(Math.hypot(elRX - shRX, elRY - shRY)),
        restAngleDeg: Math.round((Math.atan2(elRY - shRY, elRX - shRX) * 180) / Math.PI),
        layerId: armRId,
        color: '#A78BFA',
      },
      {
        id: mkId('forer'),
        name: 'Forearm R',
        parentId: mkId('armr'),
        pivotX: elRX,
        pivotY: elRY,
        length: Math.round(Math.hypot(handRX - elRX, handRY - elRY)),
        restAngleDeg: Math.round((Math.atan2(handRY - elRY, handRX - elRX) * 180) / Math.PI),
        layerId: foreRId,
        color: '#A78BFA',
      },
      {
        id: mkId('legl'),
        name: 'Thigh L',
        parentId: mkId('chassis'),
        pivotX: thighLX,
        pivotY: thighLY,
        length: Math.round(Math.hypot(kneeLX - thighLX, kneeLY - thighLY)),
        restAngleDeg: Math.round((Math.atan2(kneeLY - thighLY, kneeLX - thighLX) * 180) / Math.PI),
        layerId: legLId,
        color: '#38BDF8',
      },
      {
        id: mkId('shinl'),
        name: 'Shin L',
        parentId: mkId('legl'),
        pivotX: kneeLX,
        pivotY: kneeLY,
        length: Math.round(Math.hypot(footLX - kneeLX, footLY - kneeLY)),
        restAngleDeg: Math.round((Math.atan2(footLY - kneeLY, footLX - kneeLX) * 180) / Math.PI),
        layerId: shinLId,
        color: '#38BDF8',
      },
      {
        id: mkId('legr'),
        name: 'Thigh R',
        parentId: mkId('chassis'),
        pivotX: thighRX,
        pivotY: thighRY,
        length: Math.round(Math.hypot(kneeRX - thighRX, kneeRY - thighRY)),
        restAngleDeg: Math.round((Math.atan2(kneeRY - thighRY, kneeRX - thighRX) * 180) / Math.PI),
        layerId: legRId,
        color: '#FB7185',
      },
      {
        id: mkId('shinr'),
        name: 'Shin R',
        parentId: mkId('legr'),
        pivotX: kneeRX,
        pivotY: kneeRY,
        length: Math.round(Math.hypot(footRX - kneeRX, footRY - kneeRY)),
        restAngleDeg: Math.round((Math.atan2(footRY - kneeRY, footRX - kneeRX) * 180) / Math.PI),
        layerId: shinRId,
        color: '#FB7185',
      },
    ];

    return {
      rig: {
        id: rigId,
        name: 'Articulated Bot',
        visible: true,
        easing: 'smooth',
        bones,
        keyframes: {},
      },
      layers,
      cels,
    };
  }

  // Default: Studio Character (Full Body)
  const rigId = `rig_${now}`;
  const mkId = (tag: string) => `bone_${now}_${tag}`;
  const mkLayerId = (tag: string) => `layer_${now}_${tag}`;

  const hipX = cx;
  const hipY = Math.round(cy + s(26));
  const torsoTopX = cx;
  const torsoTopY = Math.round(cy - s(56));
  const neckX = cx;
  const neckY = Math.round(cy - s(66));

  const shLX = Math.round(cx + s(28));
  const shLY = Math.round(cy - s(46));
  const elLX = Math.round(cx + s(48));
  const elLY = Math.round(cy + s(4));
  const handLX = Math.round(cx + s(56));
  const handLY = Math.round(cy + s(54));

  const shRX = Math.round(cx - s(28));
  const shRY = Math.round(cy - s(46));
  const elRX = Math.round(cx - s(48));
  const elRY = Math.round(cy + s(4));
  const handRX = Math.round(cx - s(56));
  const handRY = Math.round(cy + s(54));

  const thighLX = Math.round(cx + s(15));
  const thighLY = Math.round(cy + s(32));
  const kneeLX = Math.round(cx + s(18));
  const kneeLY = Math.round(cy + s(96));
  const footLX = Math.round(cx + s(18));
  const footLY = Math.round(cy + s(162));

  const thighRX = Math.round(cx - s(15));
  const thighRY = Math.round(cy + s(32));
  const kneeRX = Math.round(cx - s(18));
  const kneeRY = Math.round(cy + s(96));
  const footRX = Math.round(cx - s(18));
  const footRY = Math.round(cy + s(162));

  const cels: Record<string, string> = {};
  const layers: Layer[] = [];
  const addPartLayer = (tag: string, name: string, drawFn: (ctx: CanvasRenderingContext2D) => void) => {
    const layerId = mkLayerId(tag);
    const [canvas, ctx] = makeLayerCanvas(width, height);
    drawFn(ctx);
    layers.push({
      id: layerId,
      name,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
    });
    cels[layerId] = canvas.toDataURL('image/png');
    return layerId;
  };

  const ink = '#1E293B';
  const lw = Math.max(2, s(3));

  const thighRId = addPartLayer('char_thighr', 'Thigh R', (ctx) => {
    drawCapsuleLimb(ctx, thighRX, thighRY, kneeRX, kneeRY, s(14), s(11), '#334155', ink, lw);
  });
  const shinRId = addPartLayer('char_shinr', 'Shin R', (ctx) => {
    drawCapsuleLimb(ctx, kneeRX, kneeRY, footRX, footRY, s(11), s(9), '#475569', ink, lw);
    ctx.save();
    ctx.fillStyle = '#E11D48';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(footRX + s(7), footRY + s(4), s(17), s(9), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
  const armRId = addPartLayer('char_armr', 'Upper Arm R', (ctx) => {
    drawCapsuleLimb(ctx, shRX, shRY, elRX, elRY, s(11), s(9), '#2563EB', ink, lw);
  });
  const foreRId = addPartLayer('char_forer', 'Forearm R', (ctx) => {
    drawCapsuleLimb(ctx, elRX, elRY, handRX, handRY, s(9), s(7.5), '#FDBA74', ink, lw);
    ctx.save();
    ctx.fillStyle = '#FDBA74';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(handRX, handRY + s(2), s(8.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
  const hipsId = addPartLayer('char_hips', 'Hips', (ctx) => {
    ctx.save();
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.roundRect(hipX - s(27), hipY - s(12), s(54), s(30), s(12));
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
  const torsoId = addPartLayer('char_torso', 'Torso', (ctx) => {
    ctx.save();
    ctx.fillStyle = '#3B82F6';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(torsoTopX - s(28), torsoTopY + s(4));
    ctx.quadraticCurveTo(cx, torsoTopY - s(6), torsoTopX + s(28), torsoTopY + s(4));
    ctx.lineTo(hipX + s(25), hipY + s(2));
    ctx.quadraticCurveTo(cx, hipY + s(10), hipX - s(25), hipY + s(2));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Coral scarf / collar accent
    ctx.fillStyle = '#FF5A36';
    ctx.beginPath();
    ctx.ellipse(neckX, torsoTopY + s(6), s(20), s(10), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
  const headId = addPartLayer('char_head', 'Head', (ctx) => {
    const headCenterY = neckY - s(36);
    ctx.save();
    // Neck
    drawCapsuleLimb(ctx, neckX, neckY + s(4), neckX, neckY - s(10), s(8), s(8), '#FDBA74', ink, lw);
    // Head circle
    ctx.fillStyle = '#FED7AA';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(neckX, headCenterY, s(32), s(34), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Hair sweep
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.ellipse(neckX, headCenterY - s(22), s(33), s(18), -0.1, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(neckX + s(18), headCenterY - s(10), neckX - s(24), headCenterY - s(16));
    ctx.closePath();
    ctx.fill();
    // Eyes
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(neckX - s(10), headCenterY + s(2), s(3.5), s(5), 0, 0, Math.PI * 2);
    ctx.ellipse(neckX + s(12), headCenterY + s(2), s(3.5), s(5), 0, 0, Math.PI * 2);
    ctx.fill();
    // Cheerful smile
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.8, lw * 0.85);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(neckX + s(1), headCenterY + s(11), s(9), 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.restore();
  });
  const thighLId = addPartLayer('char_thighl', 'Thigh L', (ctx) => {
    drawCapsuleLimb(ctx, thighLX, thighLY, kneeLX, kneeLY, s(14), s(11), '#475569', ink, lw);
  });
  const shinLId = addPartLayer('char_shinl', 'Shin L', (ctx) => {
    drawCapsuleLimb(ctx, kneeLX, kneeLY, footLX, footLY, s(11), s(9), '#64748B', ink, lw);
    ctx.save();
    ctx.fillStyle = '#FF5A36';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(footLX + s(7), footLY + s(4), s(17), s(9), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
  const armLId = addPartLayer('char_arml', 'Upper Arm L', (ctx) => {
    drawCapsuleLimb(ctx, shLX, shLY, elLX, elLY, s(11), s(9), '#3B82F6', ink, lw);
  });
  const foreLId = addPartLayer('char_forel', 'Forearm L', (ctx) => {
    drawCapsuleLimb(ctx, elLX, elLY, handLX, handLY, s(9), s(7.5), '#FED7AA', ink, lw);
    ctx.save();
    ctx.fillStyle = '#FED7AA';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(handLX, handLY + s(2), s(8.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });

  const bones: PuppetBone[] = [
    {
      id: mkId('hips'),
      name: 'Hips (Root)',
      parentId: null,
      pivotX: hipX,
      pivotY: hipY,
      length: Math.round(s(28)),
      restAngleDeg: -90,
      layerId: hipsId,
      color: '#F59E0B',
    },
    {
      id: mkId('torso'),
      name: 'Torso',
      parentId: mkId('hips'),
      pivotX: hipX,
      pivotY: hipY - s(4),
      length: Math.round(Math.hypot(torsoTopX - hipX, torsoTopY - (hipY - s(4)))),
      restAngleDeg: -90,
      layerId: torsoId,
      color: '#38BDF8',
    },
    {
      id: mkId('head'),
      name: 'Head',
      parentId: mkId('torso'),
      pivotX: neckX,
      pivotY: neckY,
      length: Math.round(s(66)),
      restAngleDeg: -90,
      layerId: headId,
      color: '#38BDF8',
    },
    {
      id: mkId('arml'),
      name: 'Upper Arm L',
      parentId: mkId('torso'),
      pivotX: shLX,
      pivotY: shLY,
      length: Math.round(Math.hypot(elLX - shLX, elLY - shLY)),
      restAngleDeg: Math.round((Math.atan2(elLY - shLY, elLX - shLX) * 180) / Math.PI),
      layerId: armLId,
      color: '#34D399',
    },
    {
      id: mkId('forel'),
      name: 'Forearm L',
      parentId: mkId('arml'),
      pivotX: elLX,
      pivotY: elLY,
      length: Math.round(Math.hypot(handLX - elLX, handLY - elLY)),
      restAngleDeg: Math.round((Math.atan2(handLY - elLY, handLX - elLX) * 180) / Math.PI),
      layerId: foreLId,
      color: '#34D399',
    },
    {
      id: mkId('armr'),
      name: 'Upper Arm R',
      parentId: mkId('torso'),
      pivotX: shRX,
      pivotY: shRY,
      length: Math.round(Math.hypot(elRX - shRX, elRY - shRY)),
      restAngleDeg: Math.round((Math.atan2(elRY - shRY, elRX - shRX) * 180) / Math.PI),
      layerId: armRId,
      color: '#A78BFA',
    },
    {
      id: mkId('forer'),
      name: 'Forearm R',
      parentId: mkId('armr'),
      pivotX: elRX,
      pivotY: elRY,
      length: Math.round(Math.hypot(handRX - elRX, handRY - elRY)),
      restAngleDeg: Math.round((Math.atan2(handRY - elRY, handRX - elRX) * 180) / Math.PI),
      layerId: foreRId,
      color: '#A78BFA',
    },
    {
      id: mkId('thighl'),
      name: 'Thigh L',
      parentId: mkId('hips'),
      pivotX: thighLX,
      pivotY: thighLY,
      length: Math.round(Math.hypot(kneeLX - thighLX, kneeLY - thighLY)),
      restAngleDeg: Math.round((Math.atan2(kneeLY - thighLY, kneeLX - thighLX) * 180) / Math.PI),
      layerId: thighLId,
      color: '#38BDF8',
    },
    {
      id: mkId('shinl'),
      name: 'Shin L',
      parentId: mkId('thighl'),
      pivotX: kneeLX,
      pivotY: kneeLY,
      length: Math.round(Math.hypot(footLX - kneeLX, footLY - kneeLY)),
      restAngleDeg: Math.round((Math.atan2(footLY - kneeLY, footLX - kneeLX) * 180) / Math.PI),
      layerId: shinLId,
      color: '#38BDF8',
    },
    {
      id: mkId('thighr'),
      name: 'Thigh R',
      parentId: mkId('hips'),
      pivotX: thighRX,
      pivotY: thighRY,
      length: Math.round(Math.hypot(kneeRX - thighRX, kneeRY - thighRY)),
      restAngleDeg: Math.round((Math.atan2(kneeRY - thighRY, kneeRX - thighRX) * 180) / Math.PI),
      layerId: thighRId,
      color: '#FB7185',
    },
    {
      id: mkId('shinr'),
      name: 'Shin R',
      parentId: mkId('thighr'),
      pivotX: kneeRX,
      pivotY: kneeRY,
      length: Math.round(Math.hypot(footRX - kneeRX, footRY - kneeRY)),
      restAngleDeg: Math.round((Math.atan2(footRY - kneeRY, footRX - kneeRX) * 180) / Math.PI),
      layerId: shinRId,
      color: '#FB7185',
    },
  ];

  return {
    rig: {
      id: rigId,
      name: 'Studio Character',
      visible: true,
      easing: 'smooth',
      bones,
      keyframes: {},
    },
    layers,
    cels,
  };
}

/**
 * Generates procedural keyframe poses (idle bounce, wave, or walk cycle)
 * mapped cleanly by bone name substring so it works on Character, Bot, or custom rigs.
 */
export function buildMotionCycleKeyframes(
  rig: PuppetRig,
  preset: PuppetMotionPresetId,
  frameIds: string[]
): Record<string, Record<string, BonePose>> {
  const nextKeys: Record<string, Record<string, BonePose>> = { ...rig.keyframes };
  const findByMatch = (pattern: RegExp) => rig.bones.find((b) => pattern.test(b.name.toLowerCase()));

  const root = rig.bones.find((b) => !b.parentId) || rig.bones[0];
  const torso = findByMatch(/torso|chassis|upper part/);
  const head = findByMatch(/head/);
  const armL = findByMatch(/(upper arm l|arm l)/);
  const foreL = findByMatch(/(forearm l|claw l)/);
  const armR = findByMatch(/(upper arm r|arm r)/);
  const foreR = findByMatch(/(forearm r|claw r)/);
  const thighL = findByMatch(/thigh l/);
  const shinL = findByMatch(/shin l/);
  const thighR = findByMatch(/thigh r/);
  const shinR = findByMatch(/shin r/);

  const setKey = (fid: string, bone: PuppetBone | undefined, pose: Partial<BonePose>) => {
    if (!bone) return;
    nextKeys[fid] = {
      ...(nextKeys[fid] || {}),
      [bone.id]: {
        dx: pose.dx ?? 0,
        dy: pose.dy ?? 0,
        rotationDeg: pose.rotationDeg ?? 0,
        scale: pose.scale ?? 1,
      },
    };
  };

  if (preset === 'idle') {
    const count = Math.min(frameIds.length, 6);
    for (let i = 0; i < count; i++) {
      const phase = (i / Math.max(1, count - 1)) * Math.PI * 2;
      const bob = Math.sin(phase);
      const fid = frameIds[i];
      setKey(fid, root, { dy: Math.round(bob * 5) });
      setKey(fid, torso, { rotationDeg: Math.round(bob * 3) });
      setKey(fid, head, { rotationDeg: Math.round(-bob * 4) });
      setKey(fid, armL, { rotationDeg: Math.round(-bob * 5) });
      setKey(fid, armR, { rotationDeg: Math.round(bob * 5) });
    }
    return nextKeys;
  }

  if (preset === 'wave') {
    const count = Math.min(frameIds.length, 8);
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const wave = Math.sin(t * Math.PI * 3);
      const fid = frameIds[i];
      setKey(fid, root, { dy: Math.round(Math.sin(t * Math.PI * 2) * 3) });
      setKey(fid, torso, { rotationDeg: -6 });
      setKey(fid, head, { rotationDeg: 8 });
      setKey(fid, armL, { rotationDeg: -115 });
      setKey(fid, foreL, { rotationDeg: Math.round(-28 + wave * 28) });
      setKey(fid, armR, { rotationDeg: 8 });
      setKey(fid, foreR, { rotationDeg: 10 });
    }
    return nextKeys;
  }

  // 'walk': 8-frame opposite-arm / opposite-leg stride cycle
  const count = Math.min(frameIds.length, 8);
  for (let i = 0; i < count; i++) {
    const phase = (i / Math.max(1, count)) * Math.PI * 2;
    const stride = Math.sin(phase);
    const lift = Math.cos(phase);
    const fid = frameIds[i];
    setKey(fid, root, { dy: Math.round(Math.abs(Math.sin(phase)) * -9) });
    setKey(fid, torso, { rotationDeg: 6 });
    setKey(fid, head, { rotationDeg: -4 + Math.round(lift * 3) });

    setKey(fid, thighL, { rotationDeg: Math.round(stride * 32) });
    setKey(fid, shinL, { rotationDeg: Math.round(Math.max(0, -lift) * 36 + 6) });

    setKey(fid, thighR, { rotationDeg: Math.round(-stride * 32) });
    setKey(fid, shinR, { rotationDeg: Math.round(Math.max(0, lift) * 36 + 6) });

    setKey(fid, armL, { rotationDeg: Math.round(-stride * 28) });
    setKey(fid, foreL, { rotationDeg: -18 });

    setKey(fid, armR, { rotationDeg: Math.round(stride * 28) });
    setKey(fid, foreR, { rotationDeg: -18 });
  }
  return nextKeys;
}
