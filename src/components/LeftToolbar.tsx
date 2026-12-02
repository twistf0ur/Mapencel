import React, { useRef, useState } from 'react';
import {
  Bone,
  BoxSelect,
  Check,
  Circle,
  CornerUpRight,
  Eraser,
  Hand,
  ImagePlus,
  Lock,
  Minus,
  PaintBucket,
  PenTool,
  Pipette,
  Plus,
  RotateCcw,
  ScanLine,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Spline,
  Square,
  Trash2,
  Type,
  Unlock,
  Upload,
  Wand2,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  AutoTraceMode,
  BrushPreset,
  BrushSettings,
  CurvePathSettings,
  CurveToolMode,
  RigInteractionMode,
  ShapeKind,
  ShapeSettings,
  ToolType,
  TraceReference,
  TraceTintMode,
} from '../types/animation';
import { BUILTIN_ANIMATED_STICKERS, ImportedMediaAsset } from '../utils/mediaImporter';
import { PuppetTemplateId } from '../utils/puppetTemplates';

interface LeftToolbarProps {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  brush: BrushSettings;
  onChangeBrush: (next: Partial<BrushSettings>) => void;
  shape: ShapeSettings;
  onChangeShape: (next: Partial<ShapeSettings>) => void;
  recentColors: string[];
  uploadedMedia: ImportedMediaAsset[];
  onUploadMediaFiles: (files: FileList) => void;
  onPlaceMediaAsset: (asset: ImportedMediaAsset) => void;
  onInsertBuiltinSticker: (stickerId: string) => void;
  isImportingMedia?: boolean;
  hasRig?: boolean;
  rigMode?: RigInteractionMode;
  onChangeRigMode?: (mode: RigInteractionMode) => void;
  onSpawnPuppet?: (template: PuppetTemplateId) => void;
  onResetRigPose?: () => void;
  onOpenRigInspector?: () => void;
  traceReference?: TraceReference | null;
  onUploadTraceFiles?: (files: FileList) => void;
  onUseMediaAsTrace?: (asset: ImportedMediaAsset) => void;
  onUpdateTraceReference?: (patch: Partial<TraceReference>) => void;
  onAutoTraceReference?: (opts: {
    mode: AutoTraceMode;
    sensitivity: number;
    lineWeight: number;
    targetLayerMode: 'new' | 'active';
  }) => void;
  onClearTraceReference?: () => void;
  isTracingImage?: boolean;
  curveSettings?: CurvePathSettings;
  onChangeCurveSettings?: (patch: Partial<CurvePathSettings>) => void;
  curveNodeCount?: number;
  selectedCurveNodeType?: 'corner' | 'smooth' | null;
  onToggleCurveNodeType?: () => void;
  onSmoothAllCurveNodes?: () => void;
  onDeleteSelectedCurveNode?: () => void;
  onCommitCurve?: () => void;
  onClearCurve?: () => void;
  compact?: boolean;
  side?: 'left' | 'right';
}

const STUDIO_SWATCHES = [
  '#1E293B',
  '#FFFFFF',
  '#FF5A36',
  '#F59E0B',
  '#10B981',
  '#38BDF8',
  '#6366F1',
  '#EC4899',
];

const TOOL_GROUPS: {
  group: string;
  items: {
    id: ToolType;
    label: string;
    shortcut: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}[] = [
  {
    group: 'Draw',
    items: [
      { id: 'pen', label: 'Brush', shortcut: 'B', icon: PenTool },
      { id: 'curve', label: 'Curve & Turn Points', shortcut: 'C', icon: Spline },
      { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: Eraser },
      { id: 'fill', label: 'Bucket Fill', shortcut: 'F', icon: PaintBucket },
    ],
  },
  {
    group: 'Create',
    items: [
      { id: 'shape', label: 'Shapes', shortcut: 'U', icon: Shapes },
      { id: 'text', label: 'Text Stamp', shortcut: 'T', icon: Type },
      { id: 'media', label: 'Images, GIFs & Stickers', shortcut: 'M', icon: ImagePlus },
      { id: 'trace', label: 'Trace & Mimic Image', shortcut: 'L', icon: ScanLine },
      { id: 'rig', label: 'Puppet & Rig', shortcut: 'R', icon: Bone },
    ],
  },
  {
    group: 'Navigate',
    items: [
      { id: 'select', label: 'Select & Transform', shortcut: 'S', icon: BoxSelect },
      { id: 'eyedropper', label: 'Eyedropper', shortcut: 'I', icon: Pipette },
      { id: 'pan', label: 'Pan Stage', shortcut: 'H', icon: Hand },
    ],
  },
];

const BRUSH_PRESETS: { id: BrushPreset; label: string }[] = [
  { id: 'ink', label: 'Ink' },
  { id: 'pencil', label: 'Pencil' },
  { id: 'marker', label: 'Marker' },
  { id: 'spray', label: 'Spray' },
];

const SHAPE_KINDS: { id: ShapeKind; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'line', label: 'Line', icon: Minus },
  { id: 'rect', label: 'Rectangle', icon: Square },
  { id: 'ellipse', label: 'Ellipse', icon: Circle },
];

export const LeftToolbar: React.FC<LeftToolbarProps> = ({
  activeTool,
  onSelectTool,
  brush,
  onChangeBrush,
  shape,
  onChangeShape,
  recentColors,
  uploadedMedia,
  onUploadMediaFiles,
  onPlaceMediaAsset,
  onInsertBuiltinSticker,
  isImportingMedia = false,
  hasRig = false,
  rigMode = 'pose',
  onChangeRigMode,
  onSpawnPuppet,
  onResetRigPose,
  onOpenRigInspector,
  traceReference = null,
  onUploadTraceFiles,
  onUseMediaAsTrace,
  onUpdateTraceReference,
  onAutoTraceReference,
  onClearTraceReference,
  isTracingImage = false,
  curveSettings = { mode: 'draw', strokeWidth: 4, closed: false, fillClosed: false },
  onChangeCurveSettings,
  curveNodeCount = 0,
  selectedCurveNodeType = null,
  onToggleCurveNodeType,
  onSmoothAllCurveNodes,
  onDeleteSelectedCurveNode,
  onCommitCurve,
  onClearCurve,
  compact = false,
  side = 'left',
}) => {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [autoTraceMode, setAutoTraceMode] = useState<AutoTraceMode>('ink-lines');
  const [traceSensitivity, setTraceSensitivity] = useState<number>(55);
  const [traceLineWeight, setTraceLineWeight] = useState<number>(1);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const traceInputRef = useRef<HTMLInputElement>(null);

  const showBrushOptions = activeTool === 'pen' || activeTool === 'eraser';
  const showCurveOptions = activeTool === 'curve';
  const showShapeOptions = activeTool === 'shape';
  const showMediaOptions = activeTool === 'media';
  const showTraceOptions = activeTool === 'trace';
  const showRigOptions = activeTool === 'rig';

  const settingsContent = (
    <div className="flex flex-col gap-4">
      {showBrushOptions && (
        <>
          <div>
            <div className="text-[11px] font-semibold text-[var(--cd-text-muted)] mb-2">
              {activeTool === 'eraser' ? 'Eraser Settings' : 'Brush Preset'}
            </div>
            {activeTool === 'pen' && (
              <div className="grid grid-cols-2 gap-1">
                {BRUSH_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangeBrush({ preset: preset.id })}
                    className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors border ${
                      brush.preset === preset.id
                        ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] border-[var(--cd-accent)]'
                        : 'bg-[var(--cd-surface-alt)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] border-transparent'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-[var(--cd-text-muted)] font-medium">Size</span>
              <span className="font-mono text-[var(--cd-text)] tabular-nums">{brush.size}px</span>
            </div>
            <input
              type="range"
              min={1}
              max={80}
              value={brush.size}
              onChange={(e) => onChangeBrush({ size: Number(e.target.value) })}
              className="w-full studio-slider"
            />
            <div className="mt-2.5 h-10 rounded-md bg-[var(--cd-bg)] border border-[var(--cd-border)] flex items-center justify-center">
              <div
                className="rounded-full transition-all"
                style={{
                  width: Math.min(34, Math.max(3, brush.size)),
                  height: Math.min(34, Math.max(3, brush.size)),
                  backgroundColor: activeTool === 'eraser' ? 'var(--cd-text-muted)' : brush.color,
                  opacity: brush.opacity,
                }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-[var(--cd-text-muted)] font-medium">Opacity</span>
              <span className="font-mono text-[var(--cd-text)] tabular-nums">
                {Math.round(brush.opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={Math.round(brush.opacity * 100)}
              onChange={(e) => onChangeBrush({ opacity: Number(e.target.value) / 100 })}
              className="w-full studio-slider"
            />
          </div>

          <div>
            <div className="text-[11px] font-semibold text-[var(--cd-text-muted)] mb-1.5">
              Stroke Input
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => onChangeBrush({ followMouse: false })}
                className={`py-1.5 px-1.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                  !brush.followMouse
                    ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] border-[var(--cd-accent)]'
                    : 'bg-[var(--cd-surface-alt)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] border-transparent'
                }`}
              >
                Hold Drag
              </button>
              <button
                type="button"
                onClick={() => onChangeBrush({ followMouse: true })}
                className={`py-1.5 px-1.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                  brush.followMouse
                    ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] border-[var(--cd-accent)]'
                    : 'bg-[var(--cd-surface-alt)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] border-transparent'
                }`}
              >
                Follow Mouse
              </button>
            </div>
            {brush.followMouse && (
              <p className="mt-1.5 text-[10px] text-[var(--cd-text-faint)] leading-relaxed">
                Click once to start drawing, move mouse to trace, click down again to stop.
              </p>
            )}
          </div>
        </>
      )}

      {showCurveOptions && (
        <div className="space-y-3.5">
          <div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--cd-text-muted)] mb-2">
              <span>Curve &amp; Turn Points</span>
              <span className="font-mono text-[10px] text-[var(--cd-text-faint)] tabular-nums">
                {curveNodeCount} pts
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1">
              {(
                [
                  { id: 'draw', label: 'Draw & Bend Line' },
                  { id: 'add-point', label: '+ Add Turn Point' },
                  { id: 'edit', label: 'Edit Curve Handles' },
                ] as { id: CurveToolMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeCurveSettings?.({ mode: m.id })}
                  className={`px-2 py-1.5 rounded-md text-[11px] font-medium text-left transition-colors border flex items-center gap-1.5 whitespace-nowrap ${
                    curveSettings.mode === m.id
                      ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] border-[var(--cd-accent)]'
                      : 'bg-[var(--cd-surface-alt)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] border-transparent'
                  }`}
                >
                  {m.id === 'add-point' ? (
                    <Plus className="w-3 h-3 shrink-0 text-[#10B981]" />
                  ) : m.id === 'edit' ? (
                    <CornerUpRight className="w-3 h-3 shrink-0 text-[#38BDF8]" />
                  ) : (
                    <Spline className="w-3 h-3 shrink-0 text-[var(--cd-accent)]" />
                  )}
                  <span className="truncate">{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-[var(--cd-text-muted)] font-medium">Line Width</span>
              <span className="font-mono text-[var(--cd-text)] tabular-nums">
                {curveSettings.strokeWidth}px
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={36}
              value={curveSettings.strokeWidth}
              onChange={(e) =>
                onChangeCurveSettings?.({ strokeWidth: Number(e.target.value) })
              }
              className="w-full studio-slider"
            />
          </div>

          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => onChangeCurveSettings?.({ autoCurve: true })}
              className={`py-1.5 px-1.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                curveSettings.autoCurve !== false
                  ? 'bg-[var(--cd-surface-hover)] border-[var(--cd-accent)] text-[var(--cd-text)]'
                  : 'bg-[var(--cd-surface-alt)] border-transparent text-[var(--cd-text-muted)]'
              }`}
            >
              Auto-Curve
            </button>
            <button
              type="button"
              onClick={() => onChangeCurveSettings?.({ autoCurve: false })}
              className={`py-1.5 px-1.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                curveSettings.autoCurve === false
                  ? 'bg-[var(--cd-surface-hover)] border-[var(--cd-accent)] text-[var(--cd-text)]'
                  : 'bg-[var(--cd-surface-alt)] border-transparent text-[var(--cd-text-muted)]'
              }`}
            >
              Straight Turns
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() =>
                onChangeCurveSettings?.({ closed: !curveSettings.closed })
              }
              className={`py-1.5 px-2 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                curveSettings.closed
                  ? 'bg-[var(--cd-secondary)]/15 border-[var(--cd-secondary)]/50 text-[var(--cd-secondary)]'
                  : 'bg-[var(--cd-surface-alt)] border-[var(--cd-border)] text-[var(--cd-text)]'
              }`}
            >
              {curveSettings.closed ? 'Closed' : 'Open Line'}
            </button>
            <button
              type="button"
              disabled={!curveSettings.closed}
              onClick={() =>
                onChangeCurveSettings?.({ fillClosed: !curveSettings.fillClosed })
              }
              className={`py-1.5 px-2 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
                curveSettings.fillClosed && curveSettings.closed
                  ? 'bg-[var(--cd-accent)]/15 border-[var(--cd-accent)]/50 text-[var(--cd-accent)]'
                  : 'bg-[var(--cd-surface-alt)] border-[var(--cd-border)] text-[var(--cd-text)]'
              }`}
            >
              Fill Inside
            </button>
          </div>

          {curveNodeCount > 0 && (
            <div className="pt-2.5 border-t border-[var(--cd-border)] space-y-1.5">
              {selectedCurveNodeType && (
                <button
                  type="button"
                  onClick={() => onToggleCurveNodeType?.()}
                  className="w-full py-1.5 px-2 rounded-md bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)] flex items-center justify-center gap-1"
                >
                  <CornerUpRight className="w-3 h-3 text-[#38BDF8]" />
                  <span>
                    {selectedCurveNodeType === 'corner'
                      ? 'Make Smooth Curve'
                      : 'Make Sharp Turn'}
                  </span>
                </button>
              )}
              {curveNodeCount >= 3 && (
                <button
                  type="button"
                  onClick={() => onSmoothAllCurveNodes?.()}
                  className="w-full py-1.5 px-2 rounded-md bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)]"
                >
                  Smooth All Curves
                </button>
              )}
              <button
                type="button"
                onClick={() => onDeleteSelectedCurveNode?.()}
                className="w-full py-1.5 px-2 rounded-md bg-[var(--cd-bg)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] flex items-center justify-center gap-1"
              >
                <Minus className="w-3 h-3" />
                <span>Remove Point</span>
              </button>

              {curveNodeCount >= 2 && (
                <button
                  type="button"
                  onClick={() => onCommitCurve?.()}
                  className="w-full py-2 px-2 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold flex items-center justify-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Done / New Line (Enter)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onClearCurve?.()}
                className="w-full py-1 px-2 rounded-md hover:bg-[#F43F5E]/15 text-[11px] font-medium text-[#F43F5E]"
              >
                Discard Path
              </button>
            </div>
          )}

          <p className="text-[10px] text-[var(--cd-text-faint)] leading-relaxed bg-[var(--cd-surface-alt)] p-2 rounded-lg border border-[var(--cd-border)]">
            Click to start, move mouse so the curve follows your cursor, and click down to add turn points. Click the start point to close or right-click to pause—then click empty canvas anytime to start new points.
          </p>
        </div>
      )}

      {showShapeOptions && (
        <>
          <div>
            <div className="text-[11px] font-semibold text-[var(--cd-text-muted)] mb-2">
              Shape Tool
            </div>
            <div className="grid grid-cols-3 gap-1">
              {SHAPE_KINDS.map((kind) => {
                const Icon = kind.icon;
                return (
                  <button
                    key={kind.id}
                    type="button"
                    onClick={() => onChangeShape({ kind: kind.id })}
                    title={kind.label}
                    className={`py-2 rounded-md flex items-center justify-center transition-colors border ${
                      shape.kind === kind.id
                        ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-accent)] border-[var(--cd-accent)]/60'
                        : 'bg-[var(--cd-surface-alt)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          {shape.kind !== 'line' && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--cd-text-muted)] font-medium">Fill Mode</span>
              <button
                type="button"
                onClick={() => onChangeShape({ filled: !shape.filled })}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors border ${
                  shape.filled
                    ? 'bg-[var(--cd-accent)]/15 text-[var(--cd-accent)] border-[var(--cd-accent)]/45'
                    : 'bg-[var(--cd-surface-alt)] text-[var(--cd-text)] border-[var(--cd-border)]'
                }`}
              >
                {shape.filled ? 'Filled' : 'Outline'}
              </button>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-[var(--cd-text-muted)] font-medium">Stroke</span>
              <span className="font-mono text-[var(--cd-text)] tabular-nums">
                {shape.strokeWidth}px
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={40}
              value={shape.strokeWidth}
              onChange={(e) => onChangeShape({ strokeWidth: Number(e.target.value) })}
              className="w-full studio-slider"
            />
          </div>
        </>
      )}

      {showMediaOptions && (
        <div className="space-y-3.5">
          <div>
            <div className="text-[11px] font-semibold text-[var(--cd-text-muted)] mb-2">
              Images, GIFs & Stickers
            </div>
            <input
              ref={mediaInputRef}
              type="file"
              accept="image/*,.gif,.webp,.apng,.svg,.avif"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onUploadMediaFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={isImportingMedia}
              onClick={() => mediaInputRef.current?.click()}
              className="w-full py-2.5 px-2.5 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] disabled:opacity-60 text-[var(--cd-accent-text)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>{isImportingMedia ? 'Decoding...' : 'Upload Media'}</span>
            </button>
            <p className="mt-1.5 text-[10px] text-[var(--cd-text-faint)] leading-relaxed">
              PNG, JPG, SVG, Animated GIF & WebP stickers. Or drag & drop files right onto the stage.
            </p>
          </div>

          {uploadedMedia.length > 0 && (
            <div className="pt-2.5 border-t border-[var(--cd-border)]">
              <div className="text-[11px] font-semibold text-[var(--cd-text-muted)] mb-2">
                Uploaded ({uploadedMedia.length})
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {uploadedMedia.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onPlaceMediaAsset(item)}
                    title={`Place "${item.name}" (${item.frames.length} frame${item.frames.length > 1 ? 's' : ''})`}
                    className="group relative aspect-square rounded-lg bg-[var(--cd-bg)] border border-[var(--cd-border)] hover:border-[var(--cd-accent)] overflow-hidden p-1 transition-colors"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.name}
                      className="w-full h-full object-contain"
                    />
                    <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/75 text-[9px] font-mono text-white">
                      {item.frames.length > 1 ? `${item.frames.length}f` : 'IMG'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2.5 border-t border-[var(--cd-border)]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--cd-text-muted)] mb-2">
              <Sparkles className="w-3 h-3 text-[var(--cd-accent)]" />
              <span>Animated Stickers</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {BUILTIN_ANIMATED_STICKERS.map((sticker) => (
                <button
                  key={sticker.id}
                  type="button"
                  onClick={() => onInsertBuiltinSticker(sticker.id)}
                  className="px-2 py-2 rounded-lg bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] hover:border-[var(--cd-accent)] text-left transition-colors"
                >
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: sticker.accent }}
                    />
                    <span className="text-[9px] font-mono text-[var(--cd-text-faint)]">
                      {sticker.frameCount}f
                    </span>
                  </div>
                  <div className="text-[11px] font-medium text-[var(--cd-text)] truncate">
                    {sticker.label}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showRigOptions && (
        <div className="space-y-3.5">
          <div>
            <div className="text-[11px] font-semibold text-[var(--cd-text-muted)] mb-2">
              Puppet Mode
            </div>
            <div className="grid grid-cols-1 gap-1">
              {(
                [
                  { id: 'pose', label: 'FK Rotate / Move' },
                  { id: 'ik', label: 'IK Limb Pull' },
                  { id: 'setup', label: 'Edit & Draw Bones' },
                ] as { id: RigInteractionMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeRigMode?.(m.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium text-left transition-colors border ${
                    rigMode === m.id
                      ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] border-[var(--cd-accent)]'
                      : 'bg-[var(--cd-surface-alt)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] border-transparent'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {!hasRig && onSpawnPuppet && (
            <div className="pt-2.5 border-t border-[var(--cd-border)] space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--cd-text-muted)]">
                Quick Spawn Puppet
              </div>
              <button
                type="button"
                onClick={() => onSpawnPuppet('character')}
                className="w-full py-2 px-2.5 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold transition-colors"
              >
                Studio Character
              </button>
              <button
                type="button"
                onClick={() => onSpawnPuppet('mecha')}
                className="w-full py-1.5 px-2.5 rounded-lg bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[var(--cd-text)] text-xs font-medium transition-colors"
              >
                Articulated Bot
              </button>
              <button
                type="button"
                onClick={() => onSpawnPuppet('blank')}
                className="w-full py-1.5 px-2.5 rounded-lg bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] text-xs font-medium transition-colors"
              >
                Custom Blank Rig
              </button>
            </div>
          )}

          {hasRig && (
            <div className="pt-2.5 border-t border-[var(--cd-border)] space-y-1.5">
              {onResetRigPose && (
                <button
                  type="button"
                  onClick={onResetRigPose}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-xs font-medium text-[var(--cd-text)] flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Rest Pose</span>
                </button>
              )}
              {onOpenRigInspector && (
                <button
                  type="button"
                  onClick={onOpenRigInspector}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-[var(--cd-bg)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-secondary)]"
                >
                  Open Rig Panel
                </button>
              )}
            </div>
          )}

          <p className="text-[10px] text-[var(--cd-text-faint)] leading-relaxed bg-[var(--cd-surface-alt)] p-2 rounded-lg border border-[var(--cd-border)]">
            {rigMode === 'pose' &&
              'Drag any bone to rotate it, or drag the root ring to move the whole puppet. Poses tween smoothly across pages.'}
            {rigMode === 'ik' &&
              'Drag any limb diamond handle to bend arms or legs automatically with 2-bone Inverse Kinematics.'}
            {rigMode === 'setup' &&
              'Drag joints to move pivots, drag tips to resize bones, or drag empty space to draw a child bone.'}
          </p>
        </div>
      )}

      {showTraceOptions && (
        <div className="space-y-3.5">
          <div>
            <div className="text-[11px] font-semibold text-[var(--cd-text-muted)] mb-2">
              Image Tracing &amp; Mimic
            </div>
            <input
              ref={traceInputRef}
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
            <button
              type="button"
              onClick={() => traceInputRef.current?.click()}
              className="w-full py-2 px-2.5 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>{traceReference ? 'Swap Reference' : 'Upload to Trace'}</span>
            </button>
          </div>

          {!traceReference && uploadedMedia.length > 0 && onUseMediaAsTrace && (
            <div className="pt-2 border-t border-[var(--cd-border)]">
              <div className="text-[11px] font-medium text-[var(--cd-text-muted)] mb-1.5">
                Use Uploaded Media
              </div>
              <div className="grid grid-cols-3 gap-1">
                {uploadedMedia.slice(0, 6).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUseMediaAsTrace(item)}
                    title={`Trace "${item.name}"`}
                    className="aspect-square rounded bg-[var(--cd-bg)] border border-[var(--cd-border)] hover:border-[var(--cd-accent)] p-0.5 overflow-hidden"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.name}
                      className="w-full h-full object-contain"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          {traceReference && (
            <>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTraceReference?.({ visible: !traceReference.visible })
                  }
                  className={`py-1.5 px-2 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors ${
                    traceReference.visible
                      ? 'bg-[var(--cd-secondary)]/15 border-[var(--cd-secondary)]/50 text-[var(--cd-secondary)]'
                      : 'bg-[var(--cd-surface-alt)] border-[var(--cd-border)] text-[var(--cd-text-muted)]'
                  }`}
                >
                  {traceReference.visible ? (
                    <Eye className="w-3 h-3" />
                  ) : (
                    <EyeOff className="w-3 h-3" />
                  )}
                  <span>{traceReference.visible ? 'Shown' : 'Hidden'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTraceReference?.({ locked: !traceReference.locked })
                  }
                  className={`py-1.5 px-2 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors ${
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
                  <span>{traceReference.locked ? 'Locked' : 'Adjust'}</span>
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-[var(--cd-text-muted)] font-medium">Sheet Opacity</span>
                  <span className="font-mono text-[var(--cd-text)] tabular-nums">
                    {Math.round(traceReference.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={95}
                  value={Math.round(traceReference.opacity * 100)}
                  onChange={(e) =>
                    onUpdateTraceReference?.({ opacity: Number(e.target.value) / 100 })
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div>
                <div className="text-[11px] font-medium text-[var(--cd-text-muted)] mb-1.5">
                  Tracing Tint
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'original', label: 'Original' },
                      { id: 'blue', label: 'Blue Line' },
                      { id: 'charcoal', label: 'Charcoal' },
                      { id: 'edges', label: 'Edge Guide' },
                    ] as { id: TraceTintMode; label: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onUpdateTraceReference?.({ tint: t.id })}
                      className={`py-1 px-1.5 rounded text-[11px] font-medium transition-colors border ${
                        traceReference.tint === t.id
                          ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] border-[var(--cd-accent)]'
                          : 'bg-[var(--cd-surface-alt)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] border-transparent'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => onUpdateTraceReference?.({ aboveArtwork: false })}
                  className={`py-1 rounded text-[10px] font-medium border ${
                    !traceReference.aboveArtwork
                      ? 'bg-[var(--cd-surface-hover)] border-[var(--cd-accent)] text-[var(--cd-text)]'
                      : 'bg-[var(--cd-surface-alt)] border-transparent text-[var(--cd-text-muted)]'
                  }`}
                >
                  Under Art
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateTraceReference?.({ aboveArtwork: true })}
                  className={`py-1 rounded text-[10px] font-medium border ${
                    traceReference.aboveArtwork
                      ? 'bg-[var(--cd-surface-hover)] border-[var(--cd-accent)] text-[var(--cd-text)]'
                      : 'bg-[var(--cd-surface-alt)] border-transparent text-[var(--cd-text-muted)]'
                  }`}
                >
                  Over Vellum
                </button>
              </div>

              {/* Auto-Trace to Cel Layer */}
              <div className="pt-2.5 border-t border-[var(--cd-border)] space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--cd-text)]">
                  <Wand2 className="w-3.5 h-3.5 text-[var(--cd-accent)]" />
                  <span>Auto-Trace (Mimic)</span>
                </div>

                <div className="grid grid-cols-1 gap-1">
                  {(
                    [
                      { id: 'ink-lines', label: 'Clean Ink Lines' },
                      { id: 'manga-bw', label: 'Sketch + Shadows' },
                      { id: 'cel-posterize', label: 'Flat Cel Posterize' },
                    ] as { id: AutoTraceMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setAutoTraceMode(m.id)}
                      className={`px-2 py-1 rounded text-[11px] font-medium text-left border transition-colors ${
                        autoTraceMode === m.id
                          ? 'bg-[var(--cd-surface-hover)] border-[var(--cd-accent)] text-[var(--cd-text)]'
                          : 'bg-[var(--cd-surface-alt)] border-transparent text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-[var(--cd-text-muted)]">Detail</span>
                    <span className="font-mono text-[var(--cd-text)] tabular-nums">
                      {traceSensitivity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={90}
                    value={traceSensitivity}
                    onChange={(e) => setTraceSensitivity(Number(e.target.value))}
                    className="w-full studio-slider"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-[var(--cd-text-muted)]">Line Weight</span>
                    <span className="font-mono text-[var(--cd-text)] tabular-nums">
                      {traceLineWeight}px
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[1, 2, 3].map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setTraceLineWeight(w)}
                        className={`py-1 rounded text-[11px] font-mono border ${
                          traceLineWeight === w
                            ? 'bg-[var(--cd-surface-hover)] border-[var(--cd-accent)] text-[var(--cd-text)] font-semibold'
                            : 'bg-[var(--cd-bg)] border-[var(--cd-border)] text-[var(--cd-text-muted)]'
                        }`}
                      >
                        {w}px
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isTracingImage}
                  onClick={() =>
                    onAutoTraceReference?.({
                      mode: autoTraceMode,
                      sensitivity: traceSensitivity,
                      lineWeight: traceLineWeight,
                      targetLayerMode: 'new',
                    })
                  }
                  className="w-full py-2 px-2 rounded-lg bg-[var(--cd-secondary)] hover:opacity-90 disabled:opacity-50 text-white text-xs font-semibold transition-opacity"
                >
                  {isTracingImage ? 'Tracing...' : 'Trace to New Layer'}
                </button>
                <button
                  type="button"
                  disabled={isTracingImage}
                  onClick={() =>
                    onAutoTraceReference?.({
                      mode: autoTraceMode,
                      sensitivity: traceSensitivity,
                      lineWeight: traceLineWeight,
                      targetLayerMode: 'active',
                    })
                  }
                  className="w-full py-1.5 px-2 rounded-lg bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] disabled:opacity-50 border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)]"
                >
                  Stamp Active Layer
                </button>
              </div>

              <div className="pt-2.5 border-t border-[var(--cd-border)] space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateTraceReference?.({ visible: true, locked: true });
                    onSelectTool('curve');
                  }}
                  className="w-full py-1.5 px-2 rounded-lg bg-[var(--cd-accent)]/15 hover:bg-[var(--cd-accent)]/25 border border-[var(--cd-accent)]/45 text-[11px] font-semibold text-[var(--cd-text)] flex items-center justify-center gap-1.5"
                >
                  <Spline className="w-3 h-3 text-[var(--cd-accent)]" />
                  <span>Curve &amp; Turn Trace (C)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateTraceReference?.({ visible: true, locked: true });
                    onSelectTool('pen');
                  }}
                  className="w-full py-1.5 px-2 rounded-lg bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)] flex items-center justify-center gap-1.5"
                >
                  <PenTool className="w-3 h-3 text-[var(--cd-accent)]" />
                  <span>Hand-Trace with Brush (B)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onClearTraceReference?.()}
                  className="w-full py-1.5 px-2 rounded-lg hover:bg-[#F43F5E]/15 text-[11px] font-medium text-[#F43F5E] flex items-center justify-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear Reference</span>
                </button>
              </div>
            </>
          )}

          {!traceReference && (
            <p className="text-[10px] text-[var(--cd-text-faint)] leading-relaxed bg-[var(--cd-surface-alt)] p-2 rounded-lg border border-[var(--cd-border)]">
              Place any photo or character sketch under your light-table paper to trace it by hand (Brush or Curve Turn Points), or run Auto-Trace automatically.
            </p>
          )}
        </div>
      )}

      {!showBrushOptions && !showCurveOptions && !showShapeOptions && !showMediaOptions && !showRigOptions && !showTraceOptions && (
        <div className="text-xs text-[var(--cd-text-muted)] leading-relaxed bg-[var(--cd-surface-alt)] p-2.5 rounded-lg border border-[var(--cd-border)]">
          {activeTool === 'fill' && 'Click inside any enclosed region on the active layer to fill with color.'}
          {activeTool === 'select' &&
            'Drag a box around artwork to move, resize, flip, or delete it.'}
          {activeTool === 'text' && 'Click anywhere on the canvas to type and stamp text onto the active layer.'}
          {activeTool === 'eyedropper' && 'Click any pixel on the stage to sample its color.'}
          {activeTool === 'pan' && 'Drag the canvas to pan around the stage. Scroll wheel to zoom.'}
        </div>
      )}

      {/* Color Palette Section */}
      {!showMediaOptions && !showRigOptions && !showTraceOptions && (
        <div className="pt-3 border-t border-[var(--cd-border)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-[var(--cd-text-muted)]">Palette</span>
            <span className="font-mono text-[10px] text-[var(--cd-text-faint)] uppercase">
              {brush.color}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {STUDIO_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => onChangeBrush({ color: swatch })}
                title={swatch}
                className={`h-7 rounded-md border transition-transform hover:scale-105 ${
                  brush.color.toLowerCase() === swatch.toLowerCase()
                    ? 'border-[var(--cd-accent)] ring-1 ring-[var(--cd-accent)]'
                    : 'border-[var(--cd-border-strong)]'
                }`}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>

          {recentColors.length > 0 && (
            <div className="mt-3">
              <div className="text-[11px] text-[var(--cd-text-faint)] mb-1.5">Recent</div>
              <div className="flex flex-wrap gap-1.5">
                {recentColors.slice(0, 8).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChangeBrush({ color: c })}
                    title={c}
                    className="w-5 h-5 rounded border border-[var(--cd-border-strong)] hover:scale-110 transition-transform"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const rail = (
    <div
      className={`w-12 bg-[var(--cd-surface)] flex flex-col items-center py-2 gap-1 overflow-y-auto overflow-x-hidden shrink-0 ${
        side === 'left' ? 'border-r border-[var(--cd-border)]' : 'border-l border-[var(--cd-border)]'
      }`}
    >
      {TOOL_GROUPS.map((grp, grpIdx) => (
        <React.Fragment key={grp.group}>
          {grpIdx > 0 && <div className="w-6 h-px bg-[var(--cd-border)] my-0.5 shrink-0" />}
          {grp.items.map((tool) => {
            const Icon = tool.icon;
            const isActive = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  onSelectTool(tool.id);
                  if (compact && (tool.id === 'media' || tool.id === 'trace')) {
                    setPopoverOpen(true);
                  }
                }}
                title={`${tool.label} (${tool.shortcut})`}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                  isActive
                    ? 'bg-[var(--cd-accent)] text-[var(--cd-accent-text)]'
                    : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] hover:bg-[var(--cd-surface-hover)]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </React.Fragment>
      ))}

      {compact && (
        <>
          <div className="w-6 h-px bg-[var(--cd-border)] my-0.5 shrink-0" />
          <button
            type="button"
            onClick={() => setPopoverOpen((o) => !o)}
            title="Tool & Brush Settings"
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0 border ${
              popoverOpen
                ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-accent)] border-[var(--cd-accent)]/60'
                : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] hover:bg-[var(--cd-surface-hover)] border-transparent'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </>
      )}

      {/* Active Color Swatch Indicator at Bottom of Rail */}
      <div className="mt-auto pt-2.5 border-t border-[var(--cd-border)] flex flex-col items-center shrink-0">
        <label
          title="Pick Color"
          className="relative w-7 h-7 rounded-lg border-2 border-[var(--cd-border-strong)] cursor-pointer overflow-hidden shadow-inner block"
          style={{ backgroundColor: brush.color }}
        >
          <input
            type="color"
            value={brush.color}
            onChange={(e) => onChangeBrush({ color: e.target.value })}
            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
            aria-label="Brush color picker"
          />
        </label>
      </div>
    </div>
  );

  const drawer =
    !compact || popoverOpen ? (
      <div
        className={`w-44 bg-[var(--cd-surface)] p-3 overflow-y-auto shrink-0 ${
          side === 'left' ? 'border-r border-[var(--cd-border)]' : 'border-l border-[var(--cd-border)]'
        }`}
      >
        {settingsContent}
      </div>
    ) : null;

  return (
    <aside className="relative flex h-full shrink-0 select-none z-10">
      {side === 'left' ? (
        <>
          {rail}
          {drawer}
        </>
      ) : (
        <>
          {drawer}
          {rail}
        </>
      )}
    </aside>
  );
};
