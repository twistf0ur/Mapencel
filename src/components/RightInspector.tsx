import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bone,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Lock,
  Merge,
  Mic,
  Music,
  Plus,
  RotateCcw,
  Sliders,
  Square,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  AudioTrackData,
  BlendMode,
  BonePose,
  FrameData,
  Layer,
  OnionSkinSettings,
  PuppetBone,
  PuppetRig,
  RigEasingMode,
  RigInteractionMode,
  StageGridSettings,
  StageGridStyle,
  VisemeType,
} from '../types/animation';
import {
  pickSupportedRecorderMimeType,
  processRecordedAudioBlob,
} from '../utils/audio';
import { PuppetMotionPresetId, PuppetTemplateId } from '../utils/puppetTemplates';
import {
  IDENTITY_BONE_POSE,
  frameHasRigKeyframe,
  getInterpolatedRigPose,
} from '../utils/rigging';
import { SCREEN_SHEET_PRESETS, findMatchingScreenSheet, findScreenSheetById } from '../utils/screenSheets';
import { downloadBlob } from '../utils/storage';

export type InspectorTabId = 'layers' | 'rig' | 'lipsync' | 'stage';

interface RightInspectorProps {
  layers: Layer[];
  activeLayerId: string;
  onSelectLayer: (id: string) => void;
  onAddLayer: () => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onUpdateLayer: (id: string, patch: Partial<Layer>) => void;
  onMoveLayer: (id: string, direction: 'up' | 'down') => void;
  onMergeLayerDown: (id: string) => void;

  // Puppet Rigging & Animation
  rigs?: PuppetRig[];
  frames?: FrameData[];
  currentFrameIndex?: number;
  activeRigId?: string | null;
  selectedBoneId?: string | null;
  rigMode?: RigInteractionMode;
  autoKeyRig?: boolean;
  showBonesAlways?: boolean;
  requestedTab?: InspectorTabId | null;
  onClearRequestedTab?: () => void;
  onSelectRig?: (rigId: string) => void;
  onSelectBone?: (rigId: string, boneId: string | null) => void;
  onChangeRigMode?: (mode: RigInteractionMode) => void;
  onToggleAutoKeyRig?: () => void;
  onToggleShowBonesAlways?: () => void;
  onSpawnPuppet?: (template: PuppetTemplateId) => void;
  onUpdateRig?: (rigId: string, patch: Partial<PuppetRig>) => void;
  onDeleteRig?: (rigId: string) => void;
  onUpdateBonePose?: (rigId: string, patches: Record<string, Partial<BonePose>>) => void;
  onUpdateBoneRest?: (rigId: string, boneId: string, patch: Partial<PuppetBone>) => void;
  onCreateBone?: (rigId: string, bone: Omit<PuppetBone, 'id'>) => void;
  onDeleteBone?: (rigId: string, boneId: string) => void;
  onToggleRigKeyframe?: (rigId: string) => void;
  onResetRigPose?: (rigId: string) => void;
  onJumpRigKeyframe?: (rigId: string, direction: -1 | 1) => void;
  onApplyMotionPreset?: (rigId: string, preset: PuppetMotionPresetId) => void;
  onBakeRigToCels?: (rigId: string) => void;
  onSelectRigTool?: () => void;

  // Audio & Lip Sync
  audio: AudioTrackData | null;
  onUploadAudio: (file: File) => void;
  onSetAudio?: (track: AudioTrackData) => void;
  onGenerateDemoAudio: () => void;
  onUpdateAudio: (patch: Partial<AudioTrackData>) => void;
  onRemoveAudio: () => void;
  onStartRecordingPlayback?: () => void;
  onStopRecordingPlayback?: () => void;
  onNotify?: (msg: string) => void;
  currentViseme?: VisemeType;
  onAutoLipSync: (mouthX: number, mouthY: number, mouthScale: number) => void;
  onAssignFrameViseme: (viseme: VisemeType, mouthX: number, mouthY: number, mouthScale: number) => void;

  // Stage & Onion Skin
  width: number;
  height: number;
  backgroundColor: string;
  screenSheetId?: string;
  showSafeZones?: boolean;
  onToggleSafeZones?: () => void;
  onOpenSheets?: () => void;
  onChangeStage: (patch: { width?: number; height?: number; backgroundColor?: string; screenSheetId?: string; fps?: number }) => void;
  onionSkin: OnionSkinSettings;
  onChangeOnionSkin: (patch: Partial<OnionSkinSettings>) => void;
  showGrid?: boolean;
  onToggleGrid?: () => void;
  gridSettings?: StageGridSettings;
  onChangeGridSettings?: (patch: Partial<StageGridSettings>) => void;
  side?: 'left' | 'right';
  className?: string;
}

const VISEMES: { id: VisemeType; label: string; desc: string }[] = [
  { id: 'X', label: 'Rest', desc: 'Closed smile' },
  { id: 'MBP', label: 'M / B / P', desc: 'Pressed lips' },
  { id: 'EI', label: 'E / I', desc: 'Wide teeth' },
  { id: 'AO', label: 'O / U', desc: 'Rounded O' },
  { id: 'AA', label: 'A / AH', desc: 'Wide open' },
];

export const RightInspector: React.FC<RightInspectorProps> = ({
  layers,
  activeLayerId,
  onSelectLayer,
  onAddLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onUpdateLayer,
  onMoveLayer,
  onMergeLayerDown,
  rigs = [],
  frames = [],
  currentFrameIndex = 0,
  activeRigId,
  selectedBoneId,
  rigMode = 'pose',
  autoKeyRig = true,
  showBonesAlways = false,
  requestedTab,
  onClearRequestedTab,
  onSelectRig,
  onSelectBone,
  onChangeRigMode,
  onToggleAutoKeyRig,
  onToggleShowBonesAlways,
  onSpawnPuppet,
  onUpdateRig,
  onDeleteRig,
  onUpdateBonePose,
  onUpdateBoneRest,
  onCreateBone,
  onDeleteBone,
  onToggleRigKeyframe,
  onResetRigPose,
  onJumpRigKeyframe,
  onApplyMotionPreset,
  onBakeRigToCels,
  onSelectRigTool,
  audio,
  onUploadAudio,
  onSetAudio,
  onGenerateDemoAudio,
  onUpdateAudio,
  onRemoveAudio,
  onStartRecordingPlayback,
  onStopRecordingPlayback,
  onNotify,
  currentViseme,
  onAutoLipSync,
  onAssignFrameViseme,
  width,
  height,
  backgroundColor,
  screenSheetId,
  showSafeZones = false,
  onToggleSafeZones,
  onOpenSheets,
  onChangeStage,
  onionSkin,
  onChangeOnionSkin,
  showGrid = false,
  onToggleGrid,
  gridSettings = { style: 'square', cellSize: 48, opacity: 0.48, showDiagonals: false },
  onChangeGridSettings,
  side = 'right',
  className = '',
}) => {
  const [tab, setTab] = useState<InspectorTabId>('layers');
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editingBoneId, setEditingBoneId] = useState<string | null>(null);

  useEffect(() => {
    if (requestedTab) {
      setTab(requestedTab);
      onClearRequestedTab?.();
    }
  }, [requestedTab, onClearRequestedTab]);
  const [mouthX, setMouthX] = useState<number>(Math.round(width / 2));
  const [mouthY, setMouthY] = useState<number>(Math.round(height * 0.62));
  const [mouthScale, setMouthScale] = useState<number>(1.0);
  const [stageWInput, setStageWInput] = useState<string>(String(width));
  const [stageHInput, setStageHInput] = useState<string>(String(height));
  const audioInputRef = useRef<HTMLInputElement>(null);

  // In-app Voice Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessingRecording, setIsProcessingRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [playWhileRecording, setPlayWhileRecording] = useState(true);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelRecordingFlagRef = useRef(false);
  const meterRafRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const meterAudioCtxRef = useRef<AudioContext | null>(null);

  const cleanupRecorderResources = () => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (meterAudioCtxRef.current) {
      meterAudioCtxRef.current.close().catch(() => undefined);
      meterAudioCtxRef.current = null;
    }
    setMicLevel(0);
  };

  useEffect(() => {
    return () => {
      cancelRecordingFlagRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupRecorderResources();
    };
  }, []);

  const handleStartVoiceRecording = async () => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      mediaStreamRef.current = stream;
      chunksRef.current = [];
      cancelRecordingFlagRef.current = false;

      const mimeType = pickSupportedRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      // Live microphone input level meter via AnalyserNode
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        meterAudioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tickMeter = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / data.length);
          setMicLevel(Math.min(1, rms * 3.2));
          meterRafRef.current = requestAnimationFrame(tickMeter);
        };
        meterRafRef.current = requestAnimationFrame(tickMeter);
      } catch {
        // Live level meter optional if AudioContext cannot start
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const wasCancelled = cancelRecordingFlagRef.current;
        const recordedMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: recordedMime });
        chunksRef.current = [];
        cleanupRecorderResources();
        setIsRecording(false);
        if (playWhileRecording) {
          onStopRecordingPlayback?.();
        }

        if (wasCancelled || blob.size === 0) {
          return;
        }

        setIsProcessingRecording(true);
        try {
          const track = await processRecordedAudioBlob(blob);
          if (onSetAudio) {
            onSetAudio(track);
          } else {
            const file = new File([blob], track.name, { type: recordedMime });
            onUploadAudio(file);
          }
          onNotify?.(`Recorded voice "${track.name}" (${track.duration.toFixed(1)}s)`);
        } catch {
          setMicError('Could not decode recorded audio. Please try another short take.');
        } finally {
          setIsProcessingRecording(false);
        }
      };

      recorder.start(150);
      const startedAt = performance.now();
      setRecordingSeconds(0);
      setIsRecording(true);
      timerIntervalRef.current = window.setInterval(() => {
        const elapsed = (performance.now() - startedAt) / 1000;
        setRecordingSeconds(elapsed);
        if (elapsed >= 60) {
          // Cap single voice take at 60s to keep project files fast
          handleStopVoiceRecording();
        }
      }, 100);

      if (playWhileRecording) {
        onStartRecordingPlayback?.();
      }
    } catch (err) {
      cleanupRecorderResources();
      if (err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        setMicError(
          'Microphone permission denied. Allow mic access in your browser bar (or open Animata in a full browser tab).'
        );
      } else {
        setMicError('No microphone detected or mic access is blocked.');
      }
    }
  };

  const handleStopVoiceRecording = () => {
    cancelRecordingFlagRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecorderResources();
      setIsRecording(false);
    }
  };

  const handleCancelVoiceRecording = () => {
    cancelRecordingFlagRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecorderResources();
      setIsRecording(false);
    }
    onNotify?.('Voice recording discarded');
  };

  const handleDownloadCurrentAudio = async () => {
    if (!audio) return;
    try {
      const res = await fetch(audio.dataUrl);
      const blob = await res.blob();
      downloadBlob(blob, audio.name);
      onNotify?.(`Saved "${audio.name}" to your device`);
    } catch {
      onNotify?.('Could not download audio file.');
    }
  };

  useEffect(() => {
    setStageWInput(String(width));
  }, [width]);

  useEffect(() => {
    setStageHInput(String(height));
  }, [height]);

  const commitStageDimensions = (nextWStr: string, nextHStr: string) => {
    const parsedW = Math.max(128, Math.min(3840, Math.round(Number(nextWStr) || width)));
    const parsedH = Math.max(128, Math.min(3840, Math.round(Number(nextHStr) || height)));
    setStageWInput(String(parsedW));
    setStageHInput(String(parsedH));
    if (parsedW !== width || parsedH !== height) {
      const matched = findMatchingScreenSheet(parsedW, parsedH);
      onChangeStage({
        width: parsedW,
        height: parsedH,
        screenSheetId: matched?.id,
      });
    }
  };

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  // Display layers top-to-bottom (last element is top-most)
  const layersTopDown = [...layers].reverse();

  const activeRig = rigs.find((r) => r.id === activeRigId) || rigs[0] || null;
  const activeRigPose = activeRig
    ? getInterpolatedRigPose(activeRig, frames, currentFrameIndex)
    : {};
  const selectedBone = activeRig?.bones.find((b) => b.id === selectedBoneId) || activeRig?.bones[0] || null;
  const selectedBonePose = selectedBone
    ? activeRigPose[selectedBone.id] || IDENTITY_BONE_POSE
    : IDENTITY_BONE_POSE;
  const currentFrame = frames[currentFrameIndex];
  const currentFrameKeyed =
    activeRig && currentFrame ? frameHasRigKeyframe([activeRig], currentFrame.id) : false;

  // Build indented flat list of bones for hierarchical tree rendering
  const orderedBonesWithDepth: { bone: PuppetBone; depth: number }[] = [];
  if (activeRig) {
    const visited = new Set<string>();
    const walk = (parentId: string | null, depth: number) => {
      for (const b of activeRig.bones) {
        if (b.parentId === parentId && !visited.has(b.id)) {
          visited.add(b.id);
          orderedBonesWithDepth.push({ bone: b, depth });
          walk(b.id, depth + 1);
        }
      }
    };
    walk(null, 0);
    for (const b of activeRig.bones) {
      if (!visited.has(b.id)) {
        orderedBonesWithDepth.push({ bone: b, depth: 0 });
      }
    }
  }

  return (
    <aside
      className={`w-72 bg-[var(--cd-surface)] ${
        side === 'left'
          ? 'border-r border-[var(--cd-border)]'
          : 'border-l border-[var(--cd-border)]'
      } flex flex-col h-full shrink-0 select-none z-10 ${className}`}
    >
      {/* Segmented Panel Tabs */}
      <div className="p-2 border-b border-[var(--cd-border)]">
        <div className="grid grid-cols-4 gap-1 bg-[var(--cd-bg)] p-1 rounded-lg border border-[var(--cd-border)]">
          <button
            type="button"
            onClick={() => setTab('layers')}
            className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              tab === 'layers'
                ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)]'
                : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
            }`}
          >
            <Layers className="w-3 h-3 shrink-0" />
            <span>Layers</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('rig')}
            className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              tab === 'rig'
                ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)]'
                : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
            }`}
          >
            <Bone className="w-3 h-3 shrink-0" />
            <span>Rig</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('lipsync')}
            className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              tab === 'lipsync'
                ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)]'
                : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
            }`}
          >
            <Mic className="w-3 h-3 shrink-0" />
            <span>Lip Sync</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('stage')}
            className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              tab === 'stage'
                ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)]'
                : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
            }`}
          >
            <Sliders className="w-3 h-3 shrink-0" />
            <span>Stage</span>
          </button>
        </div>
      </div>

      {/* TAB 1: LAYERS */}
      {tab === 'layers' && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Layer Toolbar */}
          <div className="px-3 py-2 border-b border-[var(--cd-border)] flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--cd-text)]">
              Layers ({layers.length})
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onAddLayer}
                title="New Layer"
                className="p-1.5 rounded-md bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              {activeLayer && (
                <>
                  <button
                    type="button"
                    onClick={() => onDuplicateLayer(activeLayer.id)}
                    title="Duplicate Layer"
                    className="p-1.5 rounded-md bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)]"
                  >
                    <CopyPlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMergeLayerDown(activeLayer.id)}
                    disabled={layers.findIndex((l) => l.id === activeLayer.id) === 0}
                    title="Merge Layer Down"
                    className="p-1.5 rounded-md bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)] disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <Merge className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteLayer(activeLayer.id)}
                    disabled={layers.length <= 1}
                    title="Delete Layer"
                    className="p-1.5 rounded-md bg-[var(--cd-surface-alt)] hover:bg-[#F43F5E]/20 text-[var(--cd-text-muted)] hover:text-[#F43F5E] disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Active Layer Opacity & Blend Mode */}
          {activeLayer && (
            <div className="px-3 py-2.5 border-b border-[var(--cd-border)] bg-[var(--cd-surface-alt)]/60 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] text-[var(--cd-text-muted)] font-medium">Blend</label>
                <select
                  value={activeLayer.blendMode}
                  onChange={(e) =>
                    onUpdateLayer(activeLayer.id, { blendMode: e.target.value as BlendMode })
                  }
                  className="bg-[var(--cd-bg)] border border-[var(--cd-border)] rounded-md px-2 py-1 text-xs text-[var(--cd-text)] w-32"
                >
                  <option value="source-over">Normal</option>
                  <option value="multiply">Multiply</option>
                  <option value="screen">Screen</option>
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-[var(--cd-text-muted)] font-medium">Layer Opacity</span>
                  <span className="font-mono text-[var(--cd-text)] tabular-nums">
                    {Math.round(activeLayer.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(activeLayer.opacity * 100)}
                  onChange={(e) =>
                    onUpdateLayer(activeLayer.id, { opacity: Number(e.target.value) / 100 })
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>
          )}

          {/* Layer Stack List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {layersTopDown.map((layer) => {
              const isActive = layer.id === activeLayerId;
              const origIndex = layers.findIndex((l) => l.id === layer.id);
              const isTop = origIndex === layers.length - 1;
              const isBottom = origIndex === 0;

              return (
                <div
                  key={layer.id}
                  onClick={() => onSelectLayer(layer.id)}
                  className={`group flex items-center gap-1.5 px-2 py-2 rounded-lg border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--cd-surface-hover)] border-[var(--cd-accent)]/70'
                      : 'bg-[var(--cd-surface-alt)] border-transparent hover:border-[var(--cd-border-strong)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateLayer(layer.id, { visible: !layer.visible });
                    }}
                    title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                    className={`p-1 rounded ${
                      layer.visible ? 'text-[var(--cd-text)]' : 'text-[var(--cd-text-faint)]'
                    } hover:bg-[var(--cd-border)]`}
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>

                  <div className="flex-1 min-w-0">
                    {editingLayerId === layer.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={layer.name}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => onUpdateLayer(layer.id, { name: e.target.value })}
                        onBlur={() => setEditingLayerId(null)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') setEditingLayerId(null);
                        }}
                        className="w-full bg-[var(--cd-bg)] border border-[var(--cd-accent)] rounded px-1.5 py-0.5 text-xs text-[var(--cd-text)]"
                      />
                    ) : (
                      <div
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setEditingLayerId(layer.id);
                        }}
                        className={`text-xs font-medium truncate ${
                          isActive ? 'text-[var(--cd-text)]' : 'text-[var(--cd-text-muted)]'
                        }`}
                        title="Double-click to rename"
                      >
                        {layer.name}
                      </div>
                    )}
                    <div className="text-[10px] text-[var(--cd-text-faint)] font-mono tabular-nums">
                      {Math.round(layer.opacity * 100)}%
                      {layer.blendMode !== 'source-over' ? ` · ${layer.blendMode}` : ''}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateLayer(layer.id, { locked: !layer.locked });
                    }}
                    title={layer.locked ? 'Unlock Layer' : 'Lock Layer'}
                    className={`p-1 rounded ${
                      layer.locked
                        ? 'text-[#F59E0B]'
                        : 'text-[var(--cd-text-faint)] opacity-0 group-hover:opacity-100'
                    } hover:bg-[var(--cd-border)]`}
                  >
                    {layer.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>

                  <div className="flex flex-col opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      disabled={isTop}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveLayer(layer.id, 'up');
                      }}
                      title="Move Up"
                      className="p-0.5 text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] disabled:opacity-25"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={isBottom}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveLayer(layer.id, 'down');
                      }}
                      title="Move Down"
                      className="p-0.5 text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] disabled:opacity-25"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: PUPPET & RIGGING */}
      {tab === 'rig' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Spawn Starter Puppet or Blank Rig */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--cd-text)]">Puppet Rigs</span>
              {onSelectRigTool && (
                <button
                  type="button"
                  onClick={onSelectRigTool}
                  className="text-[11px] font-medium text-[var(--cd-accent)] hover:underline"
                >
                  Use Rig Tool (R)
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onSpawnPuppet?.('character')}
                className="py-1.5 px-1.5 rounded-md bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-[11px] font-semibold transition-colors whitespace-nowrap"
              >
                + Character
              </button>
              <button
                type="button"
                onClick={() => onSpawnPuppet?.('mecha')}
                className="py-1.5 px-1.5 rounded-md bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[var(--cd-text)] text-[11px] font-medium transition-colors whitespace-nowrap"
              >
                + Bot
              </button>
              <button
                type="button"
                onClick={() => onSpawnPuppet?.('blank')}
                className="py-1.5 px-1.5 rounded-md bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] text-[11px] font-medium transition-colors whitespace-nowrap"
              >
                + Blank
              </button>
            </div>
          </div>

          {!activeRig ? (
            <div className="rounded-lg bg-[var(--cd-bg)] border border-[var(--cd-border)] p-3 text-xs text-[var(--cd-text-muted)] leading-relaxed space-y-2">
              <p className="font-semibold text-[var(--cd-text)]">Animate with Bones</p>
              <p>
                Spawn a pre-built Character or Bot puppet above, or create a Blank Rig and bind bones to your own drawn layers.
              </p>
              <p className="text-[11px] text-[var(--cd-text-faint)]">
                Poses tween smoothly across timeline pages and export to MP4, GIF, or Sprite Sheet.
              </p>
            </div>
          ) : (
            <>
              {/* Rig Selector, Visibility & Easing */}
              <div className="pt-3 border-t border-[var(--cd-border)] space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <select
                    value={activeRig.id}
                    onChange={(e) => onSelectRig?.(e.target.value)}
                    className="flex-1 min-w-0 bg-[var(--cd-bg)] border border-[var(--cd-border)] rounded-md px-2 py-1.5 text-xs font-medium text-[var(--cd-text)]"
                  >
                    {rigs.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.bones.length} bones)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => onUpdateRig?.(activeRig.id, { visible: !activeRig.visible })}
                    title={activeRig.visible ? 'Hide Rig Bones' : 'Show Rig Bones'}
                    className="p-1.5 rounded-md bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[var(--cd-text)]"
                  >
                    {activeRig.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRig?.(activeRig.id)}
                    title="Delete Rig (layers remain intact)"
                    className="p-1.5 rounded-md bg-[var(--cd-surface-alt)] hover:bg-[#F43F5E]/20 border border-[var(--cd-border)] text-[var(--cd-text-muted)] hover:text-[#F43F5E]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Interaction Mode & Easing */}
                <div className="grid grid-cols-3 gap-1 bg-[var(--cd-bg)] p-1 rounded-lg border border-[var(--cd-border)]">
                  {(
                    [
                      { id: 'pose', label: 'FK' },
                      { id: 'ik', label: 'IK Pull' },
                      { id: 'setup', label: 'Edit Bones' },
                    ] as { id: RigInteractionMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onChangeRigMode?.(m.id);
                        onSelectRigTool?.();
                      }}
                      className={`py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                        rigMode === m.id
                          ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] font-semibold'
                          : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[11px] text-[var(--cd-text-muted)]">Tween Easing</span>
                  <select
                    value={activeRig.easing || 'smooth'}
                    onChange={(e) =>
                      onUpdateRig?.(activeRig.id, { easing: e.target.value as RigEasingMode })
                    }
                    className="bg-[var(--cd-bg)] border border-[var(--cd-border)] rounded px-2 py-1 text-[11px] text-[var(--cd-text)]"
                  >
                    <option value="smooth">Smooth Ease</option>
                    <option value="linear">Linear</option>
                    <option value="step">Step (Hold)</option>
                  </select>
                </div>

                <div className="space-y-1.5 text-xs">
                  <label className="flex items-center justify-between text-[var(--cd-text)] cursor-pointer">
                    <span className="text-[11px]">Auto-Key on Pose</span>
                    <input
                      type="checkbox"
                      checked={autoKeyRig}
                      onChange={() => onToggleAutoKeyRig?.()}
                      className="accent-[var(--cd-accent)]"
                    />
                  </label>
                  <label className="flex items-center justify-between text-[var(--cd-text)] cursor-pointer">
                    <span className="text-[11px]">Show Bones on Brush Tools</span>
                    <input
                      type="checkbox"
                      checked={showBonesAlways}
                      onChange={() => onToggleShowBonesAlways?.()}
                      className="accent-[var(--cd-accent)]"
                    />
                  </label>
                </div>
              </div>

              {/* Keyframe Controls for Current Frame */}
              <div className="pt-3 border-t border-[var(--cd-border)] space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[var(--cd-text)]">
                    Page {currentFrameIndex + 1} Keyframe
                  </span>
                  <span
                    className={`font-mono text-[10px] ${
                      currentFrameKeyed ? 'text-[#F59E0B] font-semibold' : 'text-[var(--cd-text-faint)]'
                    }`}
                  >
                    {currentFrameKeyed ? '◆ Keyed' : 'Tweened / Hold'}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onJumpRigKeyframe?.(activeRig.id, -1)}
                    title="Previous Keyframe"
                    className="p-1.5 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[var(--cd-text)]"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleRigKeyframe?.(activeRig.id)}
                    className={`flex-1 py-1.5 px-2 rounded text-[11px] font-semibold flex items-center justify-center gap-1 border transition-colors ${
                      currentFrameKeyed
                        ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#F59E0B]'
                        : 'bg-[var(--cd-surface-alt)] border-[var(--cd-border)] text-[var(--cd-text)] hover:bg-[var(--cd-surface-hover)]'
                    }`}
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>{currentFrameKeyed ? 'Clear Key' : 'Key Pose (K)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onResetRigPose?.(activeRig.id)}
                    title="Reset Current Pose to Rest"
                    className="p-1.5 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[var(--cd-text)]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onJumpRigKeyframe?.(activeRig.id, 1)}
                    title="Next Keyframe"
                    className="p-1.5 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[var(--cd-text)]"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Selected Bone Pose & Layer Binding */}
              {selectedBone && (
                <div className="pt-3 border-t border-[var(--cd-border)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--cd-text)] truncate">
                      {selectedBone.name}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--cd-text-faint)] tabular-nums">
                      {selectedBone.parentId ? 'Child Bone' : 'Root Bone'}
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[var(--cd-text-muted)] mb-1">
                      Bound Layer
                    </label>
                    <select
                      value={selectedBone.layerId || ''}
                      onChange={(e) =>
                        onUpdateBoneRest?.(activeRig.id, selectedBone.id, {
                          layerId: e.target.value || undefined,
                        })
                      }
                      className="w-full bg-[var(--cd-bg)] border border-[var(--cd-border)] rounded-md px-2 py-1 text-xs text-[var(--cd-text)]"
                    >
                      <option value="">(Unbound — Guide Only)</option>
                      {layers.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-[var(--cd-text-muted)]">Rotation</span>
                      <span className="font-mono text-[var(--cd-text)] tabular-nums">
                        {selectedBonePose.rotationDeg >= 0 ? '+' : ''}
                        {Math.round(selectedBonePose.rotationDeg)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={Math.round(selectedBonePose.rotationDeg)}
                      onChange={(e) =>
                        onUpdateBonePose?.(activeRig.id, {
                          [selectedBone.id]: { rotationDeg: Number(e.target.value) },
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-[var(--cd-text-muted)]">Scale</span>
                      <span className="font-mono text-[var(--cd-text)] tabular-nums">
                        {Math.round((selectedBonePose.scale ?? 1) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={25}
                      max={200}
                      value={Math.round((selectedBonePose.scale ?? 1) * 100)}
                      onChange={(e) =>
                        onUpdateBonePose?.(activeRig.id, {
                          [selectedBone.id]: { scale: Number(e.target.value) / 100 },
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-[var(--cd-text-muted)] mb-0.5">
                        Offset X
                      </label>
                      <input
                        type="number"
                        value={Math.round(selectedBonePose.dx)}
                        onChange={(e) =>
                          onUpdateBonePose?.(activeRig.id, {
                            [selectedBone.id]: { dx: Number(e.target.value) || 0 },
                          })
                        }
                        className="w-full bg-[var(--cd-bg)] border border-[var(--cd-border)] rounded px-2 py-1 text-xs font-mono tabular-nums text-[var(--cd-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[var(--cd-text-muted)] mb-0.5">
                        Offset Y
                      </label>
                      <input
                        type="number"
                        value={Math.round(selectedBonePose.dy)}
                        onChange={(e) =>
                          onUpdateBonePose?.(activeRig.id, {
                            [selectedBone.id]: { dy: Number(e.target.value) || 0 },
                          })
                        }
                        className="w-full bg-[var(--cd-bg)] border border-[var(--cd-border)] rounded px-2 py-1 text-xs font-mono tabular-nums text-[var(--cd-text)]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Bone Hierarchy Tree */}
              <div className="pt-3 border-t border-[var(--cd-border)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--cd-text)]">
                    Skeleton ({activeRig.bones.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const parent = selectedBone || activeRig.bones[0];
                      const rad = ((parent?.restAngleDeg ?? -90) * Math.PI) / 180;
                      const px = parent
                        ? Math.round(parent.pivotX + Math.cos(rad) * parent.length)
                        : Math.round(width / 2);
                      const py = parent
                        ? Math.round(parent.pivotY + Math.sin(rad) * parent.length)
                        : Math.round(height / 2);
                      onCreateBone?.(activeRig.id, {
                        name: `Bone ${activeRig.bones.length + 1}`,
                        parentId: parent?.id || null,
                        pivotX: px,
                        pivotY: py,
                        length: 64,
                        restAngleDeg: parent?.restAngleDeg ?? -90,
                        color: '#38BDF8',
                      });
                    }}
                    className="px-2 py-1 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)] flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Bone</span>
                  </button>
                </div>

                <div className="max-h-44 overflow-y-auto space-y-0.5 pr-0.5">
                  {orderedBonesWithDepth.map(({ bone, depth }) => {
                    const isSelected = selectedBone?.id === bone.id;
                    const boundLayer = layers.find((l) => l.id === bone.layerId);
                    return (
                      <div
                        key={bone.id}
                        onClick={() => onSelectBone?.(activeRig.id, bone.id)}
                        style={{ paddingLeft: `${8 + depth * 12}px` }}
                        className={`group flex items-center gap-1.5 pr-1.5 py-1 rounded-md text-xs cursor-pointer border transition-colors ${
                          isSelected
                            ? 'bg-[var(--cd-surface-hover)] border-[var(--cd-accent)]/60 text-[var(--cd-text)]'
                            : 'bg-[var(--cd-surface-alt)]/50 border-transparent text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: bone.color || '#38BDF8' }}
                        />
                        <div className="flex-1 min-w-0">
                          {editingBoneId === bone.id ? (
                            <input
                              type="text"
                              autoFocus
                              value={bone.name}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                onUpdateBoneRest?.(activeRig.id, bone.id, { name: e.target.value })
                              }
                              onBlur={() => setEditingBoneId(null)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') setEditingBoneId(null);
                              }}
                              className="w-full bg-[var(--cd-bg)] border border-[var(--cd-accent)] rounded px-1 py-0.5 text-xs text-[var(--cd-text)]"
                            />
                          ) : (
                            <div
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                setEditingBoneId(bone.id);
                              }}
                              className="truncate font-medium text-[11px]"
                              title="Double-click to rename bone"
                            >
                              {bone.name}
                            </div>
                          )}
                          {boundLayer && (
                            <div className="text-[9px] text-[var(--cd-text-faint)] truncate">
                              → {boundLayer.name}
                            </div>
                          )}
                        </div>
                        {activeRig.bones.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteBone?.(activeRig.id, bone.id);
                            }}
                            title="Delete Bone"
                            className="p-0.5 rounded opacity-0 group-hover:opacity-100 text-[var(--cd-text-faint)] hover:text-[#F43F5E]"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quick Motion Cycles & Bake */}
              <div className="pt-3 border-t border-[var(--cd-border)] space-y-2">
                <div className="text-xs font-semibold text-[var(--cd-text)]">
                  Quick Motion Presets
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => onApplyMotionPreset?.(activeRig.id, 'idle')}
                    className="py-1.5 px-1 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)]"
                  >
                    Idle (6f)
                  </button>
                  <button
                    type="button"
                    onClick={() => onApplyMotionPreset?.(activeRig.id, 'wave')}
                    className="py-1.5 px-1 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)]"
                  >
                    Wave (8f)
                  </button>
                  <button
                    type="button"
                    onClick={() => onApplyMotionPreset?.(activeRig.id, 'walk')}
                    className="py-1.5 px-1 rounded bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)]"
                  >
                    Walk (8f)
                  </button>
                </div>
                {onBakeRigToCels && (
                  <button
                    type="button"
                    onClick={() => onBakeRigToCels(activeRig.id)}
                    title="Flatten posed puppet frames into regular editable cel drawings"
                    className="w-full py-1.5 px-2.5 rounded-md bg-[var(--cd-bg)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-secondary)] transition-colors"
                  >
                    Bake Poses to Editable Cels
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: AUDIO & LIP SYNC */}
      {tab === 'lipsync' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Audio & Voice Recording Card */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--cd-text)]">Voice &amp; Audio Track</span>
              {isRecording && (
                <span className="font-mono text-[11px] font-semibold text-[var(--cd-accent)] tabular-nums">
                  REC {recordingSeconds.toFixed(1)}s
                </span>
              )}
            </div>
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadAudio(file);
                e.target.value = '';
              }}
            />

            {/* Live Recording View */}
            {isRecording ? (
              <div className="bg-[var(--cd-surface-alt)] border border-[var(--cd-accent)] rounded-lg p-3 space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[var(--cd-text)]">Listening to Microphone</span>
                  <span className="font-mono text-[var(--cd-text-muted)] tabular-nums">
                    {recordingSeconds.toFixed(1)}s / 60s
                  </span>
                </div>
                <div className="h-2.5 w-full rounded bg-[var(--cd-bg)] border border-[var(--cd-border)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--cd-accent)] transition-[width] duration-75"
                    style={{ width: `${Math.max(4, Math.round(micLevel * 100))}%` }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleStopVoiceRecording}
                    className="py-1.5 px-2.5 rounded-md bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop &amp; Use</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelVoiceRecording}
                    className="py-1.5 px-2.5 rounded-md bg-[var(--cd-bg)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-xs font-medium text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : !audio ? (
              <div className="bg-[var(--cd-surface-alt)] border border-[var(--cd-border)] rounded-lg p-3 space-y-2.5">
                <p className="text-[11px] text-[var(--cd-text-muted)] leading-relaxed">
                  Record your own voice inside Animata or import audio to scrub and auto-sync lip movements.
                </p>
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    disabled={isProcessingRecording}
                    onClick={() => void handleStartVoiceRecording()}
                    className="w-full py-2 px-3 rounded-md bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] disabled:opacity-50 text-xs font-semibold text-[var(--cd-accent-text)] flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>{isProcessingRecording ? 'Saving Voice...' : 'Record Voice (Mic)'}</span>
                  </button>
                  <label className="flex items-center justify-between text-[11px] text-[var(--cd-text-muted)] px-0.5 py-0.5 cursor-pointer">
                    <span>Play frames while recording</span>
                    <input
                      type="checkbox"
                      checked={playWhileRecording}
                      onChange={(e) => setPlayWhileRecording(e.target.checked)}
                      style={{ accentColor: 'var(--cd-accent)' }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="w-full py-2 px-3 rounded-md bg-[var(--cd-surface-hover)] hover:bg-[var(--cd-border)] text-xs font-semibold text-[var(--cd-text)] flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Music className="w-3.5 h-3.5 text-[var(--cd-accent)]" />
                    <span>Import Audio File</span>
                  </button>
                  <button
                    type="button"
                    onClick={onGenerateDemoAudio}
                    className="w-full py-1.5 px-3 rounded-md bg-[var(--cd-bg)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)] transition-colors"
                  >
                    Load Demo Voice Clip
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-[var(--cd-surface-alt)] border border-[var(--cd-border)] rounded-lg p-2.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--cd-text)] truncate">
                      {audio.name}
                    </div>
                    <div className="text-[10px] font-mono text-[var(--cd-text-muted)] tabular-nums">
                      {audio.duration.toFixed(2)}s
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleDownloadCurrentAudio()}
                      title="Download Audio to Personal Device"
                      className="p-1.5 rounded bg-[var(--cd-surface-hover)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateAudio({ muted: !audio.muted })}
                      title={audio.muted ? 'Unmute' : 'Mute'}
                      className="p-1.5 rounded bg-[var(--cd-surface-hover)] text-[var(--cd-text)]"
                    >
                      {audio.muted ? (
                        <VolumeX className="w-3.5 h-3.5 text-[#F43F5E]" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-[#10B981]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onRemoveAudio}
                      title="Remove Audio"
                      className="p-1.5 rounded bg-[var(--cd-surface-hover)] text-[var(--cd-text-muted)] hover:text-[#F43F5E]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-[var(--cd-text-muted)]">Volume</span>
                    <span className="font-mono text-[var(--cd-text)] tabular-nums">
                      {Math.round(audio.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(audio.volume * 100)}
                    onChange={(e) => onUpdateAudio({ volume: Number(e.target.value) / 100 })}
                    className="w-full studio-slider"
                  />
                </div>
                <div className="pt-1 border-t border-[var(--cd-border)] flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isProcessingRecording}
                    onClick={() => void handleStartVoiceRecording()}
                    className="flex-1 py-1.5 px-2 rounded-md bg-[var(--cd-bg)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)] flex items-center justify-center gap-1 transition-colors"
                  >
                    <Mic className="w-3 h-3 text-[var(--cd-accent)]" />
                    <span>{isProcessingRecording ? 'Saving...' : 'Re-record'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="flex-1 py-1.5 px-2 rounded-md bg-[var(--cd-bg)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text)] flex items-center justify-center gap-1 transition-colors"
                  >
                    <Music className="w-3 h-3 text-[var(--cd-secondary)]" />
                    <span>Replace File</span>
                  </button>
                </div>
              </div>
            )}

            {micError && (
              <div className="rounded-lg border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-2.5 py-2 text-[11px] text-[#E11D48] leading-snug">
                {micError}
              </div>
            )}
          </div>

          {/* Lip Sync Generator */}
          <div className="pt-3 border-t border-[var(--cd-border)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--cd-text)]">Mouth Rig Placement</span>
              <button
                type="button"
                onClick={() => {
                  setMouthX(Math.round(width / 2));
                  setMouthY(Math.round(height * 0.62));
                  setMouthScale(1);
                }}
                className="text-[10px] text-[var(--cd-secondary)] hover:underline"
              >
                Center
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-[var(--cd-text-muted)] mb-1">
                  X Position
                </label>
                <input
                  type="number"
                  value={mouthX}
                  onChange={(e) => setMouthX(Number(e.target.value) || 0)}
                  className="w-full bg-[var(--cd-bg)] border border-[var(--cd-border)] rounded px-2 py-1 text-xs font-mono tabular-nums text-[var(--cd-text)]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--cd-text-muted)] mb-1">
                  Y Position
                </label>
                <input
                  type="number"
                  value={mouthY}
                  onChange={(e) => setMouthY(Number(e.target.value) || 0)}
                  className="w-full bg-[var(--cd-bg)] border border-[var(--cd-border)] rounded px-2 py-1 text-xs font-mono tabular-nums text-[var(--cd-text)]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-[var(--cd-text-muted)]">Mouth Scale</span>
                <span className="font-mono text-[var(--cd-text)] tabular-nums">
                  {mouthScale.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={25}
                value={Math.round(mouthScale * 10)}
                onChange={(e) => setMouthScale(Number(e.target.value) / 10)}
                className="w-full studio-slider"
              />
            </div>

            <button
              type="button"
              disabled={!audio}
              onClick={() => onAutoLipSync(mouthX, mouthY, mouthScale)}
              className="w-full py-2 px-3 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] disabled:opacity-40 disabled:pointer-events-none text-[var(--cd-accent-text)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Auto-Sync Mouths to Audio</span>
            </button>

            {/* Manual Frame Viseme Picker */}
            <div className="pt-2 border-t border-[var(--cd-border)]">
              <div className="text-[11px] font-medium text-[var(--cd-text-muted)] mb-2">
                Stamp Viseme on Current Frame
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {VISEMES.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onAssignFrameViseme(v.id, mouthX, mouthY, mouthScale)}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-md border text-left transition-colors ${
                      currentViseme === v.id
                        ? 'bg-[var(--cd-surface-hover)] border-[var(--cd-accent)] text-[var(--cd-text)]'
                        : 'bg-[var(--cd-surface-alt)] border-[var(--cd-border)] text-[var(--cd-text)] hover:border-[var(--cd-border-strong)]'
                    }`}
                  >
                    <span className="text-xs font-semibold">{v.label}</span>
                    <span className="text-[10px] text-[var(--cd-text-muted)]">{v.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: STAGE & ONION SKIN */}
      {tab === 'stage' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          {/* Onion Skin Settings */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--cd-text)]">Onion Skinning</span>
              <button
                type="button"
                onClick={() => onChangeOnionSkin({ enabled: !onionSkin.enabled })}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                  onionSkin.enabled
                    ? 'bg-[var(--cd-secondary)]/20 text-[var(--cd-secondary)]'
                    : 'bg-[var(--cd-surface-alt)] text-[var(--cd-text-muted)]'
                }`}
              >
                {onionSkin.enabled ? 'Enabled' : 'Off'}
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-[#F43F5E]">Before Frames</span>
                <span className="font-mono text-[var(--cd-text)] tabular-nums">
                  {onionSkin.prevFrames}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                value={onionSkin.prevFrames}
                onChange={(e) => onChangeOnionSkin({ prevFrames: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-[var(--cd-secondary)]">After Frames</span>
                <span className="font-mono text-[var(--cd-text)] tabular-nums">
                  {onionSkin.nextFrames}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                value={onionSkin.nextFrames}
                onChange={(e) => onChangeOnionSkin({ nextFrames: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-[var(--cd-text-muted)]">Ghost Opacity</span>
                <span className="font-mono text-[var(--cd-text)] tabular-nums">
                  {Math.round(onionSkin.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={65}
                value={Math.round(onionSkin.opacity * 100)}
                onChange={(e) => onChangeOnionSkin({ opacity: Number(e.target.value) / 100 })}
                className="w-full studio-slider"
              />
            </div>

            <label className="flex items-center justify-between text-xs text-[var(--cd-text)] cursor-pointer">
              <span>Tint Before / After Colors</span>
              <input
                type="checkbox"
                checked={onionSkin.tintColors}
                onChange={(e) => onChangeOnionSkin({ tintColors: e.target.checked })}
                className="accent-[var(--cd-accent)]"
              />
            </label>
          </div>

          {/* Stage Drafting Grid Settings */}
          <div className="pt-4 border-t border-[var(--cd-border)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--cd-text)]">Stage Drafting Grid</span>
              {onToggleGrid && (
                <button
                  type="button"
                  onClick={onToggleGrid}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                    showGrid
                      ? 'bg-[var(--cd-secondary)]/20 text-[var(--cd-secondary)]'
                      : 'bg-[var(--cd-surface-alt)] text-[var(--cd-text-muted)]'
                  }`}
                >
                  {showGrid ? 'Visible (G)' : 'Off (G)'}
                </button>
              )}
            </div>

            {onChangeGridSettings && (
              <>
                <div className="grid grid-cols-3 gap-1 bg-[var(--cd-bg)] p-1 rounded-lg border border-[var(--cd-border)]">
                  {(
                    [
                      { id: 'square', label: 'Square' },
                      { id: 'field', label: '12-Field' },
                      { id: 'thirds', label: 'Thirds' },
                    ] as { id: StageGridStyle; label: string }[]
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        if (!showGrid && onToggleGrid) onToggleGrid();
                        onChangeGridSettings({ style: mode.id });
                      }}
                      className={`py-1 rounded text-[11px] font-medium transition-colors ${
                        gridSettings.style === mode.id
                          ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] font-semibold'
                          : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                {gridSettings.style === 'square' && (
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="text-[var(--cd-text-muted)]">Cell Spacing</span>
                      <span className="font-mono text-[var(--cd-text)] tabular-nums">
                        {gridSettings.cellSize}px
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {[24, 32, 48, 64, 96].map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => {
                            if (!showGrid && onToggleGrid) onToggleGrid();
                            onChangeGridSettings({ cellSize: sz });
                          }}
                          className={`py-1 rounded text-[10px] font-mono tabular-nums border transition-colors ${
                            gridSettings.cellSize === sz
                              ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)] text-[var(--cd-text)] font-semibold'
                              : 'bg-[var(--cd-bg)] border-[var(--cd-border)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-[var(--cd-text-muted)]">Line Opacity</span>
                    <span className="font-mono text-[var(--cd-text)] tabular-nums">
                      {Math.round(gridSettings.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={85}
                    value={Math.round(gridSettings.opacity * 100)}
                    onChange={(e) =>
                      onChangeGridSettings({ opacity: Number(e.target.value) / 100 })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <label className="flex items-center justify-between text-xs text-[var(--cd-text)] cursor-pointer">
                  <span>Perspective Diagonals</span>
                  <input
                    type="checkbox"
                    checked={gridSettings.showDiagonals}
                    onChange={(e) => {
                      if (!showGrid && onToggleGrid && e.target.checked) onToggleGrid();
                      onChangeGridSettings({ showDiagonals: e.target.checked });
                    }}
                    className="accent-[var(--cd-accent)]"
                  />
                </label>
              </>
            )}
          </div>

          {/* Stage Size & Paper */}
          <div className="pt-4 border-t border-[var(--cd-border)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--cd-text)]">Screen Sheet</span>
              {onOpenSheets && (
                <button
                  type="button"
                  onClick={onOpenSheets}
                  className="text-[11px] font-medium text-[var(--cd-accent)] hover:underline"
                >
                  Browse All
                </button>
              )}
            </div>
            <div>
              <label className="block text-[11px] text-[var(--cd-text-muted)] mb-1">
                Platform & Aspect Ratio
              </label>
              <select
                value={
                  findScreenSheetById(screenSheetId)?.id ||
                  findMatchingScreenSheet(width, height)?.id ||
                  'custom'
                }
                onChange={(e) => {
                  const chosen = SCREEN_SHEET_PRESETS.find((p) => p.id === e.target.value);
                  if (chosen) {
                    onChangeStage({
                      width: chosen.width,
                      height: chosen.height,
                      fps: chosen.fps,
                      screenSheetId: chosen.id,
                    });
                  }
                }}
                className="w-full bg-[var(--cd-bg)] border border-[var(--cd-border)] rounded-md px-2.5 py-1.5 text-xs text-[var(--cd-text)]"
              >
                {SCREEN_SHEET_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.width}×{p.height})
                  </option>
                ))}
                <option value="custom" disabled>
                  Custom ({width}×{height})
                </option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[var(--cd-text-muted)] mb-1">
                  Width (px)
                </label>
                <input
                  type="number"
                  min={128}
                  max={3840}
                  value={stageWInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStageWInput(val);
                    const n = Number(val);
                    if (Number.isFinite(n) && n >= 128 && n <= 3840) {
                      onChangeStage({ width: Math.round(n), screenSheetId: undefined });
                    }
                  }}
                  onBlur={() => commitStageDimensions(stageWInput, stageHInput)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitStageDimensions(stageWInput, stageHInput);
                  }}
                  className="w-full bg-[var(--cd-bg)] border border-[var(--cd-border)] focus:border-[var(--cd-accent)] rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--cd-text)] outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--cd-text-muted)] mb-1">
                  Height (px)
                </label>
                <input
                  type="number"
                  min={128}
                  max={3840}
                  value={stageHInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStageHInput(val);
                    const n = Number(val);
                    if (Number.isFinite(n) && n >= 128 && n <= 3840) {
                      onChangeStage({ height: Math.round(n), screenSheetId: undefined });
                    }
                  }}
                  onBlur={() => commitStageDimensions(stageWInput, stageHInput)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitStageDimensions(stageWInput, stageHInput);
                  }}
                  className="w-full bg-[var(--cd-bg)] border border-[var(--cd-border)] focus:border-[var(--cd-accent)] rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--cd-text)] outline-none"
                />
              </div>
            </div>

            {onToggleSafeZones && (
              <label className="flex items-center justify-between text-xs text-[var(--cd-text)] cursor-pointer">
                <span>Platform Safe-Zone Guides</span>
                <input
                  type="checkbox"
                  checked={showSafeZones}
                  onChange={onToggleSafeZones}
                  className="accent-[var(--cd-accent)]"
                />
              </label>
            )}

            <div>
              <label className="block text-[11px] text-[var(--cd-text-muted)] mb-1.5">
                Paper Background
              </label>
              <div className="flex items-center gap-2">
                {['#FAF9F6', '#FFFFFF', '#18181B', '#0F172A', 'transparent'].map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => onChangeStage({ backgroundColor: bg })}
                    title={bg === 'transparent' ? 'Transparent' : bg}
                    className={`w-7 h-7 rounded-md border transition-transform hover:scale-105 ${
                      bg === 'transparent' ? 'checkerboard-bg' : ''
                    } ${
                      backgroundColor === bg
                        ? 'border-[var(--cd-accent)] ring-1 ring-[var(--cd-accent)]'
                        : 'border-[var(--cd-border-strong)]'
                    }`}
                    style={bg !== 'transparent' ? { backgroundColor: bg } : undefined}
                  />
                ))}
                <input
                  type="color"
                  value={backgroundColor === 'transparent' ? '#ffffff' : backgroundColor}
                  onChange={(e) => onChangeStage({ backgroundColor: e.target.value })}
                  title="Custom Paper Color"
                  className="w-7 h-7 rounded cursor-pointer bg-transparent border border-[var(--cd-border-strong)]"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
