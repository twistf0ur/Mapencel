import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bone,
  Check,
  Copy,
  CornerUpRight,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  KeyRound,
  Lock,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  ScanLine,
  Spline,
  Trash2,
  Unlock,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  AutoTraceMode,
  BonePose,
  BrushSettings,
  CurveNode,
  CurvePathSettings,
  CurvePoint,
  FloatingMedia,
  FrameData,
  Layer,
  OnionSkinSettings,
  PuppetBone,
  PuppetRig,
  RigInteractionMode,
  SelectionBox,
  ShapeSettings,
  StageGridSettings,
  ToolType,
  TraceReference,
  TraceTintMode,
  WorkbenchTexture,
} from '../types/animation';
import {
  Point,
  drawBrushSegment,
  drawShapeOnCtx,
  floodFillCanvas,
  getCachedImage,
  loadImage,
  preloadFrameImages,
} from '../utils/drawing';
import {
  ComputedBoneTransform,
  IDENTITY_BONE_POSE,
  applyBoneTransformToContext,
  buildLayerBoneTransformMap,
  computeRigWorldTransforms,
  drawRigOverlay,
  frameHasRigKeyframe,
  getInterpolatedRigPose,
  hitTestRigBones,
  invertBonePoint,
  normalizeAngleDeg,
  resolveCelUrlForFrameLayer,
  solveTwoBoneIK,
} from '../utils/rigging';
import { PuppetTemplateId } from '../utils/puppetTemplates';
import {
  appendAutoCurvedNode,
  bendCurveSegment,
  drawCurveEditorOverlay,
  hitTestCurveHandle,
  hitTestCurveNode,
  hitTestCurveSegment,
  makeCurveNode,
  renderCurvePathToContext,
  splitCurveSegmentAt,
  toggleCurveNodeCornerSmooth,
} from '../utils/curveTracing';
import { renderTraceSheetToCanvas } from '../utils/imageTracer';
import { findMatchingScreenSheet, findScreenSheetById } from '../utils/screenSheets';

interface CanvasStageProps {
  width: number;
  height: number;
  backgroundColor: string;
  layers: Layer[];
  frames: FrameData[];
  currentFrameIndex: number;
  activeLayerId: string;
  onionSkin: OnionSkinSettings;
  isPlaying: boolean;
  showGrid: boolean;
  gridSettings?: StageGridSettings;
  showSafeZones?: boolean;
  screenSheetId?: string;
  workbenchTexture?: WorkbenchTexture;
  activeTool: ToolType;
  brush: BrushSettings;
  shape: ShapeSettings;
  zoom: number;
  pan: { x: number; y: number };
  onZoomChange: (zoom: number) => void;
  onPanChange: (pan: { x: number; y: number }) => void;
  onCommitCel: (layerId: string, dataUrl: string) => void;
  onPickColor: (hex: string) => void;
  onNotify: (msg: string) => void;
  floatingMedia: FloatingMedia | null;
  onChangeFloatingMedia: (next: FloatingMedia | null) => void;
  onApplyFloatingMedia: (media: FloatingMedia) => void;
  onDropMediaFiles: (files: FileList) => void;
  rigs?: PuppetRig[];
  activeRigId?: string | null;
  selectedBoneId?: string | null;
  rigMode?: RigInteractionMode;
  showBonesAlways?: boolean;
  onChangeRigMode?: (mode: RigInteractionMode) => void;
  onSelectBone?: (rigId: string, boneId: string | null) => void;
  onBeginRigDrag?: () => void;
  onUpdateBonePose?: (rigId: string, patches: Record<string, Partial<BonePose>>) => void;
  onUpdateBoneRest?: (rigId: string, boneId: string, patch: Partial<PuppetBone>) => void;
  onCreateBone?: (rigId: string, bone: Omit<PuppetBone, 'id'>) => void;
  onToggleRigKeyframe?: (rigId: string) => void;
  onResetRigPose?: (rigId: string) => void;
  onSpawnPuppet?: (template: PuppetTemplateId) => void;
  traceReference?: TraceReference | null;
  onUpdateTraceReference?: (patch: Partial<TraceReference>) => void;
  onSetFloatingAsTrace?: (media: FloatingMedia) => void;
  onAutoTraceReference?: (opts: {
    mode: AutoTraceMode;
    sensitivity: number;
    lineWeight: number;
    targetLayerMode: 'new' | 'active';
  }) => void;
  onUploadTraceFiles?: (files: FileList) => void;
  onClearTraceReference?: () => void;
  isTracingImage?: boolean;
  curveNodes?: CurveNode[];
  onChangeCurveNodes?: (nodes: CurveNode[]) => void;
  selectedCurveNodeId?: string | null;
  onSelectCurveNode?: (id: string | null) => void;
  curveSettings?: CurvePathSettings;
  onChangeCurveSettings?: (patch: Partial<CurvePathSettings>) => void;
  onToggleCurveNodeType?: () => void;
  onSmoothAllCurveNodes?: () => void;
  onDeleteSelectedCurveNode?: () => void;
  onClearCurve?: () => void;
  commitCurveSignal?: number;
  onSelectCurveTool?: () => void;
}

type TransformHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface BoxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function getBoxHandles(box: BoxRect): {
  id: TransformHandle;
  x: number;
  y: number;
  cursor: string;
  isCorner: boolean;
}[] {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const r = box.x + box.width;
  const b = box.y + box.height;
  // Corners listed before edges so small boxes prioritize corners
  return [
    { id: 'nw', x: box.x, y: box.y, cursor: 'nwse-resize', isCorner: true },
    { id: 'ne', x: r, y: box.y, cursor: 'nesw-resize', isCorner: true },
    { id: 'sw', x: box.x, y: b, cursor: 'nesw-resize', isCorner: true },
    { id: 'se', x: r, y: b, cursor: 'nwse-resize', isCorner: true },
    { id: 'n', x: cx, y: box.y, cursor: 'ns-resize', isCorner: false },
    { id: 's', x: cx, y: b, cursor: 'ns-resize', isCorner: false },
    { id: 'w', x: box.x, y: cy, cursor: 'ew-resize', isCorner: false },
    { id: 'e', x: r, y: cy, cursor: 'ew-resize', isCorner: false },
  ];
}

function hitTestTransformHandle(
  pt: Point,
  box: BoxRect,
  zoom: number
): { id: TransformHandle; cursor: string } | null {
  const hitRadius = Math.max(14, Math.round(16 / Math.max(0.25, zoom)));
  const handles = getBoxHandles(box);
  let best: { id: TransformHandle; cursor: string; dist: number } | null = null;
  for (const h of handles) {
    const dx = Math.abs(pt.x - h.x);
    const dy = Math.abs(pt.y - h.y);
    if (dx <= hitRadius && dy <= hitRadius) {
      const dist = dx * dx + dy * dy;
      // Slightly prefer corners when equally close
      const weighted = h.isCorner ? dist * 0.85 : dist;
      if (!best || weighted < best.dist) {
        best = { id: h.id, cursor: h.cursor, dist: weighted };
      }
    }
  }
  return best ? { id: best.id, cursor: best.cursor } : null;
}

function drawTransformBox(
  ctx: CanvasRenderingContext2D,
  box: BoxRect,
  accentColor: string,
  zoom: number
) {
  const scaleInv = 1 / Math.max(0.3, zoom);
  const lineW = Math.max(1.5, Math.min(4, 1.8 * scaleInv));
  const cornerSize = Math.max(10, Math.min(26, Math.round(11 * scaleInv)));
  const edgeLen = Math.round(cornerSize * 1.45);
  const edgeThick = Math.max(6, Math.round(cornerSize * 0.62));

  ctx.save();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = lineW;
  ctx.setLineDash([6 * Math.max(1, scaleInv * 0.7), 4 * Math.max(1, scaleInv * 0.7)]);
  ctx.strokeRect(box.x, box.y, box.width, box.height);
  ctx.setLineDash([]);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = lineW;

  for (const h of getBoxHandles(box)) {
    let w = cornerSize;
    let ht = cornerSize;
    if (!h.isCorner) {
      if (h.id === 'n' || h.id === 's') {
        w = edgeLen;
        ht = edgeThick;
      } else {
        w = edgeThick;
        ht = edgeLen;
      }
    }
    ctx.fillRect(h.x - w / 2, h.y - ht / 2, w, ht);
    ctx.strokeRect(h.x - w / 2, h.y - ht / 2, w, ht);
  }
  ctx.restore();
}

function resizeBoxFromHandle(
  startBox: BoxRect,
  handle: TransformHandle,
  dx: number,
  dy: number,
  keepAspectOnCorners: boolean,
  minSize = 20
): BoxRect {
  const left = startBox.x;
  const top = startBox.y;
  const right = startBox.x + startBox.width;
  const bottom = startBox.y + startBox.height;

  const hasW = handle.includes('w');
  const hasE = handle.includes('e');
  const hasN = handle.includes('n');
  const hasS = handle.includes('s');
  const isCorner = (hasW || hasE) && (hasN || hasS);

  if (isCorner && keepAspectOnCorners) {
    const startW = Math.max(1, startBox.width);
    const startH = Math.max(1, startBox.height);
    const candW = hasW ? startW - dx : startW + dx;
    const candH = hasN ? startH - dy : startH + dy;
    const minScale = Math.max(minSize / startW, minSize / startH);
    const scaleW = Math.max(minScale, candW / startW);
    const scaleH = Math.max(minScale, candH / startH);
    const scale = Math.abs(scaleW - 1) >= Math.abs(scaleH - 1) ? scaleW : scaleH;
    const newW = Math.max(minSize, startW * scale);
    const newH = Math.max(minSize, startH * scale);
    return {
      x: hasW ? right - newW : left,
      y: hasN ? bottom - newH : top,
      width: newW,
      height: newH,
    };
  }

  let newX = left;
  let newY = top;
  let newW = startBox.width;
  let newH = startBox.height;

  if (hasW) {
    newW = Math.max(minSize, startBox.width - dx);
    newX = right - newW;
  } else if (hasE) {
    newW = Math.max(minSize, startBox.width + dx);
  }

  if (hasN) {
    newH = Math.max(minSize, startBox.height - dy);
    newY = bottom - newH;
  } else if (hasS) {
    newH = Math.max(minSize, startBox.height + dy);
  }

  return { x: newX, y: newY, width: newW, height: newH };
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  width,
  height,
  backgroundColor,
  layers,
  frames,
  currentFrameIndex,
  activeLayerId,
  onionSkin,
  isPlaying,
  showGrid,
  gridSettings = { style: 'square', cellSize: 48, opacity: 0.48, showDiagonals: false },
  showSafeZones = false,
  screenSheetId,
  workbenchTexture = 'dots',
  activeTool,
  brush,
  shape,
  zoom,
  pan,
  onZoomChange,
  onPanChange,
  onCommitCel,
  onPickColor,
  onNotify,
  floatingMedia,
  onChangeFloatingMedia,
  onApplyFloatingMedia,
  onDropMediaFiles,
  rigs,
  activeRigId,
  selectedBoneId,
  rigMode = 'pose',
  showBonesAlways = false,
  onChangeRigMode,
  onSelectBone,
  onBeginRigDrag,
  onUpdateBonePose,
  onUpdateBoneRest,
  onCreateBone,
  onToggleRigKeyframe,
  onResetRigPose,
  onSpawnPuppet,
  traceReference = null,
  onUpdateTraceReference,
  onSetFloatingAsTrace,
  onAutoTraceReference,
  onUploadTraceFiles,
  onClearTraceReference,
  isTracingImage = false,
  curveNodes = [],
  onChangeCurveNodes,
  selectedCurveNodeId = null,
  onSelectCurveNode,
  curveSettings = { mode: 'draw', strokeWidth: 4, closed: false, fillClosed: false },
  onChangeCurveSettings,
  onToggleCurveNodeType,
  onSmoothAllCurveNodes,
  onDeleteSelectedCurveNode,
  onClearCurve,
  commitCurveSignal = 0,
  onSelectCurveTool,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const traceCanvasRef = useRef<HTMLCanvasElement>(null);
  const onionCanvasRef = useRef<HTMLCanvasElement>(null);
  const lowerCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeSourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeBoneXfRef = useRef<ComputedBoneTransform | null>(null);
  const upperCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);

  const isDrawingRef = useRef(false);
  const isPanningRef = useRef(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number }>({
    x: 0,
    y: 0,
    panX: 0,
    panY: 0,
  });
  const lastPointRef = useRef<Point | null>(null);
  const shapeStartRef = useRef<Point | null>(null);
  const spacePressedRef = useRef(false);

  // Selection state
  const [selection, setSelection] = useState<SelectionBox | null>(null);
  const selectionModeRef = useRef<'none' | 'creating' | 'moving' | 'resizing'>('none');
  const selectionHandleRef = useRef<TransformHandle | null>(null);
  const selectionOriginRef = useRef<{
    startX: number;
    startY: number;
    boxStart?: SelectionBox;
  }>({ startX: 0, startY: 0 });
  const marqueeRectRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);

  // Floating media (image / GIF / animated sticker) interaction state
  const mediaModeRef = useRef<'none' | 'moving' | 'resizing'>('none');
  const mediaHandleRef = useRef<TransformHandle | null>(null);
  const mediaOriginRef = useRef<{
    startX: number;
    startY: number;
    mediaStart?: FloatingMedia;
  }>({ startX: 0, startY: 0 });
  const [mediaPreviewTick, setMediaPreviewTick] = useState(0);
  const [lockMediaAspect, setLockMediaAspect] = useState(true);
  const traceModeRef = useRef<'none' | 'moving' | 'resizing'>('none');
  const traceHandleRef = useRef<TransformHandle | null>(null);
  const traceOriginRef = useRef<{
    startX: number;
    startY: number;
    refStart?: TraceReference;
  }>({ startX: 0, startY: 0 });
  const stageTraceInputRef = useRef<HTMLInputElement>(null);
  const [hoverCursor, setHoverCursor] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Curve & Turn-Point hand-tracing state
  type CurveDragState =
    | { kind: 'placing_node'; nodeId: string; anchorPt: Point; moved: boolean }
    | {
        kind: 'moving_node';
        nodeId: string;
        startPt: Point;
        origNode: CurveNode;
        moved: boolean;
      }
    | {
        kind: 'dragging_handle';
        nodeId: string;
        which: 'in' | 'out';
        origNode: CurveNode;
        breakSymmetry: boolean;
      }
    | {
        kind: 'bending_segment';
        segIndex: number;
        t: number;
        startPt: Point;
        baseNodes: CurveNode[];
      };

  const curveDragRef = useRef<CurveDragState | null>(null);
  const [hoveredCurveNodeId, setHoveredCurveNodeId] = useState<string | null>(null);
  const [hoveredCurveSegPoint, setHoveredCurveSegPoint] = useState<CurvePoint | null>(null);
  const [hoverCloseCurveLoop, setHoverCloseCurveLoop] = useState<boolean>(false);
  const [isCurveFollowing, setIsCurveFollowing] = useState<boolean>(false);
  const [curveFollowPt, setCurveFollowPt] = useState<CurvePoint | null>(null);
  const lastCurvePauseTimeRef = useRef<number>(0);

  // Follow-mouse continuous brush/eraser mode (click once to start, click down again to stop)
  const isMouseFollowDrawingRef = useRef(false);
  const [isMouseFollowDrawing, setIsMouseFollowDrawing] = useState(false);

  // Text tool floating prompt
  const [textInput, setTextInput] = useState<{
    x: number;
    y: number;
    value: string;
  } | null>(null);

  // Puppet rig pointer interaction state
  type RigDragState =
    | {
        kind: 'move_root';
        rigId: string;
        boneId: string;
        startPt: Point;
        startDx: number;
        startDy: number;
        parentWorldAngle: number;
      }
    | {
        kind: 'rotate_fk';
        rigId: string;
        boneId: string;
        pivotX: number;
        pivotY: number;
        startPointerAngle: number;
        startRotDeg: number;
      }
    | {
        kind: 'drag_ik';
        rigId: string;
        parentBone: PuppetBone;
        childBone: PuppetBone;
        grandParentWorldAngle: number;
        bendSign: 1 | -1;
      }
    | {
        kind: 'edit_pivot';
        rigId: string;
        boneId: string;
        startPt: Point;
        startPivotX: number;
        startPivotY: number;
      }
    | {
        kind: 'edit_tip';
        rigId: string;
        boneId: string;
        pivotX: number;
        pivotY: number;
      }
    | {
        kind: 'creating_bone';
        rigId: string;
        parentId: string | null;
        startPt: Point;
        endPt: Point;
      };

  const rigDragRef = useRef<RigDragState | null>(null);
  const [hoveredBoneId, setHoveredBoneId] = useState<string | null>(null);

  const currentFrame = frames[currentFrameIndex];
  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const activeLayerIndex = layers.findIndex((l) => l.id === activeLayerId);

  const syncActiveDisplayCanvas = useCallback(() => {
    const aCanvas = activeCanvasRef.current;
    const srcCanvas = activeSourceCanvasRef.current;
    if (!aCanvas || !srcCanvas) return;
    if (aCanvas.width !== width) aCanvas.width = width;
    if (aCanvas.height !== height) aCanvas.height = height;
    const actx = aCanvas.getContext('2d')!;
    actx.clearRect(0, 0, width, height);
    actx.save();
    if (activeBoneXfRef.current) {
      applyBoneTransformToContext(actx, activeBoneXfRef.current);
    }
    actx.drawImage(srcCanvas, 0, 0, width, height);
    actx.restore();
  }, [width, height]);

  const getEditableSourceCanvas = useCallback((): HTMLCanvasElement | null => {
    if (!activeSourceCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      activeSourceCanvasRef.current = c;
    }
    return activeSourceCanvasRef.current;
  }, [width, height]);

  // Commit floating selection onto active layer canvas
  const commitSelection = useCallback(
    async (selToCommit: SelectionBox | null) => {
      if (!selToCommit) return;
      const srcCanvas = getEditableSourceCanvas();
      if (!srcCanvas) return;
      const ctx = srcCanvas.getContext('2d');
      if (!ctx) return;

      const img = await loadImage(selToCommit.imageDataUrl).catch(() => null);
      if (img) {
        ctx.save();
        ctx.translate(selToCommit.x + selToCommit.width / 2, selToCommit.y + selToCommit.height / 2);
        ctx.scale(selToCommit.flipX ? -1 : 1, selToCommit.flipY ? -1 : 1);
        ctx.drawImage(
          img,
          -selToCommit.width / 2,
          -selToCommit.height / 2,
          selToCommit.width,
          selToCommit.height
        );
        ctx.restore();
      }
      syncActiveDisplayCanvas();
      onCommitCel(activeLayerId, srcCanvas.toDataURL('image/png'));
      setSelection(null);
    },
    [activeLayerId, getEditableSourceCanvas, onCommitCel, syncActiveDisplayCanvas]
  );

  const finishFollowMouseBrush = useCallback(() => {
    if (!isMouseFollowDrawingRef.current) return;
    isMouseFollowDrawingRef.current = false;
    setIsMouseFollowDrawing(false);
    lastPointRef.current = null;
    const srcCanvas = getEditableSourceCanvas();
    if (srcCanvas) {
      syncActiveDisplayCanvas();
      onCommitCel(activeLayerId, srcCanvas.toDataURL('image/png'));
    }
  }, [activeLayerId, getEditableSourceCanvas, onCommitCel, syncActiveDisplayCanvas]);

  // Clear or commit selection when switching frame/layer/playing
  useEffect(() => {
    setSelection(null);
    setTextInput(null);
    setHoverCursor(null);
    setHoveredCurveNodeId(null);
    setHoveredCurveSegPoint(null);
    setHoverCloseCurveLoop(false);
    setIsCurveFollowing(false);
    setCurveFollowPt(null);
    isMouseFollowDrawingRef.current = false;
    setIsMouseFollowDrawing(false);
    lastPointRef.current = null;
  }, [currentFrameIndex, activeLayerId, isPlaying]);

  useEffect(() => {
    if (!floatingMedia && !selection && activeTool !== 'curve') {
      setHoverCursor(null);
    }
    if (activeTool !== 'curve') {
      setHoveredCurveNodeId(null);
      setHoveredCurveSegPoint(null);
      setHoverCloseCurveLoop(false);
      setIsCurveFollowing(false);
      setCurveFollowPt(null);
    }
  }, [floatingMedia, selection, activeTool]);

  useEffect(() => {
    if (
      activeTool !== 'curve' ||
      curveSettings.mode !== 'draw' ||
      curveSettings.closed ||
      curveNodes.length === 0
    ) {
      setIsCurveFollowing(false);
      setCurveFollowPt(null);
    }
  }, [activeTool, curveSettings.mode, curveSettings.closed, curveNodes.length]);

  useEffect(() => {
    if (
      isMouseFollowDrawingRef.current &&
      ((activeTool !== 'pen' && activeTool !== 'eraser') || !brush.followMouse || isPlaying)
    ) {
      finishFollowMouseBrush();
    }
  }, [activeTool, brush.followMouse, isPlaying, finishFollowMouseBrush]);

  const commitCurrentCurveToCel = useCallback((): boolean => {
    if (curveNodes.length < 2) return false;
    if (!activeLayer || activeLayer.locked || !activeLayer.visible) {
      onNotify(
        activeLayer?.locked
          ? `Layer "${activeLayer.name}" is locked.`
          : `Layer "${activeLayer?.name || ''}" is hidden.`
      );
      return false;
    }
    const srcCanvas = getEditableSourceCanvas();
    if (!srcCanvas) return false;
    const sctx = srcCanvas.getContext('2d');
    if (!sctx) return false;

    const xf = activeBoneXfRef.current;
    const mappedNodes: CurveNode[] = xf
      ? curveNodes.map((n) => {
          const p = invertBonePoint(n, xf);
          return {
            ...n,
            x: p.x,
            y: p.y,
            inHandle: n.inHandle ? invertBonePoint(n.inHandle, xf) : null,
            outHandle: n.outHandle ? invertBonePoint(n.outHandle, xf) : null,
          };
        })
      : curveNodes;

    renderCurvePathToContext(sctx, mappedNodes, {
      closed: curveSettings.closed,
      fillClosed: curveSettings.fillClosed,
      strokeWidth: curveSettings.strokeWidth,
      color: brush.color,
      opacity: brush.opacity,
    });
    syncActiveDisplayCanvas();
    onCommitCel(activeLayerId, srcCanvas.toDataURL('image/png'));
    return true;
  }, [
    curveNodes,
    activeLayer,
    activeLayerId,
    brush.color,
    brush.opacity,
    curveSettings.closed,
    curveSettings.fillClosed,
    curveSettings.strokeWidth,
    getEditableSourceCanvas,
    syncActiveDisplayCanvas,
    onCommitCel,
    onNotify,
  ]);

  const commitCurveNow = useCallback(() => {
    setIsCurveFollowing(false);
    setCurveFollowPt(null);
    if (curveNodes.length < 2) {
      onClearCurve?.();
      return;
    }
    if (!commitCurrentCurveToCel()) return;
    onChangeCurveNodes?.([]);
    onSelectCurveNode?.(null);
    onChangeCurveSettings?.({ closed: false });
    onNotify('Committed curved ink path onto cel — click canvas to start new points.');
  }, [
    curveNodes.length,
    commitCurrentCurveToCel,
    onChangeCurveNodes,
    onSelectCurveNode,
    onChangeCurveSettings,
    onClearCurve,
    onNotify,
  ]);

  const lastCommitSignalRef = useRef(commitCurveSignal);
  useEffect(() => {
    if (commitCurveSignal !== lastCommitSignalRef.current) {
      lastCommitSignalRef.current = commitCurveSignal;
      commitCurveNow();
    }
  }, [commitCurveSignal, commitCurveNow]);

  // Preload & live-preview animate multi-frame GIF / animated sticker while positioning
  useEffect(() => {
    if (!floatingMedia) return;
    setMediaPreviewTick(0);
    floatingMedia.frames.forEach((url) => {
      loadImage(url).catch(() => undefined);
    });
    if (floatingMedia.frames.length <= 1) return;
    const timer = window.setInterval(() => {
      setMediaPreviewTick((t) => (t + 1) % floatingMedia.frames.length);
    }, 95);
    return () => window.clearInterval(timer);
  }, [floatingMedia?.id, floatingMedia?.frames]);

  // Track Spacebar for temporary pan & Escape to cancel follow-mouse brush
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        spacePressedRef.current = true;
      }
      if (e.key === 'Escape' && isMouseFollowDrawingRef.current) {
        finishFollowMouseBrush();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spacePressedRef.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [finishFollowMouseBrush]);

  // Render Light-Table Trace Reference Sheet whenever traceReference or stage dims change
  useEffect(() => {
    let cancelled = false;
    const renderTrace = async () => {
      const canvas = traceCanvasRef.current;
      if (!canvas) return;
      if (!traceReference || !traceReference.visible || isPlaying) {
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        canvas.getContext('2d')?.clearRect(0, 0, width, height);
        return;
      }
      await renderTraceSheetToCanvas(traceReference, canvas, width, height);
      if (cancelled) return;
    };
    void renderTrace();
    return () => {
      cancelled = true;
    };
  }, [traceReference, width, height, isPlaying]);

  // Render Lower, Active, and Upper layer canvases whenever frame/layers/rigs change
  useEffect(() => {
    let cancelled = false;

    const renderLayers = async () => {
      if (!currentFrame) return;
      const { layerTransformMap, riggedLayerIds } = buildLayerBoneTransformMap(
        rigs,
        frames,
        currentFrameIndex
      );
      await preloadFrameImages(currentFrame, frames, currentFrameIndex, riggedLayerIds);
      if (cancelled) return;

      // Lower layers (0 .. activeLayerIndex - 1)
      if (lowerCanvasRef.current) {
        const lCanvas = lowerCanvasRef.current;
        if (lCanvas.width !== width) lCanvas.width = width;
        if (lCanvas.height !== height) lCanvas.height = height;
        const lctx = lCanvas.getContext('2d')!;
        lctx.clearRect(0, 0, width, height);
        for (let i = 0; i < activeLayerIndex; i++) {
          const layer = layers[i];
          if (!layer.visible) continue;
          const url = resolveCelUrlForFrameLayer(
            frames,
            currentFrameIndex,
            layer.id,
            riggedLayerIds.has(layer.id)
          );
          if (!url) continue;
          const img = getCachedImage(url);
          if (!img) continue;
          lctx.save();
          lctx.globalAlpha = layer.opacity;
          lctx.globalCompositeOperation = layer.blendMode;
          const boneXf = layerTransformMap.get(layer.id);
          if (boneXf) applyBoneTransformToContext(lctx, boneXf);
          lctx.drawImage(img, 0, 0, width, height);
          lctx.restore();
        }
      }

      // Active layer (maintain un-transformed rest cel in activeSourceCanvasRef, display posed cel in activeCanvasRef)
      const srcCanvas = getEditableSourceCanvas();
      if (srcCanvas) {
        if (srcCanvas.width !== width) srcCanvas.width = width;
        if (srcCanvas.height !== height) srcCanvas.height = height;
        const sctx = srcCanvas.getContext('2d')!;
        sctx.clearRect(0, 0, width, height);
        if (activeLayer) {
          const url = resolveCelUrlForFrameLayer(
            frames,
            currentFrameIndex,
            activeLayer.id,
            riggedLayerIds.has(activeLayer.id)
          );
          if (url) {
            const img = getCachedImage(url);
            if (img) sctx.drawImage(img, 0, 0, width, height);
          }
          activeBoneXfRef.current = layerTransformMap.get(activeLayer.id) || null;
        } else {
          activeBoneXfRef.current = null;
        }
        syncActiveDisplayCanvas();
      }

      // Upper layers (activeLayerIndex + 1 .. end)
      if (upperCanvasRef.current) {
        const uCanvas = upperCanvasRef.current;
        if (uCanvas.width !== width) uCanvas.width = width;
        if (uCanvas.height !== height) uCanvas.height = height;
        const uctx = uCanvas.getContext('2d')!;
        uctx.clearRect(0, 0, width, height);
        for (let i = activeLayerIndex + 1; i < layers.length; i++) {
          const layer = layers[i];
          if (!layer.visible) continue;
          const url = resolveCelUrlForFrameLayer(
            frames,
            currentFrameIndex,
            layer.id,
            riggedLayerIds.has(layer.id)
          );
          if (!url) continue;
          const img = getCachedImage(url);
          if (!img) continue;
          uctx.save();
          uctx.globalAlpha = layer.opacity;
          uctx.globalCompositeOperation = layer.blendMode;
          const boneXf = layerTransformMap.get(layer.id);
          if (boneXf) applyBoneTransformToContext(uctx, boneXf);
          uctx.drawImage(img, 0, 0, width, height);
          uctx.restore();
        }
      }
    };

    renderLayers();
    return () => {
      cancelled = true;
    };
  }, [
    currentFrame,
    frames,
    currentFrameIndex,
    layers,
    rigs,
    activeLayerIndex,
    activeLayer,
    width,
    height,
    getEditableSourceCanvas,
    syncActiveDisplayCanvas,
  ]);

  // Render Onion Skin canvas (supports puppet-rigged poses!)
  useEffect(() => {
    let cancelled = false;
    const renderOnion = async () => {
      const canvas = onionCanvasRef.current;
      if (!canvas) return;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, width, height);

      if (!onionSkin.enabled || isPlaying) return;

      const drawTintedFrame = async (frameIdx: number, tint: string, alpha: number) => {
        if (frameIdx < 0 || frameIdx >= frames.length) return;
        const frame = frames[frameIdx];
        const { layerTransformMap, riggedLayerIds } = buildLayerBoneTransformMap(
          rigs,
          frames,
          frameIdx
        );
        await preloadFrameImages(frame, frames, frameIdx, riggedLayerIds);
        if (cancelled) return;

        const temp = document.createElement('canvas');
        temp.width = width;
        temp.height = height;
        const tctx = temp.getContext('2d')!;

        for (const layer of layers) {
          if (!layer.visible) continue;
          const url = resolveCelUrlForFrameLayer(
            frames,
            frameIdx,
            layer.id,
            riggedLayerIds.has(layer.id)
          );
          if (!url) continue;
          const img = getCachedImage(url);
          if (!img) continue;
          tctx.save();
          tctx.globalAlpha = layer.opacity;
          const boneXf = layerTransformMap.get(layer.id);
          if (boneXf) applyBoneTransformToContext(tctx, boneXf);
          tctx.drawImage(img, 0, 0, width, height);
          tctx.restore();
        }

        if (onionSkin.tintColors) {
          tctx.globalCompositeOperation = 'source-in';
          tctx.fillStyle = tint;
          tctx.fillRect(0, 0, width, height);
        }

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.drawImage(temp, 0, 0);
        ctx.restore();
      };

      // Previous frames (Rose tint)
      for (let i = onionSkin.prevFrames; i >= 1; i--) {
        const falloff = 1 - (i - 1) * 0.28;
        await drawTintedFrame(currentFrameIndex - i, '#F43F5E', onionSkin.opacity * falloff);
      }

      // Next frames (Sky tint)
      for (let i = onionSkin.nextFrames; i >= 1; i--) {
        const falloff = 1 - (i - 1) * 0.28;
        await drawTintedFrame(currentFrameIndex + i, '#38BDF8', onionSkin.opacity * falloff);
      }
    };

    renderOnion();
    return () => {
      cancelled = true;
    };
  }, [onionSkin, isPlaying, frames, currentFrameIndex, layers, rigs, width, height]);

  // Render Overlay (Grid, Selection Box, Marquee)
  const redrawOverlay = useCallback(
    async (liveShapeEnd?: Point) => {
      const canvas = overlayCanvasRef.current;
      if (!canvas) return;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, width, height);

      // Upgraded Animator Stage Grid (Non-Photo Blue / Dark-mode adaptive, pixel-snapped)
      if (showGrid && !isPlaying) {
        const isDarkBg = (() => {
          if (!backgroundColor || backgroundColor === 'transparent') return false;
          const hex = backgroundColor.replace('#', '');
          if (hex.length !== 6) return false;
          const r = parseInt(hex.slice(0, 2), 16);
          const g = parseInt(hex.slice(2, 4), 16);
          const b = parseInt(hex.slice(4, 6), 16);
          return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.45;
        })();

        const rgb = isDarkBg ? '147, 197, 253' : '38, 93, 130';
        const centerRgb = isDarkBg ? '251, 146, 60' : '184, 61, 36';
        const baseOpacity = Math.max(0.12, Math.min(0.9, gridSettings.opacity));
        const pxLine = 1 / Math.max(0.25, zoom);
        const snap = (v: number) => Math.round(v) + 0.5;
        const cx = width / 2;
        const cy = height / 2;

        ctx.save();

        if (gridSettings.style === 'square') {
          const step = Math.max(16, Math.min(160, gridSettings.cellSize || 48));
          const majorEvery = 4;

          // Minor grid lines radiating symmetrically from canvas center
          ctx.strokeStyle = `rgba(${rgb}, ${(baseOpacity * 0.34).toFixed(3)})`;
          ctx.lineWidth = pxLine;
          ctx.beginPath();
          for (let offset = step; cx - offset > 0 || cx + offset < width; offset += step) {
            if (Math.round(offset / step) % majorEvery === 0) continue;
            if (cx - offset > 0) {
              const xL = snap(cx - offset);
              ctx.moveTo(xL, 0);
              ctx.lineTo(xL, height);
            }
            if (cx + offset < width) {
              const xR = snap(cx + offset);
              ctx.moveTo(xR, 0);
              ctx.lineTo(xR, height);
            }
          }
          for (let offset = step; cy - offset > 0 || cy + offset < height; offset += step) {
            if (Math.round(offset / step) % majorEvery === 0) continue;
            if (cy - offset > 0) {
              const yT = snap(cy - offset);
              ctx.moveTo(0, yT);
              ctx.lineTo(width, yT);
            }
            if (cy + offset < height) {
              const yB = snap(cy + offset);
              ctx.moveTo(0, yB);
              ctx.lineTo(width, yB);
            }
          }
          ctx.stroke();

          // Major subdivision lines (every 4 cells)
          const majorStep = step * majorEvery;
          ctx.strokeStyle = `rgba(${rgb}, ${(baseOpacity * 0.68).toFixed(3)})`;
          ctx.lineWidth = pxLine * 1.15;
          ctx.beginPath();
          for (let offset = majorStep; cx - offset > 0 || cx + offset < width; offset += majorStep) {
            if (cx - offset > 0) {
              const xL = snap(cx - offset);
              ctx.moveTo(xL, 0);
              ctx.lineTo(xL, height);
            }
            if (cx + offset < width) {
              const xR = snap(cx + offset);
              ctx.moveTo(xR, 0);
              ctx.lineTo(xR, height);
            }
          }
          for (let offset = majorStep; cy - offset > 0 || cy + offset < height; offset += majorStep) {
            if (cy - offset > 0) {
              const yT = snap(cy - offset);
              ctx.moveTo(0, yT);
              ctx.lineTo(width, yT);
            }
            if (cy + offset < height) {
              const yB = snap(cy + offset);
              ctx.moveTo(0, yB);
              ctx.lineTo(width, yB);
            }
          }
          ctx.stroke();
        } else if (gridSettings.style === 'field') {
          // Traditional 12-Field Animation Chart
          const fields = 12;
          const cellW = width / fields;
          const cellH = height / fields;

          ctx.strokeStyle = `rgba(${rgb}, ${(baseOpacity * 0.35).toFixed(3)})`;
          ctx.lineWidth = pxLine;
          ctx.beginPath();
          for (let i = 1; i < fields; i++) {
            if (i === 6 || i % 3 === 0) continue;
            const x = snap(i * cellW);
            const y = snap(i * cellH);
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
          }
          ctx.stroke();

          ctx.strokeStyle = `rgba(${rgb}, ${(baseOpacity * 0.72).toFixed(3)})`;
          ctx.lineWidth = pxLine * 1.25;
          ctx.beginPath();
          for (const i of [3, 9]) {
            const x = snap(i * cellW);
            const y = snap(i * cellH);
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
          }
          // Inner 6-field highlight box
          ctx.strokeRect(
            snap(cellW * 3),
            snap(cellH * 3),
            Math.round(cellW * 6),
            Math.round(cellH * 6)
          );
          ctx.stroke();
        } else {
          // Rule of Thirds + Composition Crosses
          ctx.strokeStyle = `rgba(${rgb}, ${(baseOpacity * 0.68).toFixed(3)})`;
          ctx.lineWidth = pxLine * 1.25;
          ctx.beginPath();
          for (let i = 1; i <= 2; i++) {
            const x = snap((width / 3) * i);
            const y = snap((height / 3) * i);
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
          }
          ctx.stroke();

          // Power-point rings at thirds intersections
          ctx.strokeStyle = `rgba(${centerRgb}, ${(baseOpacity * 0.75).toFixed(3)})`;
          ctx.lineWidth = pxLine * 1.3;
          for (let ix = 1; ix <= 2; ix++) {
            for (let iy = 1; iy <= 2; iy++) {
              ctx.beginPath();
              ctx.arc((width / 3) * ix, (height / 3) * iy, Math.max(5, 6 / Math.max(0.4, zoom)), 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        }

        // Optional perspective diagonals
        if (gridSettings.showDiagonals) {
          ctx.strokeStyle = `rgba(${rgb}, ${(baseOpacity * 0.42).toFixed(3)})`;
          ctx.lineWidth = pxLine;
          ctx.setLineDash([6 * pxLine, 6 * pxLine]);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(width, height);
          ctx.moveTo(width, 0);
          ctx.lineTo(0, height);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Center X/Y Axes (subtle dashed lines + crisp registration crosshair)
        ctx.strokeStyle = `rgba(${rgb}, ${(baseOpacity * 0.65).toFixed(3)})`;
        ctx.lineWidth = pxLine * 1.2;
        ctx.beginPath();
        ctx.moveTo(snap(cx), 0);
        ctx.lineTo(snap(cx), height);
        ctx.moveTo(0, snap(cy));
        ctx.lineTo(width, snap(cy));
        ctx.stroke();

        // Center origin reticle
        const crossArm = Math.max(10, 14 / Math.max(0.5, zoom));
        ctx.strokeStyle = `rgba(${centerRgb}, ${Math.min(0.95, baseOpacity + 0.25).toFixed(3)})`;
        ctx.lineWidth = pxLine * 1.5;
        ctx.beginPath();
        ctx.moveTo(snap(cx) - crossArm, snap(cy));
        ctx.lineTo(snap(cx) + crossArm, snap(cy));
        ctx.moveTo(snap(cx), snap(cy) - crossArm);
        ctx.lineTo(snap(cx), snap(cy) + crossArm);
        ctx.stroke();

        ctx.restore();
      }

      // Platform Safe-Zone Guides (YouTube, TikTok, Instagram, etc.)
      if (showSafeZones && !isPlaying) {
        const sheet = findScreenSheetById(screenSheetId) || findMatchingScreenSheet(width, height);
        const margins = sheet?.safeZone || {
          topPct: 0.06,
          rightPct: 0.06,
          bottomPct: 0.06,
          leftPct: 0.06,
          note: 'Action Safe Area',
        };
        const sx = Math.round(width * margins.leftPct);
        const sy = Math.round(height * margins.topPct);
        const sw = Math.round(width * (1 - margins.leftPct - margins.rightPct));
        const sh = Math.round(height * (1 - margins.topPct - margins.bottomPct));

        ctx.save();
        // Shade outer platform UI danger zone gently
        ctx.fillStyle = 'rgba(255, 90, 54, 0.07)';
        ctx.fillRect(0, 0, width, sy);
        ctx.fillRect(0, sy + sh, width, height - (sy + sh));
        ctx.fillRect(0, sy, sx, sh);
        ctx.fillRect(sx + sw, sy, width - (sx + sw), sh);

        // Dashed safe-zone rectangle
        ctx.strokeStyle = 'rgba(255, 90, 54, 0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(sx, sy, sw, sh);
        ctx.setLineDash([]);

        // Subtle label
        const label = `${sheet ? sheet.name : `${width}×${height}`} · Safe Zone`;
        ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = 'rgba(255, 90, 54, 0.85)';
        ctx.fillText(label, sx + 10, sy + 20);
        ctx.restore();
      }

      // Live shape preview
      if (shapeStartRef.current && liveShapeEnd && activeTool === 'shape') {
        ctx.save();
        if (activeBoneXfRef.current) {
          applyBoneTransformToContext(ctx, activeBoneXfRef.current);
        }
        drawShapeOnCtx(ctx, shapeStartRef.current, liveShapeEnd, shape, brush.color, brush.opacity);
        ctx.restore();
      }

      // Marquee drag box
      if (marqueeRectRef.current) {
        const r = marqueeRectRef.current;
        ctx.save();
        ctx.strokeStyle = '#FF5A36';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(r.x, r.y, r.w, r.h);
        ctx.fillStyle = 'rgba(255, 90, 54, 0.08)';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.restore();
      }

      // Floating transformed selection
      if (selection) {
        const img = await loadImage(selection.imageDataUrl).catch(() => null);
        if (img) {
          ctx.save();
          ctx.translate(selection.x + selection.width / 2, selection.y + selection.height / 2);
          ctx.scale(selection.flipX ? -1 : 1, selection.flipY ? -1 : 1);
          ctx.drawImage(
            img,
            -selection.width / 2,
            -selection.height / 2,
            selection.width,
            selection.height
          );
          ctx.restore();
        }

        drawTransformBox(ctx, selection, '#FF5A36', zoom);
      }

      // Floating uploaded image / GIF / animated sticker preview
      if (floatingMedia && !isPlaying) {
        const previewIdx = mediaPreviewTick % floatingMedia.frames.length;
        const frameUrl = floatingMedia.frames[previewIdx] || floatingMedia.frames[0];
        const img = await loadImage(frameUrl).catch(() => null);
        if (img) {
          ctx.save();
          ctx.translate(
            floatingMedia.x + floatingMedia.width / 2,
            floatingMedia.y + floatingMedia.height / 2
          );
          ctx.scale(floatingMedia.flipX ? -1 : 1, floatingMedia.flipY ? -1 : 1);
          ctx.drawImage(
            img,
            -floatingMedia.width / 2,
            -floatingMedia.height / 2,
            floatingMedia.width,
            floatingMedia.height
          );
          ctx.restore();
        }

        drawTransformBox(ctx, floatingMedia, '#38BDF8', zoom);
      }

      // Trace Reference Transform Box (when Trace tool is active & unlocked)
      if (
        activeTool === 'trace' &&
        traceReference &&
        traceReference.visible &&
        !traceReference.locked &&
        !floatingMedia &&
        !isPlaying
      ) {
        drawTransformBox(ctx, traceReference, '#F59E0B', zoom);
      }

      // Curve & Turn-Point Editor Overlay
      if (!isPlaying && curveNodes.length > 0 && (activeTool === 'curve' || activeTool === 'trace')) {
        drawCurveEditorOverlay(ctx, curveNodes, {
          closed: curveSettings.closed,
          fillClosed: curveSettings.fillClosed,
          strokeWidth: curveSettings.strokeWidth,
          color: brush.color,
          opacity: brush.opacity,
          zoom,
          selectedNodeId: selectedCurveNodeId,
          hoveredNodeId: hoveredCurveNodeId,
          hoveredSegmentPoint: hoveredCurveSegPoint,
          hoverCloseLoop: hoverCloseCurveLoop,
          mode: curveSettings.mode,
          followMousePt:
            activeTool === 'curve' &&
            isCurveFollowing &&
            curveSettings.mode === 'draw' &&
            !curveSettings.closed
              ? curveFollowPt
              : null,
          autoCurve: curveSettings.autoCurve !== false,
        });
      }

      // Puppet Rig Bones & Joint Gizmos Overlay
      if (!isPlaying && rigs && rigs.length > 0 && (activeTool === 'rig' || showBonesAlways)) {
        for (const rig of rigs) {
          if (!rig.visible) continue;
          const poseMap = getInterpolatedRigPose(rig, frames, currentFrameIndex);
          const transforms = computeRigWorldTransforms(rig, poseMap);
          drawRigOverlay({
            ctx,
            rig,
            transforms,
            selectedBoneId: rig.id === activeRigId ? selectedBoneId || null : null,
            hoveredBoneId: hoveredBoneId,
            mode: activeTool === 'rig' ? rigMode : 'pose',
            zoom,
            currentFrameId: currentFrame?.id,
          });
        }

        if (rigDragRef.current?.kind === 'creating_bone') {
          const d = rigDragRef.current;
          const inv = 1 / Math.max(0.35, zoom);
          ctx.save();
          ctx.strokeStyle = '#FF5A36';
          ctx.lineWidth = Math.max(1.5, 2 * inv);
          ctx.setLineDash([5 * inv, 4 * inv]);
          ctx.beginPath();
          ctx.moveTo(d.startPt.x, d.startPt.y);
          ctx.lineTo(d.endPt.x, d.endPt.y);
          ctx.stroke();
          ctx.restore();
        }
      }
    },
    [
      width,
      height,
      backgroundColor,
      zoom,
      showGrid,
      gridSettings,
      showSafeZones,
      screenSheetId,
      isPlaying,
      activeTool,
      shape,
      brush.color,
      brush.opacity,
      selection,
      floatingMedia,
      traceReference,
      mediaPreviewTick,
      rigs,
      frames,
      currentFrameIndex,
      currentFrame?.id,
      activeRigId,
      selectedBoneId,
      hoveredBoneId,
      rigMode,
      showBonesAlways,
      curveNodes,
      curveSettings,
      selectedCurveNodeId,
      hoveredCurveNodeId,
      hoveredCurveSegPoint,
      hoverCloseCurveLoop,
      isCurveFollowing,
      curveFollowPt,
    ]
  );

  useEffect(() => {
    redrawOverlay();
  }, [redrawOverlay]);

  const toCanvasCoords = (clientX: number, clientY: number, pressure = 0.5): Point => {
    const canvas = activeCanvasRef.current;
    if (!canvas) return { x: 0, y: 0, pressure };
    const rect = canvas.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
      pressure,
    };
  };

  const handlePointerDown = async (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPlaying) return;

    // Middle mouse or Spacebar or Pan tool -> Panning
    if (e.button === 1 || spacePressedRef.current || activeTool === 'pan') {
      e.currentTarget.setPointerCapture(e.pointerId);
      isPanningRef.current = true;
      panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
      return;
    }

    if (e.button !== 0) return;

    const pt = toCanvasCoords(e.clientX, e.clientY, e.pressure);

    // Floating Media / Sticker move & 8-handle resize takes priority while active
    if (floatingMedia) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const hit = hitTestTransformHandle(pt, floatingMedia, zoom);
      if (hit) {
        mediaModeRef.current = 'resizing';
        mediaHandleRef.current = hit.id;
        mediaOriginRef.current = {
          startX: pt.x,
          startY: pt.y,
          mediaStart: { ...floatingMedia },
        };
        return;
      }
      if (
        pt.x >= floatingMedia.x &&
        pt.x <= floatingMedia.x + floatingMedia.width &&
        pt.y >= floatingMedia.y &&
        pt.y <= floatingMedia.y + floatingMedia.height
      ) {
        mediaModeRef.current = 'moving';
        mediaHandleRef.current = null;
        mediaOriginRef.current = {
          startX: pt.x,
          startY: pt.y,
          mediaStart: { ...floatingMedia },
        };
        return;
      }
      return;
    }

    // Trace Reference Positioning & 8-Handle Resize when Trace tool is active
    if (activeTool === 'trace') {
      if (!traceReference) {
        stageTraceInputRef.current?.click();
        return;
      }
      if (traceReference.locked) {
        onNotify('Tracing reference is locked — click Unlock in the Trace bar to move or resize.');
        return;
      }
      if (!traceReference.visible) {
        onUpdateTraceReference?.({ visible: true });
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      const hit = hitTestTransformHandle(pt, traceReference, zoom);
      if (hit) {
        traceModeRef.current = 'resizing';
        traceHandleRef.current = hit.id;
        traceOriginRef.current = {
          startX: pt.x,
          startY: pt.y,
          refStart: { ...traceReference },
        };
        return;
      }
      if (
        pt.x >= traceReference.x &&
        pt.x <= traceReference.x + traceReference.width &&
        pt.y >= traceReference.y &&
        pt.y <= traceReference.y + traceReference.height
      ) {
        traceModeRef.current = 'moving';
        traceHandleRef.current = null;
        traceOriginRef.current = {
          startX: pt.x,
          startY: pt.y,
          refStart: { ...traceReference },
        };
        return;
      }
      return;
    }

    // Eyedropper samples composite at point
    if (activeTool === 'eyedropper') {
      const comp = document.createElement('canvas');
      comp.width = width;
      comp.height = height;
      const cctx = comp.getContext('2d')!;
      if (backgroundColor !== 'transparent') {
        cctx.fillStyle = backgroundColor;
        cctx.fillRect(0, 0, width, height);
      }
      if (lowerCanvasRef.current) cctx.drawImage(lowerCanvasRef.current, 0, 0);
      if (activeCanvasRef.current) cctx.drawImage(activeCanvasRef.current, 0, 0);
      if (upperCanvasRef.current) cctx.drawImage(upperCanvasRef.current, 0, 0);

      const px = Math.max(0, Math.min(width - 1, Math.floor(pt.x)));
      const py = Math.max(0, Math.min(height - 1, Math.floor(pt.y)));
      const data = cctx.getImageData(px, py, 1, 1).data;
      if (data[3] > 0) {
        const hex =
          '#' +
          [data[0], data[1], data[2]]
            .map((v) => v.toString(16).padStart(2, '0'))
            .join('');
        onPickColor(hex);
        onNotify(`Picked color ${hex.toUpperCase()}`);
      }
      return;
    }

    // Puppet Rigging & Posing Tool
    if (activeTool === 'rig') {
      const visibleRigs = (rigs || []).filter((r) => r.visible);
      if (visibleRigs.length === 0) return;

      e.currentTarget.setPointerCapture(e.pointerId);

      // Prioritize active rig first, then any other visible rig
      const orderedRigs = [
        ...visibleRigs.filter((r) => r.id === activeRigId),
        ...visibleRigs.filter((r) => r.id !== activeRigId),
      ];

      for (const rig of orderedRigs) {
        const poseMap = getInterpolatedRigPose(rig, frames, currentFrameIndex);
        const transforms = computeRigWorldTransforms(rig, poseMap);
        const hit = hitTestRigBones(pt, rig, transforms, zoom, rigMode);
        if (!hit) continue;

        const bone = rig.bones.find((b) => b.id === hit.boneId);
        const xf = transforms[hit.boneId];
        if (!bone || !xf) continue;

        onSelectBone?.(rig.id, bone.id);
        onBeginRigDrag?.();

        if (rigMode === 'setup' && hit.part === 'pivot') {
          rigDragRef.current = {
            kind: 'edit_pivot',
            rigId: rig.id,
            boneId: bone.id,
            startPt: pt,
            startPivotX: bone.pivotX,
            startPivotY: bone.pivotY,
          };
          return;
        }

        if (rigMode === 'setup' && hit.part === 'tip') {
          rigDragRef.current = {
            kind: 'edit_tip',
            rigId: rig.id,
            boneId: bone.id,
            pivotX: xf.worldPivotX,
            pivotY: xf.worldPivotY,
          };
          return;
        }

        if (hit.part === 'ik' && bone.parentId) {
          const parentBone = rig.bones.find((b) => b.id === bone.parentId);
          const parentXf = parentBone ? transforms[parentBone.id] : undefined;
          if (parentBone && parentXf) {
            const grandParentXf = parentBone.parentId
              ? transforms[parentBone.parentId]
              : undefined;
            const grandParentWorldAngle = grandParentXf ? grandParentXf.worldDeltaAngle : 0;
            const v1x = xf.worldPivotX - parentXf.worldPivotX;
            const v1y = xf.worldPivotY - parentXf.worldPivotY;
            const v2x = xf.worldTipX - xf.worldPivotX;
            const v2y = xf.worldTipY - xf.worldPivotY;
            const cross = v1x * v2y - v1y * v2x;
            const bendSign: 1 | -1 = cross >= 0 ? 1 : -1;

            rigDragRef.current = {
              kind: 'drag_ik',
              rigId: rig.id,
              parentBone,
              childBone: bone,
              grandParentWorldAngle,
              bendSign,
            };
            return;
          }
        }

        if (hit.part === 'pivot' && (!bone.parentId || e.shiftKey)) {
          const parentXf = bone.parentId ? transforms[bone.parentId] : undefined;
          rigDragRef.current = {
            kind: 'move_root',
            rigId: rig.id,
            boneId: bone.id,
            startPt: pt,
            startDx: xf.localPose.dx,
            startDy: xf.localPose.dy,
            parentWorldAngle: parentXf ? parentXf.worldDeltaAngle : 0,
          };
          return;
        }

        // Default FK rotation around bone's world pivot
        const startPointerAngle = Math.atan2(pt.y - xf.worldPivotY, pt.x - xf.worldPivotX);
        rigDragRef.current = {
          kind: 'rotate_fk',
          rigId: rig.id,
          boneId: bone.id,
          pivotX: xf.worldPivotX,
          pivotY: xf.worldPivotY,
          startPointerAngle,
          startRotDeg: xf.localPose.rotationDeg,
        };
        return;
      }

      // Clicked empty canvas in Setup mode -> drag to draw a new bone!
      const targetRig = orderedRigs[0];
      if (rigMode === 'setup' && targetRig) {
        onBeginRigDrag?.();
        const fallbackParent =
          selectedBoneId && targetRig.bones.some((b) => b.id === selectedBoneId)
            ? selectedBoneId
            : targetRig.bones.find((b) => !b.parentId)?.id || targetRig.bones[0]?.id || null;
        rigDragRef.current = {
          kind: 'creating_bone',
          rigId: targetRig.id,
          parentId: fallbackParent,
          startPt: pt,
          endPt: pt,
        };
        redrawOverlay();
      } else if (targetRig) {
        onSelectBone?.(targetRig.id, null);
      }
      return;
    }

    // Guard locked or hidden active layer for editing tools
    if (!activeLayer || activeLayer.locked || !activeLayer.visible) {
      onNotify(
        activeLayer?.locked
          ? `Layer "${activeLayer.name}" is locked.`
          : `Layer "${activeLayer?.name || ''}" is hidden.`
      );
      return;
    }

    const editPt = activeBoneXfRef.current ? invertBonePoint(pt, activeBoneXfRef.current) : pt;

    // Text stamp tool
    if (activeTool === 'text') {
      setTextInput({ x: Math.round(editPt.x), y: Math.round(editPt.y), value: '' });
      return;
    }

    // Flood fill tool
    if (activeTool === 'fill') {
      const srcCanvas = getEditableSourceCanvas();
      if (!srcCanvas) return;
      const sctx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
      const changed = floodFillCanvas(sctx, editPt.x, editPt.y, brush.color, brush.opacity, 36);
      if (changed) {
        syncActiveDisplayCanvas();
        onCommitCel(activeLayerId, srcCanvas.toDataURL('image/png'));
      }
      return;
    }

    // Select & Transform tool
    if (activeTool === 'select') {
      e.currentTarget.setPointerCapture(e.pointerId);
      if (selection) {
        // Check all 8 transform handles (corners + sides)
        const hit = hitTestTransformHandle(pt, selection, zoom);
        if (hit) {
          selectionModeRef.current = 'resizing';
          selectionHandleRef.current = hit.id;
          selectionOriginRef.current = {
            startX: pt.x,
            startY: pt.y,
            boxStart: { ...selection },
          };
          return;
        }
        // Check inside selection box -> move
        if (
          pt.x >= selection.x &&
          pt.x <= selection.x + selection.width &&
          pt.y >= selection.y &&
          pt.y <= selection.y + selection.height
        ) {
          selectionModeRef.current = 'moving';
          selectionHandleRef.current = null;
          selectionOriginRef.current = {
            startX: pt.x,
            startY: pt.y,
            boxStart: { ...selection },
          };
          return;
        }
        // Clicked outside -> commit existing selection first
        await commitSelection(selection);
      }

      selectionModeRef.current = 'creating';
      selectionOriginRef.current = { startX: pt.x, startY: pt.y };
      marqueeRectRef.current = { x: pt.x, y: pt.y, w: 0, h: 0 };
      redrawOverlay();
      return;
    }

    // Curve & Turn-Point Tracing Tool
    if (activeTool === 'curve') {
      e.currentTarget.setPointerCapture(e.pointerId);

      // While actively following the mouse in Draw mode, clicking places the next point
      // (clicking the start node closes the loop; clicking the last node pauses follow).
      if (
        isCurveFollowing &&
        curveSettings.mode === 'draw' &&
        !curveSettings.closed &&
        curveNodes.length >= 1
      ) {
        const nodeHit = hitTestCurveNode(pt, curveNodes, zoom);
        if (nodeHit && curveNodes.length >= 3 && nodeHit.id === curveNodes[0].id) {
          onChangeCurveSettings?.({ closed: true });
          onSelectCurveNode?.(nodeHit.id);
          setIsCurveFollowing(false);
          setCurveFollowPt(null);
          onNotify('Closed loop — drag points/lines to adjust, or click empty canvas to start new points.');
          return;
        }
        if (nodeHit && nodeHit.id === curveNodes[curveNodes.length - 1].id) {
          onSelectCurveNode?.(nodeHit.id);
          setIsCurveFollowing(false);
          setCurveFollowPt(null);
          lastCurvePauseTimeRef.current = Date.now();
          onNotify('Paused line — drag points/lines to curve, click Continue End to extend, or click canvas for new points.');
          return;
        }

        if (curveSettings.autoCurve !== false) {
          const { nodes: nextNodes, newNodeId } = appendAutoCurvedNode(curveNodes, pt.x, pt.y);
          onChangeCurveNodes?.(nextNodes);
          onSelectCurveNode?.(newNodeId);
          setCurveFollowPt({ x: pt.x, y: pt.y });
          curveDragRef.current = {
            kind: 'placing_node',
            nodeId: newNodeId,
            anchorPt: pt,
            moved: false,
          };
        } else {
          const newNode = makeCurveNode(pt.x, pt.y, 'corner');
          onChangeCurveNodes?.([...curveNodes, newNode]);
          onSelectCurveNode?.(newNode.id);
          setCurveFollowPt({ x: pt.x, y: pt.y });
          curveDragRef.current = {
            kind: 'placing_node',
            nodeId: newNode.id,
            anchorPt: pt,
            moved: false,
          };
        }
        return;
      }

      // 1. Check Bezier handles
      const handleHit = hitTestCurveHandle(pt, curveNodes, selectedCurveNodeId, zoom);
      if (handleHit) {
        const node = curveNodes.find((n) => n.id === handleHit.nodeId);
        if (node) {
          onSelectCurveNode?.(node.id);
          curveDragRef.current = {
            kind: 'dragging_handle',
            nodeId: node.id,
            which: handleHit.which,
            origNode: {
              ...node,
              inHandle: node.inHandle ? { ...node.inHandle } : null,
              outHandle: node.outHandle ? { ...node.outHandle } : null,
            },
            breakSymmetry: e.altKey,
          };
          return;
        }
      }

      // 2. Check existing Anchor / Turn Points
      const nodeHit = hitTestCurveNode(pt, curveNodes, zoom);
      if (nodeHit) {
        if (
          curveSettings.mode === 'draw' &&
          !curveSettings.closed &&
          curveNodes.length >= 3 &&
          nodeHit.id === curveNodes[0].id
        ) {
          onChangeCurveSettings?.({ closed: true });
          onSelectCurveNode?.(nodeHit.id);
          setIsCurveFollowing(false);
          setCurveFollowPt(null);
          onNotify('Closed curve loop — drag lines to bend or press Enter to ink.');
          return;
        }
        onSelectCurveNode?.(nodeHit.id);
        curveDragRef.current = {
          kind: 'moving_node',
          nodeId: nodeHit.id,
          startPt: pt,
          origNode: {
            ...nodeHit,
            inHandle: nodeHit.inHandle ? { ...nodeHit.inHandle } : null,
            outHandle: nodeHit.outHandle ? { ...nodeHit.outHandle } : null,
          },
          moved: false,
        };
        return;
      }

      // 3. Check existing Line / Curve Segments
      const segHit = hitTestCurveSegment(pt, curveNodes, curveSettings.closed, zoom);
      if (segHit) {
        if (curveSettings.mode === 'add-point') {
          const { nodes: splitNodes, insertedNodeId } = splitCurveSegmentAt(
            curveNodes,
            segHit.segIndex,
            segHit.t
          );
          const inserted = splitNodes.find((n) => n.id === insertedNodeId);
          onChangeCurveNodes?.(splitNodes);
          onSelectCurveNode?.(insertedNodeId);
          setHoveredCurveSegPoint(null);
          if (inserted) {
            curveDragRef.current = {
              kind: 'moving_node',
              nodeId: inserted.id,
              startPt: pt,
              origNode: {
                ...inserted,
                inHandle: inserted.inHandle ? { ...inserted.inHandle } : null,
                outHandle: inserted.outHandle ? { ...inserted.outHandle } : null,
              },
              moved: false,
            };
          }
          return;
        }

        // Direct segment bending: grab any straight or curved segment and curve it!
        curveDragRef.current = {
          kind: 'bending_segment',
          segIndex: segHit.segIndex,
          t: segHit.t,
          startPt: pt,
          baseNodes: curveNodes.map((n) => ({
            ...n,
            inHandle: n.inHandle ? { ...n.inHandle } : null,
            outHandle: n.outHandle ? { ...n.outHandle } : null,
          })),
        };
        return;
      }

      // 4. Empty space -> place Turn Point or commit finished/paused path & start a brand-new point!
      if (curveSettings.mode === 'edit' && curveNodes.length >= 2) {
        return;
      }
      if (curveSettings.mode === 'add-point' && (curveSettings.closed || curveNodes.length >= 2)) {
        return;
      }

      // After connecting a loop OR pausing an open line without connecting, clicking empty canvas
      // commits the completed path onto the cel and starts creating fresh points right away.
      if (curveSettings.closed || (!isCurveFollowing && curveNodes.length >= 2)) {
        if (curveNodes.length >= 2 && !commitCurrentCurveToCel()) {
          return;
        }
        onChangeCurveSettings?.({ closed: false });
        const freshNode = makeCurveNode(
          pt.x,
          pt.y,
          curveSettings.autoCurve !== false ? 'smooth' : 'corner'
        );
        onChangeCurveNodes?.([freshNode]);
        onSelectCurveNode?.(freshNode.id);
        if (curveSettings.mode === 'draw') {
          setIsCurveFollowing(true);
          setCurveFollowPt({ x: pt.x, y: pt.y });
        }
        curveDragRef.current = {
          kind: 'placing_node',
          nodeId: freshNode.id,
          anchorPt: pt,
          moved: false,
        };
        return;
      }

      if (curveSettings.autoCurve !== false && curveNodes.length >= 1) {
        const { nodes: nextNodes, newNodeId } = appendAutoCurvedNode(curveNodes, pt.x, pt.y);
        onChangeCurveNodes?.(nextNodes);
        onSelectCurveNode?.(newNodeId);
        if (curveSettings.mode === 'draw') {
          setIsCurveFollowing(true);
          setCurveFollowPt({ x: pt.x, y: pt.y });
        }
        curveDragRef.current = {
          kind: 'placing_node',
          nodeId: newNodeId,
          anchorPt: pt,
          moved: false,
        };
      } else {
        const newNode = makeCurveNode(
          pt.x,
          pt.y,
          curveSettings.autoCurve !== false ? 'smooth' : 'corner'
        );
        onChangeCurveNodes?.([...curveNodes, newNode]);
        onSelectCurveNode?.(newNode.id);
        if (curveSettings.mode === 'draw') {
          setIsCurveFollowing(true);
          setCurveFollowPt({ x: pt.x, y: pt.y });
        }
        curveDragRef.current = {
          kind: 'placing_node',
          nodeId: newNode.id,
          anchorPt: pt,
          moved: false,
        };
      }
      return;
    }

    // Shape tool
    if (activeTool === 'shape') {
      e.currentTarget.setPointerCapture(e.pointerId);
      shapeStartRef.current = editPt;
      isDrawingRef.current = true;
      return;
    }

    // Brush / Eraser tool
    if (activeTool === 'pen' || activeTool === 'eraser') {
      if (brush.followMouse) {
        if (!isMouseFollowDrawingRef.current) {
          isMouseFollowDrawingRef.current = true;
          setIsMouseFollowDrawing(true);
          lastPointRef.current = editPt;
          const srcCanvas = getEditableSourceCanvas();
          if (srcCanvas) {
            const sctx = srcCanvas.getContext('2d')!;
            drawBrushSegment(
              sctx,
              editPt,
              { ...editPt, x: editPt.x + 0.01 },
              brush,
              activeTool === 'eraser'
            );
            syncActiveDisplayCanvas();
          }
        } else {
          const srcCanvas = getEditableSourceCanvas();
          if (srcCanvas && lastPointRef.current) {
            const sctx = srcCanvas.getContext('2d')!;
            drawBrushSegment(
              sctx,
              lastPointRef.current,
              editPt,
              brush,
              activeTool === 'eraser'
            );
          }
          finishFollowMouseBrush();
        }
        return;
      }

      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      lastPointRef.current = editPt;
      const srcCanvas = getEditableSourceCanvas();
      if (srcCanvas) {
        const sctx = srcCanvas.getContext('2d')!;
        drawBrushSegment(
          sctx,
          editPt,
          { ...editPt, x: editPt.x + 0.01 },
          brush,
          activeTool === 'eraser'
        );
        syncActiveDisplayCanvas();
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPanningRef.current) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      onPanChange({ x: panStartRef.current.panX + dx, y: panStartRef.current.panY + dy });
      return;
    }

    const pt = toCanvasCoords(e.clientX, e.clientY, e.pressure);

    // Active Puppet Rig dragging
    if (activeTool === 'rig' && rigDragRef.current) {
      const drag = rigDragRef.current;
      if (drag.kind === 'move_root') {
        const dx = pt.x - drag.startPt.x;
        const dy = pt.y - drag.startPt.y;
        const cos = Math.cos(-drag.parentWorldAngle);
        const sin = Math.sin(-drag.parentWorldAngle);
        const localDx = dx * cos - dy * sin;
        const localDy = dx * sin + dy * cos;
        onUpdateBonePose?.(drag.rigId, {
          [drag.boneId]: {
            dx: Math.round(drag.startDx + localDx),
            dy: Math.round(drag.startDy + localDy),
          },
        });
      } else if (drag.kind === 'rotate_fk') {
        const currentAngle = Math.atan2(pt.y - drag.pivotY, pt.x - drag.pivotX);
        let deltaRad = currentAngle - drag.startPointerAngle;
        while (deltaRad > Math.PI) deltaRad -= Math.PI * 2;
        while (deltaRad < -Math.PI) deltaRad += Math.PI * 2;
        const nextRot = normalizeAngleDeg(drag.startRotDeg + (deltaRad * 180) / Math.PI);
        onUpdateBonePose?.(drag.rigId, {
          [drag.boneId]: { rotationDeg: Math.round(nextRot * 10) / 10 },
        });
      } else if (drag.kind === 'drag_ik') {
        const rig = (rigs || []).find((r) => r.id === drag.rigId);
        if (rig) {
          const poseMap = getInterpolatedRigPose(rig, frames, currentFrameIndex);
          const transforms = computeRigWorldTransforms(rig, poseMap);
          const parentXf = transforms[drag.parentBone.id];
          const childXf = transforms[drag.childBone.id];
          if (parentXf && childXf) {
            const { parentRotationDeg, childRotationDeg } = solveTwoBoneIK({
              parentBone: drag.parentBone,
              childBone: drag.childBone,
              parentXf,
              childXf,
              grandParentWorldAngleRad: drag.grandParentWorldAngle,
              targetX: pt.x,
              targetY: pt.y,
              preferredBendSign: drag.bendSign,
            });
            onUpdateBonePose?.(drag.rigId, {
              [drag.parentBone.id]: { rotationDeg: Math.round(parentRotationDeg * 10) / 10 },
              [drag.childBone.id]: { rotationDeg: Math.round(childRotationDeg * 10) / 10 },
            });
          }
        }
      } else if (drag.kind === 'edit_pivot') {
        const dx = pt.x - drag.startPt.x;
        const dy = pt.y - drag.startPt.y;
        onUpdateBoneRest?.(drag.rigId, drag.boneId, {
          pivotX: Math.round(drag.startPivotX + dx),
          pivotY: Math.round(drag.startPivotY + dy),
        });
      } else if (drag.kind === 'edit_tip') {
        const dx = pt.x - drag.pivotX;
        const dy = pt.y - drag.pivotY;
        const nextLen = Math.max(12, Math.round(Math.hypot(dx, dy)));
        const nextAng = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
        onUpdateBoneRest?.(drag.rigId, drag.boneId, {
          length: nextLen,
          restAngleDeg: nextAng,
        });
      } else if (drag.kind === 'creating_bone') {
        rigDragRef.current = { ...drag, endPt: pt };
        redrawOverlay();
      }
      return;
    }

    if (floatingMedia && mediaModeRef.current !== 'none' && mediaOriginRef.current.mediaStart) {
      const ms = mediaOriginRef.current.mediaStart;
      const dx = pt.x - mediaOriginRef.current.startX;
      const dy = pt.y - mediaOriginRef.current.startY;
      if (mediaModeRef.current === 'moving') {
        onChangeFloatingMedia({ ...ms, x: Math.round(ms.x + dx), y: Math.round(ms.y + dy) });
      } else if (mediaModeRef.current === 'resizing' && mediaHandleRef.current) {
        const keepAspect = e.shiftKey ? !lockMediaAspect : lockMediaAspect;
        const nextBox = resizeBoxFromHandle(ms, mediaHandleRef.current, dx, dy, keepAspect, 20);
        onChangeFloatingMedia({
          ...ms,
          x: Math.round(nextBox.x),
          y: Math.round(nextBox.y),
          width: Math.round(nextBox.width),
          height: Math.round(nextBox.height),
        });
      }
      return;
    }

    // Active Curve & Turn-Point Dragging
    if (activeTool === 'curve' && curveDragRef.current) {
      const drag = curveDragRef.current;
      if (drag.kind === 'placing_node') {
        const dist = Math.hypot(pt.x - drag.anchorPt.x, pt.y - drag.anchorPt.y);
        if (dist > 4 / Math.max(0.4, zoom)) {
          drag.moved = true;
          const outH = { x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 };
          const inH = {
            x: Math.round((2 * drag.anchorPt.x - pt.x) * 10) / 10,
            y: Math.round((2 * drag.anchorPt.y - pt.y) * 10) / 10,
          };
          onChangeCurveNodes?.(
            curveNodes.map((n) =>
              n.id === drag.nodeId
                ? { ...n, type: 'smooth', outHandle: outH, inHandle: inH }
                : n
            )
          );
        }
      } else if (drag.kind === 'moving_node') {
        const dx = pt.x - drag.startPt.x;
        const dy = pt.y - drag.startPt.y;
        if (Math.hypot(dx, dy) > 1.5) drag.moved = true;
        onChangeCurveNodes?.(
          curveNodes.map((n) =>
            n.id === drag.nodeId
              ? {
                  ...n,
                  x: Math.round((drag.origNode.x + dx) * 10) / 10,
                  y: Math.round((drag.origNode.y + dy) * 10) / 10,
                  inHandle: drag.origNode.inHandle
                    ? {
                        x: Math.round((drag.origNode.inHandle.x + dx) * 10) / 10,
                        y: Math.round((drag.origNode.inHandle.y + dy) * 10) / 10,
                      }
                    : null,
                  outHandle: drag.origNode.outHandle
                    ? {
                        x: Math.round((drag.origNode.outHandle.x + dx) * 10) / 10,
                        y: Math.round((drag.origNode.outHandle.y + dy) * 10) / 10,
                      }
                    : null,
                }
              : n
          )
        );
      } else if (drag.kind === 'dragging_handle') {
        const nx = Math.round(pt.x * 10) / 10;
        const ny = Math.round(pt.y * 10) / 10;
        const breakSym = drag.breakSymmetry || e.altKey;
        onChangeCurveNodes?.(
          curveNodes.map((n) => {
            if (n.id !== drag.nodeId) return n;
            const oppKey = drag.which === 'in' ? 'outHandle' : 'inHandle';
            const draggedKey = drag.which === 'in' ? 'inHandle' : 'outHandle';
            const existingOpp = drag.origNode[oppKey];
            let nextOpp = n[oppKey];
            if (!breakSym && n.type === 'smooth' && existingOpp) {
              const vx = nx - n.x;
              const vy = ny - n.y;
              const len = Math.hypot(vx, vy);
              const oppLen = Math.hypot(existingOpp.x - n.x, existingOpp.y - n.y) || len;
              if (len > 0.5) {
                nextOpp = {
                  x: Math.round((n.x - (vx / len) * oppLen) * 10) / 10,
                  y: Math.round((n.y - (vy / len) * oppLen) * 10) / 10,
                };
              }
            }
            return {
              ...n,
              type: breakSym ? 'corner' : n.type,
              [draggedKey]: { x: nx, y: ny },
              [oppKey]: nextOpp,
            };
          })
        );
      } else if (drag.kind === 'bending_segment') {
        const dx = pt.x - drag.startPt.x;
        const dy = pt.y - drag.startPt.y;
        onChangeCurveNodes?.(
          bendCurveSegment(drag.baseNodes, drag.segIndex, drag.t, dx, dy)
        );
      }
      return;
    }

    if (
      activeTool === 'trace' &&
      traceReference &&
      traceModeRef.current !== 'none' &&
      traceOriginRef.current.refStart
    ) {
      const rs = traceOriginRef.current.refStart;
      const dx = pt.x - traceOriginRef.current.startX;
      const dy = pt.y - traceOriginRef.current.startY;
      if (traceModeRef.current === 'moving') {
        onUpdateTraceReference?.({
          x: Math.round(rs.x + dx),
          y: Math.round(rs.y + dy),
        });
      } else if (traceModeRef.current === 'resizing' && traceHandleRef.current) {
        const keepAspect = !e.shiftKey;
        const nextBox = resizeBoxFromHandle(rs, traceHandleRef.current, dx, dy, keepAspect, 24);
        onUpdateTraceReference?.({
          x: Math.round(nextBox.x),
          y: Math.round(nextBox.y),
          width: Math.round(nextBox.width),
          height: Math.round(nextBox.height),
        });
      }
      return;
    }

    if (activeTool === 'select' && selectionModeRef.current !== 'none') {
      if (selectionModeRef.current === 'creating') {
        const sx = selectionOriginRef.current.startX;
        const sy = selectionOriginRef.current.startY;
        marqueeRectRef.current = {
          x: Math.min(sx, pt.x),
          y: Math.min(sy, pt.y),
          w: Math.abs(pt.x - sx),
          h: Math.abs(pt.y - sy),
        };
        redrawOverlay();
      } else if (selectionModeRef.current === 'moving' && selectionOriginRef.current.boxStart) {
        const dx = pt.x - selectionOriginRef.current.startX;
        const dy = pt.y - selectionOriginRef.current.startY;
        const bs = selectionOriginRef.current.boxStart;
        setSelection({ ...bs, x: bs.x + dx, y: bs.y + dy });
      } else if (
        selectionModeRef.current === 'resizing' &&
        selectionOriginRef.current.boxStart &&
        selectionHandleRef.current
      ) {
        const dx = pt.x - selectionOriginRef.current.startX;
        const dy = pt.y - selectionOriginRef.current.startY;
        const bs = selectionOriginRef.current.boxStart;
        const nextBox = resizeBoxFromHandle(
          bs,
          selectionHandleRef.current,
          dx,
          dy,
          e.shiftKey,
          12
        );
        setSelection({
          ...bs,
          ...nextBox,
        });
      }
      return;
    }

    // Active follow-mouse brush/eraser stroke (draws on hover without holding mouse button)
    if (
      (activeTool === 'pen' || activeTool === 'eraser') &&
      isMouseFollowDrawingRef.current &&
      lastPointRef.current &&
      !isPlaying
    ) {
      const editPt = activeBoneXfRef.current ? invertBonePoint(pt, activeBoneXfRef.current) : pt;
      const srcCanvas = getEditableSourceCanvas();
      if (srcCanvas) {
        const sctx = srcCanvas.getContext('2d')!;
        drawBrushSegment(sctx, lastPointRef.current, editPt, brush, activeTool === 'eraser');
        lastPointRef.current = editPt;
        syncActiveDisplayCanvas();
      }
      return;
    }

    // Hover cursor feedback over 8 transform handles or Rig bones when idle
    if (!isDrawingRef.current) {
      let nextCursor: string | null = null;
      let nextHoverBone: string | null = null;
      if (activeTool === 'rig' && rigs && rigs.length > 0 && !isPlaying) {
        for (const rig of rigs) {
          if (!rig.visible) continue;
          const poseMap = getInterpolatedRigPose(rig, frames, currentFrameIndex);
          const transforms = computeRigWorldTransforms(rig, poseMap);
          const hit = hitTestRigBones(pt, rig, transforms, zoom, rigMode);
          if (hit) {
            nextCursor = hit.cursor;
            nextHoverBone = hit.boneId;
            break;
          }
        }
      } else if (floatingMedia && !isPlaying) {
        const hit = hitTestTransformHandle(pt, floatingMedia, zoom);
        if (hit) {
          nextCursor = hit.cursor;
        } else if (
          pt.x >= floatingMedia.x &&
          pt.x <= floatingMedia.x + floatingMedia.width &&
          pt.y >= floatingMedia.y &&
          pt.y <= floatingMedia.y + floatingMedia.height
        ) {
          nextCursor = 'move';
        }
      } else if (
        activeTool === 'trace' &&
        traceReference &&
        traceReference.visible &&
        !traceReference.locked &&
        !isPlaying
      ) {
        const hit = hitTestTransformHandle(pt, traceReference, zoom);
        if (hit) {
          nextCursor = hit.cursor;
        } else if (
          pt.x >= traceReference.x &&
          pt.x <= traceReference.x + traceReference.width &&
          pt.y >= traceReference.y &&
          pt.y <= traceReference.y + traceReference.height
        ) {
          nextCursor = 'move';
        }
      } else if (activeTool === 'curve' && !isPlaying) {
        const isFollowingDraw =
          isCurveFollowing &&
          curveSettings.mode === 'draw' &&
          !curveSettings.closed &&
          curveNodes.length >= 1;

        if (isFollowingDraw) {
          setCurveFollowPt({ x: pt.x, y: pt.y });
        } else if (curveFollowPt) {
          setCurveFollowPt(null);
        }

        const handleHit = !isFollowingDraw
          ? hitTestCurveHandle(pt, curveNodes, selectedCurveNodeId, zoom)
          : null;
        const nodeHit = !handleHit ? hitTestCurveNode(pt, curveNodes, zoom) : null;
        const segHit =
          !isFollowingDraw && !handleHit && !nodeHit
            ? hitTestCurveSegment(pt, curveNodes, curveSettings.closed, zoom)
            : null;
        const nextHoverNode = nodeHit ? nodeHit.id : null;
        const nextCloseTarget = Boolean(
          curveSettings.mode === 'draw' &&
            !curveSettings.closed &&
            curveNodes.length >= 3 &&
            nodeHit &&
            nodeHit.id === curveNodes[0].id
        );
        const nextSegPt =
          segHit && curveSettings.mode === 'add-point' ? segHit.point : null;

        if (isFollowingDraw) {
          nextCursor = nextCloseTarget ? 'pointer' : 'crosshair';
        } else if (handleHit || nodeHit) {
          nextCursor = 'grab';
        } else if (segHit) {
          nextCursor = curveSettings.mode === 'add-point' ? 'copy' : 'grab';
        } else {
          nextCursor = curveSettings.mode === 'edit' ? 'default' : 'crosshair';
        }

        if (nextHoverNode !== hoveredCurveNodeId) setHoveredCurveNodeId(nextHoverNode);
        if (nextCloseTarget !== hoverCloseCurveLoop) setHoverCloseCurveLoop(nextCloseTarget);
        setHoveredCurveSegPoint(nextSegPt);
      } else if (activeTool === 'select' && selection && !isPlaying) {
        const hit = hitTestTransformHandle(pt, selection, zoom);
        if (hit) {
          nextCursor = hit.cursor;
        } else if (
          pt.x >= selection.x &&
          pt.x <= selection.x + selection.width &&
          pt.y >= selection.y &&
          pt.y <= selection.y + selection.height
        ) {
          nextCursor = 'move';
        }
      }
      if (nextCursor !== hoverCursor) {
        setHoverCursor(nextCursor);
      }
      if (nextHoverBone !== hoveredBoneId) {
        setHoveredBoneId(nextHoverBone);
      }
      return;
    }

    const editPt = activeBoneXfRef.current ? invertBonePoint(pt, activeBoneXfRef.current) : pt;

    if (activeTool === 'shape' && shapeStartRef.current) {
      redrawOverlay(editPt);
      return;
    }

    if ((activeTool === 'pen' || activeTool === 'eraser') && lastPointRef.current) {
      const srcCanvas = getEditableSourceCanvas();
      if (srcCanvas) {
        const sctx = srcCanvas.getContext('2d')!;
        drawBrushSegment(sctx, lastPointRef.current, editPt, brush, activeTool === 'eraser');
        lastPointRef.current = editPt;
        syncActiveDisplayCanvas();
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPanningRef.current) {
      isPanningRef.current = false;
      return;
    }

    if (rigDragRef.current) {
      const drag = rigDragRef.current;
      rigDragRef.current = null;
      if (drag.kind === 'creating_bone') {
        const dx = drag.endPt.x - drag.startPt.x;
        const dy = drag.endPt.y - drag.startPt.y;
        const len = Math.hypot(dx, dy);
        if (len >= 14) {
          const rig = (rigs || []).find((r) => r.id === drag.rigId);
          const count = rig ? rig.bones.length + 1 : 1;
          onCreateBone?.(drag.rigId, {
            name: `Bone ${count}`,
            parentId: drag.parentId,
            pivotX: Math.round(drag.startPt.x),
            pivotY: Math.round(drag.startPt.y),
            length: Math.round(len),
            restAngleDeg: Math.round((Math.atan2(dy, dx) * 180) / Math.PI),
            color: '#38BDF8',
          });
        }
        redrawOverlay();
      }
      return;
    }

    if (mediaModeRef.current !== 'none') {
      mediaModeRef.current = 'none';
      mediaHandleRef.current = null;
      return;
    }

    if (traceModeRef.current !== 'none') {
      traceModeRef.current = 'none';
      traceHandleRef.current = null;
      return;
    }

    if (curveDragRef.current) {
      curveDragRef.current = null;
      return;
    }

    const pt = toCanvasCoords(e.clientX, e.clientY, e.pressure);
    const editPt = activeBoneXfRef.current ? invertBonePoint(pt, activeBoneXfRef.current) : pt;

    if (activeTool === 'select' && selectionModeRef.current !== 'none') {
      const mode = selectionModeRef.current;
      selectionModeRef.current = 'none';
      selectionHandleRef.current = null;
      if (mode === 'creating' && marqueeRectRef.current) {
        const r = marqueeRectRef.current;
        marqueeRectRef.current = null;
        const rx = Math.max(0, Math.floor(r.x));
        const ry = Math.max(0, Math.floor(r.y));
        const rw = Math.min(width - rx, Math.ceil(r.w));
        const rh = Math.min(height - ry, Math.ceil(r.h));

        const srcCanvas = getEditableSourceCanvas();
        if (rw >= 6 && rh >= 6 && srcCanvas) {
          const sctx = srcCanvas.getContext('2d')!;
          const crop = document.createElement('canvas');
          crop.width = rw;
          crop.height = rh;
          crop.getContext('2d')!.drawImage(srcCanvas, rx, ry, rw, rh, 0, 0, rw, rh);
          sctx.clearRect(rx, ry, rw, rh);
          syncActiveDisplayCanvas();
          onCommitCel(activeLayerId, srcCanvas.toDataURL('image/png'));
          setSelection({
            x: rx,
            y: ry,
            width: rw,
            height: rh,
            imageDataUrl: crop.toDataURL('image/png'),
          });
        } else {
          redrawOverlay();
        }
      }
      return;
    }

    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    if (activeTool === 'shape' && shapeStartRef.current) {
      const srcCanvas = getEditableSourceCanvas();
      if (srcCanvas) {
        const sctx = srcCanvas.getContext('2d')!;
        drawShapeOnCtx(sctx, shapeStartRef.current, editPt, shape, brush.color, brush.opacity);
        shapeStartRef.current = null;
        syncActiveDisplayCanvas();
        redrawOverlay();
        onCommitCel(activeLayerId, srcCanvas.toDataURL('image/png'));
      }
      return;
    }

    if ((activeTool === 'pen' || activeTool === 'eraser')) {
      lastPointRef.current = null;
      const srcCanvas = getEditableSourceCanvas();
      if (srcCanvas) {
        onCommitCel(activeLayerId, srcCanvas.toDataURL('image/png'));
      }
    }
  };

  const handleStageDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isPlaying || activeTool !== 'curve' || floatingMedia) return;
    if (Date.now() - lastCurvePauseTimeRef.current < 450) {
      return;
    }
    if (isCurveFollowing && curveNodes.length >= 2) {
      setIsCurveFollowing(false);
      setCurveFollowPt(null);
      return;
    }
    const pt = toCanvasCoords(e.clientX, e.clientY, 0.5);
    const nodeHit = hitTestCurveNode(pt, curveNodes, zoom);
    if (nodeHit) {
      const toggled = toggleCurveNodeCornerSmooth(
        curveNodes,
        nodeHit.id,
        curveSettings.closed
      );
      onChangeCurveNodes?.(toggled);
      onSelectCurveNode?.(nodeHit.id);
      const updated = toggled.find((n) => n.id === nodeHit.id);
      onNotify(
        updated?.type === 'smooth'
          ? 'Switched point to Smooth Curve'
          : 'Switched point to Sharp Turn Point'
      );
      return;
    }
    const segHit = hitTestCurveSegment(pt, curveNodes, curveSettings.closed, zoom);
    if (segHit) {
      const { nodes: splitNodes, insertedNodeId } = splitCurveSegmentAt(
        curveNodes,
        segHit.segIndex,
        segHit.t
      );
      onChangeCurveNodes?.(splitNodes);
      onSelectCurveNode?.(insertedNodeId);
      onNotify('Added Turn Point on line — drag it or bend segments!');
    }
  };

  const handleStageContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeTool === 'curve' && isCurveFollowing) {
      e.preventDefault();
      setIsCurveFollowing(false);
      setCurveFollowPt(null);
      onNotify('Paused line — drag points/lines to curve, click Continue End to extend, or click canvas for new points.');
      return;
    }
    if ((activeTool === 'pen' || activeTool === 'eraser') && isMouseFollowDrawingRef.current) {
      e.preventDefault();
      finishFollowMouseBrush();
      onNotify('Finished follow-mouse stroke.');
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      const next = Math.max(0.2, Math.min(4, +(zoom * factor).toFixed(2)));
      onZoomChange(next);
    }
  };

  const handleStampText = () => {
    const srcCanvas = getEditableSourceCanvas();
    if (!textInput || !textInput.value.trim() || !srcCanvas) {
      setTextInput(null);
      return;
    }
    const sctx = srcCanvas.getContext('2d')!;
    const fontSize = Math.max(18, Math.round(brush.size * 2.2));
    const stampFont =
      getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() ||
      '"Plus Jakarta Sans", sans-serif';
    sctx.save();
    sctx.globalAlpha = brush.opacity;
    sctx.fillStyle = brush.color;
    sctx.font = `700 ${fontSize}px ${stampFont}`;
    sctx.textBaseline = 'middle';
    sctx.fillText(textInput.value, textInput.x, textInput.y);
    sctx.restore();
    syncActiveDisplayCanvas();
    onCommitCel(activeLayerId, srcCanvas.toDataURL('image/png'));
    setTextInput(null);
  };

  const cursorClass =
    activeTool === 'pan' || spacePressedRef.current
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'eyedropper' || activeTool === 'fill'
      ? 'cursor-crosshair'
      : activeTool === 'text'
      ? 'cursor-text'
      : 'cursor-crosshair';

  const activeRig =
    (rigs || []).find((r) => r.id === activeRigId) || (rigs && rigs[0]) || null;
  const activeRigPose = activeRig
    ? getInterpolatedRigPose(activeRig, frames, currentFrameIndex)
    : {};
  const selectedBone = activeRig?.bones.find((b) => b.id === selectedBoneId) || null;
  const selectedBonePose = selectedBone
    ? activeRigPose[selectedBone.id] || IDENTITY_BONE_POSE
    : null;
  const currentFrameKeyed =
    activeRig && currentFrame ? frameHasRigKeyframe([activeRig], currentFrame.id) : false;

  const hasContextualBar =
    !isPlaying &&
    (Boolean(floatingMedia) ||
      Boolean(selection) ||
      Boolean(textInput) ||
      activeTool === 'trace' ||
      activeTool === 'curve' ||
      activeTool === 'rig' ||
      ((activeTool === 'pen' || activeTool === 'eraser') && Boolean(brush.followMouse)));

  return (
    <div className="flex-1 min-w-0 min-h-0 h-full flex flex-col bg-[var(--cd-bg)] select-none overflow-hidden">
      {/* Docked Contextual Action Bar (never overlaps the drawing stage) */}
      {hasContextualBar && (
        <div className="bg-[var(--cd-surface)] border-b border-[var(--cd-border)] px-3 py-1.5 flex flex-wrap items-center justify-center gap-1.5 shrink-0 z-20">
          {floatingMedia && (
            <>
              <span className="text-[11px] font-semibold text-[var(--cd-text)] px-1 truncate max-w-36">
                {floatingMedia.name}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-[var(--cd-bg)] text-[10px] font-mono tabular-nums text-[var(--cd-secondary)]">
                {floatingMedia.frames.length > 1
                  ? `${floatingMedia.frames.length}f · `
                  : ''}
                {Math.round(floatingMedia.width)}×{Math.round(floatingMedia.height)}
              </span>

              <button
                type="button"
                onClick={() => setLockMediaAspect((v) => !v)}
                title={
                  lockMediaAspect
                    ? 'Corner Aspect Locked (edges resize freely)'
                    : 'Free Corner Resize'
                }
                className={`px-2 py-1 rounded border text-[11px] font-medium flex items-center gap-1 transition-colors ${
                  lockMediaAspect
                    ? 'bg-[var(--cd-secondary)]/15 border-[var(--cd-secondary)]/45 text-[var(--cd-secondary)]'
                    : 'bg-[var(--cd-bg)] border-[var(--cd-border)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                }`}
              >
                {lockMediaAspect ? (
                  <Lock className="w-3 h-3" />
                ) : (
                  <Unlock className="w-3 h-3" />
                )}
                <span>Ratio</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChangeFloatingMedia({ ...floatingMedia, flipX: !floatingMedia.flipX })
                }
                title="Flip Horizontal"
                className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)]"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeFloatingMedia({ ...floatingMedia, flipY: !floatingMedia.flipY })
                }
                title="Flip Vertical"
                className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)]"
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const scaleFit = Math.min(
                    width / Math.max(1, floatingMedia.naturalWidth),
                    height / Math.max(1, floatingMedia.naturalHeight)
                  );
                  const nw = Math.round(floatingMedia.naturalWidth * scaleFit);
                  const nh = Math.round(floatingMedia.naturalHeight * scaleFit);
                  onChangeFloatingMedia({
                    ...floatingMedia,
                    width: nw,
                    height: nh,
                    x: Math.round((width - nw) / 2),
                    y: Math.round((height - nh) / 2),
                  });
                }}
                title="Fit to Stage"
                className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)]"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() =>
                  onChangeFloatingMedia({
                    ...floatingMedia,
                    targetLayerMode: floatingMedia.targetLayerMode === 'new' ? 'active' : 'new',
                  })
                }
                title="Switch target layer"
                className="px-2 py-1 rounded bg-[var(--cd-bg)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)] hover:border-[var(--cd-border-strong)]"
              >
                {floatingMedia.targetLayerMode === 'new' ? 'New Layer' : 'Active Layer'}
              </button>

              {floatingMedia.frames.length > 1 && frames.length > 1 && (
                <label className="flex items-center gap-1 px-1.5 py-1 rounded bg-[var(--cd-bg)] text-[11px] text-[var(--cd-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={floatingMedia.loopToTimelineEnd}
                    onChange={(e) =>
                      onChangeFloatingMedia({
                        ...floatingMedia,
                        loopToTimelineEnd: e.target.checked,
                      })
                    }
                    className="accent-[var(--cd-secondary)]"
                  />
                  <span>Loop</span>
                </label>
              )}

              {floatingMedia.frames.length === 1 && onSetFloatingAsTrace && (
                <button
                  type="button"
                  onClick={() => onSetFloatingAsTrace(floatingMedia)}
                  title="Use this image as a non-exporting Tracing Reference Sheet to draw/mimic over"
                  className="px-2 py-1 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)] flex items-center gap-1 whitespace-nowrap"
                >
                  <ScanLine className="w-3 h-3 text-[#F59E0B]" />
                  <span>Trace Ref</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onChangeFloatingMedia(null)}
                title="Cancel Placement"
                className="p-1.5 rounded hover:bg-[#F43F5E]/20 text-[#F43F5E]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onApplyFloatingMedia(floatingMedia)}
                className="px-2.5 py-1 rounded bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold flex items-center gap-1"
              >
                <Check className="w-3 h-3" />
                <span>{floatingMedia.frames.length > 1 ? 'Apply Animation' : 'Apply'}</span>
              </button>
            </>
          )}

          {selection && !floatingMedia && (
            <>
              <span className="text-[11px] font-medium text-[var(--cd-text-muted)] px-1.5">
                Selection
              </span>
              <button
                type="button"
                onClick={() => setSelection({ ...selection, flipX: !selection.flipX })}
                title="Flip Horizontal"
                className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)]"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelection({ ...selection, flipY: !selection.flipY })}
                title="Flip Vertical"
                className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)]"
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  await commitSelection(selection);
                  setSelection({
                    ...selection,
                    x: selection.x + 24,
                    y: selection.y + 24,
                  });
                }}
                title="Stamp & Duplicate"
                className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)]"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelection(null)}
                title="Delete Selection"
                className="p-1.5 rounded hover:bg-[#F43F5E]/20 text-[#F43F5E]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => commitSelection(selection)}
                className="ml-1 px-2.5 py-1 rounded bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold flex items-center gap-1"
              >
                <Check className="w-3 h-3" />
                <span>Apply</span>
              </button>
            </>
          )}

          {textInput && !floatingMedia && !selection && (
            <>
              <input
                type="text"
                autoFocus
                value={textInput.value}
                onChange={(e) => setTextInput({ ...textInput, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleStampText();
                  if (e.key === 'Escape') setTextInput(null);
                }}
                placeholder="Type text & press Enter..."
                className="bg-[var(--cd-bg)] border border-[var(--cd-border-strong)] rounded px-2.5 py-1 text-xs text-[var(--cd-text)] w-52"
              />
              <button
                type="button"
                onClick={handleStampText}
                className="px-2.5 py-1 rounded bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold"
              >
                Stamp
              </button>
              <button
                type="button"
                onClick={() => setTextInput(null)}
                className="px-2 py-1 rounded bg-[var(--cd-surface-alt)] text-[var(--cd-text-muted)] text-xs"
              >
                Cancel
              </button>
            </>
          )}

          {activeTool === 'trace' && !floatingMedia && !selection && !textInput && (
            <>
              <ScanLine className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
              {!traceReference ? (
                <>
                  <span className="text-xs text-[var(--cd-text-muted)] mr-1">
                    No tracing image loaded:
                  </span>
                  <button
                    type="button"
                    onClick={() => stageTraceInputRef.current?.click()}
                    className="px-2.5 py-1 rounded bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Upload Image to Trace</span>
                  </button>
                </>
              ) : (
                <>
                  <span className="text-xs font-semibold text-[var(--cd-text)] truncate max-w-36">
                    {traceReference.name}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTraceReference?.({ visible: !traceReference.visible })
                    }
                    title={traceReference.visible ? 'Hide Tracing Sheet' : 'Show Tracing Sheet'}
                    className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)]"
                  >
                    {traceReference.visible ? (
                      <Eye className="w-3.5 h-3.5 text-[var(--cd-secondary)]" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-[var(--cd-text-muted)]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTraceReference?.({ locked: !traceReference.locked })
                    }
                    title={traceReference.locked ? 'Unlock to Resize/Move' : 'Lock Position for Drawing'}
                    className={`px-2 py-1 rounded border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap ${
                      traceReference.locked
                        ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#D97706]'
                        : 'bg-[var(--cd-surface-alt)] border-[var(--cd-border)] text-[var(--cd-text)]'
                    }`}
                  >
                    {traceReference.locked ? (
                      <Lock className="w-3 h-3" />
                    ) : (
                      <Unlock className="w-3 h-3" />
                    )}
                    <span>{traceReference.locked ? 'Locked' : 'Adjusting'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTraceReference?.({ flipX: !traceReference.flipX })
                    }
                    title="Flip Reference Horizontal"
                    className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)]"
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const scaleFit = Math.min(
                        width / Math.max(1, traceReference.naturalWidth),
                        height / Math.max(1, traceReference.naturalHeight)
                      );
                      const nw = Math.round(traceReference.naturalWidth * scaleFit);
                      const nh = Math.round(traceReference.naturalHeight * scaleFit);
                      onUpdateTraceReference?.({
                        width: nw,
                        height: nh,
                        x: Math.round((width - nw) / 2),
                        y: Math.round((height - nh) / 2),
                      });
                    }}
                    title="Fit Reference to Stage"
                    className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)]"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex items-center gap-0.5 bg-[var(--cd-bg)] p-0.5 rounded-md border border-[var(--cd-border)]">
                    {(
                      [
                        { id: 'original', label: 'Color' },
                        { id: 'blue', label: 'Blue' },
                        { id: 'edges', label: 'Edges' },
                      ] as { id: TraceTintMode; label: string }[]
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onUpdateTraceReference?.({ tint: t.id })}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                          traceReference.tint === t.id
                            ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] font-semibold'
                            : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={isTracingImage}
                    onClick={() =>
                      onAutoTraceReference?.({
                        mode: 'ink-lines',
                        sensitivity: 55,
                        lineWeight: 1,
                        targetLayerMode: 'new',
                      })
                    }
                    className="px-2.5 py-1 rounded bg-[var(--cd-secondary)] hover:opacity-90 disabled:opacity-50 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>{isTracingImage ? 'Tracing...' : 'Auto-Trace Lines'}</span>
                  </button>
                  {onSelectCurveTool && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateTraceReference?.({ visible: true, locked: true });
                        onSelectCurveTool();
                      }}
                      title="Lock reference and trace with curved lines & turn points (C)"
                      className="px-2.5 py-1 rounded bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                    >
                      <Spline className="w-3 h-3" />
                      <span>Curve Trace (C)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onClearTraceReference?.()}
                    title="Clear Tracing Reference"
                    className="p-1.5 rounded hover:bg-[#F43F5E]/20 text-[#F43F5E]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </>
          )}

          {activeTool === 'curve' && !floatingMedia && !selection && !textInput && (
            <>
              <Spline className="w-3.5 h-3.5 text-[var(--cd-accent)] shrink-0" />
              <div className="flex items-center gap-0.5 bg-[var(--cd-bg)] p-0.5 rounded-md border border-[var(--cd-border)]">
                {(
                  [
                    { id: 'draw', label: 'Draw / Bend' },
                    { id: 'add-point', label: '+ Turn Point' },
                    { id: 'edit', label: 'Edit Handles' },
                  ] as { id: CurvePathSettings['mode']; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeCurveSettings?.({ mode: m.id })}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                      curveSettings.mode === m.id
                        ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] font-semibold'
                        : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <span className="font-mono text-[11px] text-[var(--cd-text-muted)] tabular-nums px-1">
                {curveNodes.length} pts
              </span>

              {curveNodes.length > 0 && (
                <>
                  {selectedCurveNodeId && (
                    <button
                      type="button"
                      onClick={() => onToggleCurveNodeType?.()}
                      title="Toggle Selected Point between Sharp Turn Point and Smooth Curve"
                      className="px-2 py-1 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)] flex items-center gap-1 whitespace-nowrap"
                    >
                      <CornerUpRight className="w-3 h-3 text-[#38BDF8]" />
                      <span>
                        {curveNodes.find((n) => n.id === selectedCurveNodeId)?.type === 'corner'
                          ? 'Curve Pt'
                          : 'Turn Pt'}
                      </span>
                    </button>
                  )}
                  {curveNodes.length >= 3 && (
                    <button
                      type="button"
                      onClick={() => onSmoothAllCurveNodes?.()}
                      title="Convert turn points into flowing curves"
                      className="px-2 py-1 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)] whitespace-nowrap"
                    >
                      Smooth All
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onChangeCurveSettings?.({ closed: !curveSettings.closed })
                    }
                    className={`px-2 py-1 rounded border text-[11px] font-medium whitespace-nowrap ${
                      curveSettings.closed
                        ? 'bg-[var(--cd-secondary)]/15 border-[var(--cd-secondary)]/50 text-[var(--cd-secondary)]'
                        : 'bg-[var(--cd-surface-alt)] border-[var(--cd-border)] text-[var(--cd-text)]'
                    }`}
                  >
                    {curveSettings.closed ? 'Closed' : 'Close Loop'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSelectedCurveNode?.()}
                    title="Remove Selected or Last Point (Backspace)"
                    className="px-2 py-1 rounded bg-[var(--cd-bg)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] flex items-center gap-1 whitespace-nowrap"
                  >
                    <Minus className="w-3 h-3" />
                    <span>Point</span>
                  </button>
                </>
              )}

              {traceReference && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTraceReference?.({ visible: !traceReference.visible })
                  }
                  title={traceReference.visible ? 'Peek Without Trace Sheet' : 'Show Trace Sheet'}
                  className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)]"
                >
                  {traceReference.visible ? (
                    <Eye className="w-3.5 h-3.5 text-[var(--cd-secondary)]" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-[var(--cd-text-muted)]" />
                  )}
                </button>
              )}

              {curveNodes.length > 0 && curveSettings.mode === 'draw' && !curveSettings.closed && (
                <button
                  type="button"
                  onClick={() => {
                    if (isCurveFollowing) {
                      setIsCurveFollowing(false);
                      setCurveFollowPt(null);
                    } else {
                      setIsCurveFollowing(true);
                    }
                  }}
                  title={
                    isCurveFollowing
                      ? 'Pause mouse-follow so you can adjust points or start a new line'
                      : 'Continue placing connected points from the last point'
                  }
                  className={`px-2 py-1 rounded border text-[11px] font-medium whitespace-nowrap ${
                    isCurveFollowing
                      ? 'bg-[#38BDF8]/15 border-[#38BDF8]/50 text-[#38BDF8]'
                      : 'bg-[var(--cd-surface-alt)] border-[var(--cd-border)] text-[var(--cd-text)]'
                  }`}
                >
                  {isCurveFollowing ? 'Pause Follow' : 'Continue End'}
                </button>
              )}

              {curveNodes.length > 0 && (
                <button
                  type="button"
                  onClick={() => onClearCurve?.()}
                  title="Discard Curve Path (Esc)"
                  className="p-1.5 rounded hover:bg-[#F43F5E]/20 text-[#F43F5E]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}

              {curveNodes.length >= 2 && (
                <button
                  type="button"
                  onClick={commitCurveNow}
                  title="Ink this path onto the layer and start a new line (Enter)"
                  className="px-2.5 py-1 rounded bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                >
                  <Check className="w-3 h-3" />
                  <span>Done / New (Enter)</span>
                </button>
              )}
            </>
          )}

          {(activeTool === 'pen' || activeTool === 'eraser') &&
            brush.followMouse &&
            !floatingMedia &&
            !selection &&
            !textInput && (
              <>
                <span className="text-xs font-medium text-[var(--cd-text)] whitespace-nowrap">
                  {isMouseFollowDrawing
                    ? 'Following mouse — move freely and click down to stop'
                    : 'Follow Mouse active — click canvas to start drawing, click down again to stop'}
                </span>
                {isMouseFollowDrawing && (
                  <button
                    type="button"
                    onClick={finishFollowMouseBrush}
                    className="ml-1 px-2.5 py-1 rounded bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Check className="w-3 h-3" />
                    <span>Finish Stroke</span>
                  </button>
                )}
              </>
            )}

          {activeTool === 'rig' && !floatingMedia && !selection && !textInput && (
            <>
              <Bone className="w-3.5 h-3.5 text-[var(--cd-accent)] shrink-0" />
              {!activeRig ? (
                <>
                  <span className="text-xs text-[var(--cd-text-muted)] mr-1">
                    No puppet rig yet:
                  </span>
                  <button
                    type="button"
                    onClick={() => onSpawnPuppet?.('character')}
                    className="px-2.5 py-1 rounded bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold whitespace-nowrap"
                  >
                    + Studio Character
                  </button>
                  <button
                    type="button"
                    onClick={() => onSpawnPuppet?.('mecha')}
                    className="px-2.5 py-1 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-xs font-medium text-[var(--cd-text)] whitespace-nowrap"
                  >
                    + Articulated Bot
                  </button>
                  <button
                    type="button"
                    onClick={() => onSpawnPuppet?.('blank')}
                    className="px-2.5 py-1 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-xs font-medium text-[var(--cd-text-muted)] whitespace-nowrap"
                  >
                    + Blank Rig
                  </button>
                </>
              ) : (
                <>
                  <span className="text-xs font-semibold text-[var(--cd-text)] truncate max-w-36">
                    {selectedBone ? selectedBone.name : activeRig.name}
                  </span>
                  {selectedBonePose && (
                    <span className="font-mono text-[11px] text-[var(--cd-secondary)] tabular-nums px-1.5">
                      {selectedBonePose.rotationDeg >= 0 ? '+' : ''}
                      {Math.round(selectedBonePose.rotationDeg)}°
                    </span>
                  )}

                  <div className="flex items-center gap-0.5 bg-[var(--cd-bg)] p-0.5 rounded-md border border-[var(--cd-border)]">
                    {(
                      [
                        { id: 'pose', label: 'FK' },
                        { id: 'ik', label: 'IK' },
                        { id: 'setup', label: 'Edit Bones' },
                      ] as { id: RigInteractionMode; label: string }[]
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onChangeRigMode?.(m.id)}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                          rigMode === m.id
                            ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] font-semibold'
                            : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleRigKeyframe?.(activeRig.id)}
                    title="Set or Clear Puppet Keyframe on this page (K)"
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap border ${
                      currentFrameKeyed
                        ? 'bg-[#F59E0B]/20 border-[#F59E0B]/60 text-[#F59E0B]'
                        : 'bg-[var(--cd-surface-alt)] border-[var(--cd-border)] text-[var(--cd-text)] hover:bg-[var(--cd-surface-hover)]'
                    }`}
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>{currentFrameKeyed ? 'Keyed (K)' : 'Key Pose (K)'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onResetRigPose?.(activeRig.id)}
                    title="Reset Puppet to Rest Pose"
                    className="px-2 py-1 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)] flex items-center gap-1 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* Main Stage Viewport */}
      <div
        ref={viewportRef}
        data-canvas-viewport="true"
        onWheel={handleWheel}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            if (!isDragOver) setIsDragOver(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsDragOver(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            onDropMediaFiles(e.dataTransfer.files);
          }
        }}
        className="relative flex-1 min-w-0 min-h-0 flex items-center justify-center overflow-hidden"
      >
        {/* Atmospheric studio workbench texture */}
        {workbenchTexture !== 'clean' && (
          <div
            className={`absolute inset-0 pointer-events-none ${
              workbenchTexture === 'grid' ? 'workbench-grid opacity-80' : 'workbench-dots opacity-80'
            }`}
          />
        )}

        {/* Drag & Drop File Overlay */}
        {isDragOver && (
          <div className="absolute inset-4 z-40 rounded-2xl border-2 border-dashed border-[var(--cd-accent)] bg-[var(--cd-bg)]/85 flex items-center justify-center pointer-events-none">
            <div className="px-5 py-3 rounded-xl bg-[var(--cd-surface)] border border-[var(--cd-border-strong)] text-xs font-semibold text-[var(--cd-text)] shadow-2xl">
              Drop Image, GIF, or Animated Sticker onto Stage
            </div>
          </div>
        )}

        {/* Scaled & Panned Artboard Container */}
        <div
          className="relative shrink-0 book-page-stack border border-[var(--cd-border-strong)] overflow-hidden"
          style={{
            width,
            height,
            minWidth: width,
            minHeight: height,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          {/* Background paper or checkerboard */}
          <div
            className={`absolute inset-0 ${backgroundColor === 'transparent' ? 'checkerboard-bg' : ''}`}
            style={backgroundColor !== 'transparent' ? { backgroundColor } : undefined}
          />

          {/* Trace Reference Sheet (Underlay mode when aboveArtwork is false) */}
          <canvas
            ref={traceCanvasRef}
            width={width}
            height={height}
            className={`absolute inset-0 w-full h-full pointer-events-none ${
              traceReference?.aboveArtwork ? 'z-20' : 'z-0'
            }`}
          />

          {/* Onion Skin Underlay */}
          <canvas
            ref={onionCanvasRef}
            width={width}
            height={height}
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
          />

          {/* Lower Layers */}
          <canvas
            ref={lowerCanvasRef}
            width={width}
            height={height}
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
          />

          {/* Active Layer Canvas */}
          <canvas
            ref={activeCanvasRef}
            width={width}
            height={height}
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
            style={{
              opacity: activeLayer?.visible ? activeLayer.opacity : 0,
              mixBlendMode:
                activeLayer?.blendMode === 'multiply'
                  ? 'multiply'
                  : activeLayer?.blendMode === 'screen'
                  ? 'screen'
                  : 'normal',
            }}
          />

          {/* Upper Layers */}
          <canvas
            ref={upperCanvasRef}
            width={width}
            height={height}
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
          />

          {/* Interactive Overlay & Pointer Receiver */}
          <canvas
            ref={overlayCanvasRef}
            width={width}
            height={height}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={handleStageDoubleClick}
            onContextMenu={handleStageContextMenu}
            onPointerLeave={() => {
              if (hoverCursor) setHoverCursor(null);
              if (curveFollowPt) setCurveFollowPt(null);
            }}
            style={hoverCursor ? { cursor: hoverCursor } : undefined}
            className={`absolute inset-0 w-full h-full touch-none z-30 ${cursorClass}`}
          />
        </div>
      </div>

      <input
        ref={stageTraceInputRef}
        type="file"
        accept="image/*,.png,.jpg,.jpeg,.webp,.svg,.gif"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadTraceFiles?.(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Docked Stage Status Footer (never overlaps canvas or Timeline) */}
      <div className="h-7 px-3 bg-[var(--cd-surface)] border-t border-[var(--cd-border)] flex items-center justify-between gap-3 text-[11px] shrink-0">
        <div className="flex items-center gap-2 font-mono text-[var(--cd-text-muted)] tabular-nums truncate">
          <span className="text-[var(--cd-accent)] font-semibold">
            Page {currentFrameIndex + 1}/{frames.length}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-[var(--cd-text)] font-medium">
            {width}×{height}px
          </span>
          <span aria-hidden="true">·</span>
          <span>{Math.round(zoom * 100)}%</span>
          {activeLayer && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[var(--cd-text-muted)] font-sans truncate">
                {activeLayer.name}
              </span>
            </>
          )}
        </div>
        <div className="hidden md:block text-[10px] text-[var(--cd-text-faint)] truncate">
          {floatingMedia
            ? 'Drag inside to move · Drag any side or corner handle to resize · Shift toggles ratio · Click Apply'
            : activeTool === 'curve'
            ? 'Click to drop points (follows mouse) · Click start to close or right-click to pause · Click empty canvas to start new points'
            : (activeTool === 'pen' || activeTool === 'eraser') && brush.followMouse
            ? 'Click once to start drawing · Move mouse freely without holding · Click down again to stop'
            : activeTool === 'trace'
            ? 'Drag or resize reference sheet · Lock & switch to Brush (B) or Curve (C) · Or click Auto-Trace Lines'
            : activeTool === 'rig'
            ? 'Drag bones to rotate (FK) · Switch to IK to pull limbs · Press K to keyframe · Scroll to zoom'
            : 'Scroll to zoom · Hold Space + drag to pan · Drop images/GIFs onto stage'}
        </div>
      </div>
    </div>
  );
};
