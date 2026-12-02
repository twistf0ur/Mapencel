export type ToolType =
  | 'pen'
  | 'eraser'
  | 'fill'
  | 'select'
  | 'shape'
  | 'text'
  | 'media'
  | 'trace'
  | 'curve'
  | 'rig'
  | 'eyedropper'
  | 'pan';

export type CurveToolMode = 'draw' | 'add-point' | 'edit';

export interface CurvePoint {
  x: number;
  y: number;
}

export interface CurveNode {
  id: string;
  x: number;
  y: number;
  inHandle: CurvePoint | null;
  outHandle: CurvePoint | null;
  type: 'corner' | 'smooth';
}

export interface CurvePathSettings {
  mode: CurveToolMode;
  strokeWidth: number;
  closed: boolean;
  fillClosed: boolean;
  autoCurve?: boolean;
}

export type TraceTintMode = 'original' | 'blue' | 'charcoal' | 'edges';
export type AutoTraceMode = 'ink-lines' | 'manga-bw' | 'cel-posterize';

export interface TraceReference {
  id: string;
  name: string;
  imageDataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number; // 0.1..0.95
  visible: boolean;
  locked: boolean;
  aboveArtwork: boolean;
  tint: TraceTintMode;
  flipX?: boolean;
  flipY?: boolean;
}

export type RigInteractionMode = 'pose' | 'ik' | 'setup';

export type RigEasingMode = 'smooth' | 'linear' | 'step';

export interface PuppetBone {
  id: string;
  name: string;
  parentId: string | null;
  /** Rest-pose pivot point in stage pixels */
  pivotX: number;
  pivotY: number;
  /** Visual bone length from pivot to tip in stage pixels */
  length: number;
  /** Rest-pose orientation from pivot to tip in degrees */
  restAngleDeg: number;
  /** Optional Layer ID bound to this bone */
  layerId?: string;
  /** Joint accent color for editor visualization */
  color?: string;
}

export interface BonePose {
  dx: number;
  dy: number;
  rotationDeg: number;
  scale?: number;
}

export interface PuppetRig {
  id: string;
  name: string;
  visible: boolean;
  easing?: RigEasingMode;
  bones: PuppetBone[];
  /** Map of frameId -> (boneId -> BonePose) */
  keyframes: Record<string, Record<string, BonePose>>;
}

export type WorkspaceLayout = 'studio' | 'mirrored' | 'storyboard' | 'focus';

export type ArtThemeId =
  | 'charcoal-atelier'
  | 'sumi-paper'
  | 'prussian-blueprint'
  | 'forest-gouache'
  | 'risograph-studio';

export type FontMoodId = 'atelier-serif' | 'cel-grotesque' | 'studio-sans' | 'drafting-mono';

export type WorkbenchTexture = 'dots' | 'grid' | 'clean';

export type StageGridStyle = 'square' | 'field' | 'thirds';

export interface StageGridSettings {
  style: StageGridStyle;
  cellSize: number; // px (24..96)
  opacity: number; // 0.15..0.85
  showDiagonals: boolean;
}

export type BrushPreset = 'ink' | 'pencil' | 'marker' | 'spray';

export type ShapeKind = 'line' | 'rect' | 'ellipse';

export type BlendMode = 'source-over' | 'multiply' | 'screen';

export type VisemeType = 'X' | 'MBP' | 'EI' | 'AO' | 'AA';

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
  blendMode: BlendMode;
}

export interface FrameData {
  id: string;
  /** Map of layerId -> PNG Data URL (or empty string if blank) */
  cels: Record<string, string>;
  /** Optional lip-sync viseme assigned to this frame */
  viseme?: VisemeType;
  /** Optional hold multiplier (1 = normal 1 frame) */
  hold?: number;
}

export interface OnionSkinSettings {
  enabled: boolean;
  prevFrames: number; // 0..3
  nextFrames: number; // 0..3
  opacity: number; // 0.05..0.6
  tintColors: boolean;
}

export interface AudioTrackData {
  id: string;
  name: string;
  duration: number; // seconds
  sampleRate: number;
  /** Base64 encoded audio file or WAV blob data URL for persistence */
  dataUrl: string;
  /** Precomputed normalized peaks (0..1) for waveform rendering */
  peaks: number[];
  muted: boolean;
  volume: number; // 0..1
}

export interface AnimationProject {
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  backgroundColor: string; // hex or 'transparent'
  screenSheetId?: string;
  layers: Layer[];
  frames: FrameData[];
  onionSkin: OnionSkinSettings;
  audio: AudioTrackData | null;
  rigs?: PuppetRig[];
  traceReference?: TraceReference | null;
  storageScope?: 'browser' | 'device-only';
  createdAt: number;
  updatedAt: number;
}

export interface ProjectSummary {
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  frameCount: number;
  thumbnailUrl: string;
  updatedAt: number;
}

export interface BrushSettings {
  preset: BrushPreset;
  size: number;
  opacity: number;
  color: string;
  smoothing: number; // 0..1
  followMouse?: boolean;
}

export interface ShapeSettings {
  kind: ShapeKind;
  filled: boolean;
  strokeWidth: number;
}

export interface HistorySnapshot {
  layers: Layer[];
  frames: FrameData[];
  rigs?: PuppetRig[];
  currentFrameIndex: number;
  activeLayerId: string;
}

export interface SelectionBox {
  x: number;
  y: number;
  width: number;
  height: number;
  imageDataUrl: string;
  flipX?: boolean;
  flipY?: boolean;
}

export interface FloatingMedia {
  id: string;
  name: string;
  kind: 'image' | 'gif' | 'sticker';
  frames: string[];
  naturalWidth: number;
  naturalHeight: number;
  x: number;
  y: number;
  width: number;
  height: number;
  flipX?: boolean;
  flipY?: boolean;
  targetLayerMode: 'active' | 'new';
  loopToTimelineEnd: boolean;
}
