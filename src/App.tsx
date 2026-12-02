import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CanvasStage } from './components/CanvasStage';
import { DesktopAppModal } from './components/DesktopAppModal';
import { ExportModal } from './components/ExportModal';
import { LandingPage } from './components/LandingPage';
import { LeftToolbar } from './components/LeftToolbar';
import { NewProjectSetup } from './components/NewProjectSetup';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProjectsModal } from './components/ProjectsModal';
import { InspectorTabId, RightInspector } from './components/RightInspector';
import { ScreenSheetsModal } from './components/ScreenSheetsModal';
import { Timeline } from './components/Timeline';
import { TopBar } from './components/TopBar';
import {
  AnimationProject,
  ArtThemeId,
  AudioTrackData,
  AutoTraceMode,
  BonePose,
  BrushSettings,
  CurveNode,
  CurvePathSettings,
  FloatingMedia,
  FontMoodId,
  FrameData,
  HistorySnapshot,
  Layer,
  OnionSkinSettings,
  PuppetBone,
  PuppetRig,
  RigInteractionMode,
  ShapeSettings,
  StageGridSettings,
  ToolType,
  TraceReference,
  VisemeType,
  WorkbenchTexture,
  WorkspaceLayout,
} from './types/animation';
import {
  ART_THEMES,
  FONT_MOODS,
  STORAGE_FONT_KEY,
  STORAGE_TEXTURE_KEY,
  STORAGE_THEME_KEY,
  applyArtAtmosphere,
  getArtTheme,
} from './utils/themes';
import {
  analyzeAudioToVisemes,
  decodeAudioDataUrl,
  generateDemoVoiceTrack,
  getAudioContext,
  processUploadedAudioFile,
} from './utils/audio';
import { drawVisemeMouth, loadImage } from './utils/drawing';
import {
  ImportedMediaAsset,
  generateAnimatedStickerAsset,
  importMediaFile,
} from './utils/mediaImporter';
import { autoTraceImageToLayerDataUrl } from './utils/imageTracer';
import {
  smoothAllCurveNodes,
  toggleCurveNodeCornerSmooth,
} from './utils/curveTracing';
import {
  PuppetMotionPresetId,
  PuppetTemplateId,
  buildMotionCycleKeyframes,
  createPuppetFromTemplate,
} from './utils/puppetTemplates';
import {
  IDENTITY_BONE_POSE,
  applyBoneTransformToContext,
  computeRigWorldTransforms,
  frameHasRigKeyframe,
  getInterpolatedRigPose,
  normalizeAngleDeg,
  resolveCelUrlForFrameLayer,
} from './utils/rigging';
import { ScreenSheetPreset } from './utils/screenSheets';
import { createBlankProject } from './utils/starterProject';
import {
  DeviceFileHandleLike,
  clearLastActiveProjectId,
  deleteProjectFromDB,
  getLastActiveProjectId,
  listProjectsFromDB,
  loadProjectFromDB,
  saveProjectToDB,
  saveProjectToPersonalDevice,
} from './utils/storage';

const MAX_HISTORY = 40;

function cloneRigs(rigs?: PuppetRig[]): PuppetRig[] | undefined {
  if (!rigs) return undefined;
  return rigs.map((r) => ({
    ...r,
    bones: r.bones.map((b) => ({ ...b })),
    keyframes: Object.fromEntries(
      Object.entries(r.keyframes).map(([fid, framePose]) => [
        fid,
        Object.fromEntries(Object.entries(framePose).map(([bid, bp]) => [bid, { ...bp }])),
      ])
    ),
  }));
}

export default function App() {
  const [project, setProject] = useState<AnimationProject | null>(null);
  const [currentFrameIndex, setCurrentFrameIndex] = useState<number>(0);
  const [activeLayerId, setActiveLayerId] = useState<string>('');

  // History stacks
  const [past, setPast] = useState<HistorySnapshot[]>([]);
  const [future, setFuture] = useState<HistorySnapshot[]>([]);

  // Tool & Stage UI states
  const [activeTool, setActiveTool] = useState<ToolType>('pen');
  const [brush, setBrush] = useState<BrushSettings>({
    preset: 'ink',
    size: 8,
    opacity: 1,
    color: '#1E293B',
    smoothing: 0.4,
    followMouse: false,
  });
  const [shape, setShape] = useState<ShapeSettings>({
    kind: 'ellipse',
    filled: false,
    strokeWidth: 5,
  });
  const [recentColors, setRecentColors] = useState<string[]>(['#1E293B', '#FF5A36', '#34D399']);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [loop, setLoop] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [gridSettings, setGridSettings] = useState<StageGridSettings>(() => {
    try {
      const saved = localStorage.getItem('celdraft_stage_grid');
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<StageGridSettings>;
        return {
          style:
            parsed.style === 'square' || parsed.style === 'field' || parsed.style === 'thirds'
              ? parsed.style
              : 'square',
          cellSize:
            typeof parsed.cellSize === 'number' && parsed.cellSize >= 16 && parsed.cellSize <= 128
              ? parsed.cellSize
              : 48,
          opacity:
            typeof parsed.opacity === 'number' && parsed.opacity >= 0.15 && parsed.opacity <= 0.85
              ? parsed.opacity
              : 0.48,
          showDiagonals: Boolean(parsed.showDiagonals),
        };
      }
    } catch {
      // Ignore storage errors
    }
    return { style: 'square', cellSize: 48, opacity: 0.48, showDiagonals: false };
  });
  useEffect(() => {
    try {
      localStorage.setItem('celdraft_stage_grid', JSON.stringify(gridSettings));
    } catch {
      // Ignore storage errors
    }
  }, [gridSettings]);
  const [showSafeZones, setShowSafeZones] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(0.72);
  const [autoFitZoom, setAutoFitZoom] = useState<boolean>(true);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const [copiedFrame, setCopiedFrame] = useState<FrameData | null>(null);
  const [uploadedMedia, setUploadedMedia] = useState<ImportedMediaAsset[]>([]);
  const [floatingMedia, setFloatingMedia] = useState<FloatingMedia | null>(null);
  const [isImportingMedia, setIsImportingMedia] = useState<boolean>(false);
  const [isTracingImage, setIsTracingImage] = useState<boolean>(false);
  const [curveNodes, setCurveNodes] = useState<CurveNode[]>([]);
  const [selectedCurveNodeId, setSelectedCurveNodeId] = useState<string | null>(null);
  const [curveSettings, setCurveSettings] = useState<CurvePathSettings>({
    mode: 'draw',
    strokeWidth: 4,
    closed: false,
    fillClosed: false,
    autoCurve: true,
  });
  const [commitCurveSignal, setCommitCurveSignal] = useState<number>(0);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [showProjectsModal, setShowProjectsModal] = useState<boolean>(false);
  const [showSheetsModal, setShowSheetsModal] = useState<boolean>(false);
  const [showDesktopModal, setShowDesktopModal] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [layout, setLayout] = useState<WorkspaceLayout>(() => {
    try {
      const saved = localStorage.getItem('celdraft_workspace_layout');
      if (saved === 'studio' || saved === 'storyboard' || saved === 'focus' || saved === 'mirrored') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'studio';
  });
  const [artTheme, setArtTheme] = useState<ArtThemeId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY) as ArtThemeId | null;
      if (saved && ART_THEMES.some((t) => t.id === saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'sumi-paper';
  });
  const [fontMood, setFontMood] = useState<FontMoodId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_FONT_KEY) as FontMoodId | null;
      if (saved && FONT_MOODS.some((f) => f.id === saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'atelier-serif';
  });
  const [workbenchTexture, setWorkbenchTexture] = useState<WorkbenchTexture>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TEXTURE_KEY) as WorkbenchTexture | null;
      if (saved === 'dots' || saved === 'grid' || saved === 'clean') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'grid';
  });
  const [focusInspectorOpen, setFocusInspectorOpen] = useState<boolean>(false);
  const [storyboardRightTab, setStoryboardRightTab] = useState<'frames' | 'inspector'>('frames');
  const [rigMode, setRigMode] = useState<RigInteractionMode>('pose');
  const [activeRigId, setActiveRigId] = useState<string | null>(null);
  const [selectedBoneId, setSelectedBoneId] = useState<string | null>(null);
  const [autoKeyRig, setAutoKeyRig] = useState<boolean>(true);
  const [showBonesAlways, setShowBonesAlways] = useState<boolean>(false);
  const [requestedInspectorTab, setRequestedInspectorTab] = useState<InspectorTabId | null>(null);
  const [viewMode, setViewMode] = useState<'landing' | 'new-project' | 'studio'>('landing');
  const [hasSavedProjects, setHasSavedProjects] = useState<boolean>(false);
  const [pendingPreset, setPendingPreset] = useState<
    | {
        name?: string;
        width?: number;
        height?: number;
        fps?: number;
        screenSheetId?: string;
        layout?: WorkspaceLayout;
      }
    | undefined
  >(undefined);

  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const deviceFileHandleRef = useRef<DeviceFileHandleLike | null>(null);
  const lastDeviceSavedRef = useRef<AnimationProject | null>(null);
  const [deviceDirty, setDeviceDirty] = useState<boolean>(false);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const fitCanvasToViewport = useCallback(
    (w: number, h: number, targetLayout: WorkspaceLayout = layout) => {
      const stageEl = document.querySelector('[data-canvas-viewport]') as HTMLElement | null;
      const sideReserve = targetLayout === 'focus' ? 96 : targetLayout === 'storyboard' ? 560 : 520;
      const vertReserve = targetLayout === 'focus' ? 196 : targetLayout === 'storyboard' ? 84 : 280;
      const availW = stageEl
        ? Math.max(180, stageEl.clientWidth - 48)
        : Math.max(240, window.innerWidth - sideReserve);
      const availH = stageEl
        ? Math.max(180, stageEl.clientHeight - 48)
        : Math.max(200, window.innerHeight - vertReserve);
      const ratio = Math.min(availW / w, availH / h, 1);
      setZoom(Math.max(0.1, +ratio.toFixed(2)));
      setPan({ x: 0, y: 0 });
    },
    [layout]
  );

  // Refit drawing canvas automatically when browser window resizes (while auto-fit is active)
  useEffect(() => {
    if (viewMode !== 'studio' || !project || !autoFitZoom) return;
    const onResize = () => {
      fitCanvasToViewport(project.width, project.height);
    };
    window.addEventListener('resize', onResize);
    // Also refit once immediately after studio mounts so [data-canvas-viewport] is measured accurately
    const raf = requestAnimationFrame(onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(raf);
    };
  }, [viewMode, project?.width, project?.height, autoFitZoom, fitCanvasToViewport]);

  // Apply Art Theme, Display Font & Workbench Surface CSS tokens to document root
  useEffect(() => {
    applyArtAtmosphere(artTheme, fontMood, workbenchTexture);
  }, [artTheme, fontMood, workbenchTexture]);

  const handleChangeArtTheme = useCallback((nextThemeId: ArtThemeId) => {
    const theme = getArtTheme(nextThemeId);
    setArtTheme(nextThemeId);
    setFontMood(theme.defaultFont);
    setWorkbenchTexture(theme.defaultTexture);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, nextThemeId);
      localStorage.setItem(STORAGE_FONT_KEY, theme.defaultFont);
      localStorage.setItem(STORAGE_TEXTURE_KEY, theme.defaultTexture);
    } catch {
      // ignore
    }
  }, []);

  const handleChangeFontMood = useCallback((nextFont: FontMoodId) => {
    setFontMood(nextFont);
    try {
      localStorage.setItem(STORAGE_FONT_KEY, nextFont);
    } catch {
      // ignore
    }
  }, []);

  const handleChangeWorkbenchTexture = useCallback((nextTexture: WorkbenchTexture) => {
    setWorkbenchTexture(nextTexture);
    try {
      localStorage.setItem(STORAGE_TEXTURE_KEY, nextTexture);
    } catch {
      // ignore
    }
  }, []);

  const handleChangeLayout = useCallback(
    (nextLayout: WorkspaceLayout) => {
      setLayout(nextLayout);
      setFocusInspectorOpen(false);
      setAutoFitZoom(true);
      try {
        localStorage.setItem('celdraft_workspace_layout', nextLayout);
      } catch {
        // ignore
      }
      if (project) {
        requestAnimationFrame(() => fitCanvasToViewport(project.width, project.height, nextLayout));
      }
    },
    [project, fitCanvasToViewport]
  );

  const handleChangeStage = useCallback(
    (patch: {
      width?: number;
      height?: number;
      backgroundColor?: string;
      screenSheetId?: string;
      fps?: number;
    }) => {
      setProject((prev) => {
        if (!prev) return prev;
        const nextW = patch.width ?? prev.width;
        const nextH = patch.height ?? prev.height;
        if (patch.width !== undefined || patch.height !== undefined) {
          setAutoFitZoom(true);
          requestAnimationFrame(() => fitCanvasToViewport(nextW, nextH));
        }
        return { ...prev, ...patch };
      });
    },
    [fitCanvasToViewport]
  );

  // Load initial project from IndexedDB or create starter project
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const all = await listProjectsFromDB();
        const nonStarter = [];
        for (const item of all) {
          if (item.id.startsWith('proj_starter_')) {
            await deleteProjectFromDB(item.id).catch(() => undefined);
          } else {
            nonStarter.push(item);
          }
        }
        if (mounted) {
          setHasSavedProjects(nonStarter.length > 0);
        }
        const lastId = getLastActiveProjectId();
        let loaded: AnimationProject | null = null;
        if (lastId && !lastId.startsWith('proj_starter_')) {
          loaded = await loadProjectFromDB(lastId);
        }
        if (!loaded && nonStarter.length > 0) {
          loaded = nonStarter[0];
        }
        if (!loaded) {
          loaded = createBlankProject('Untitled Animation', 960, 540, 12, '#FAF9F6');
          await saveProjectToDB(loaded);
        }
        if (!mounted) return;
        setProject(loaded);
        setCurrentFrameIndex(0);
        setActiveLayerId(loaded.layers[loaded.layers.length - 1]?.id || '');
        fitCanvasToViewport(loaded.width, loaded.height);
      } catch {
        const fallback = createBlankProject('Untitled Animation', 960, 540, 12, '#FAF9F6');
        if (!mounted) return;
        setProject(fallback);
        setCurrentFrameIndex(0);
        setActiveLayerId(fallback.layers[fallback.layers.length - 1]?.id || '');
        fitCanvasToViewport(fallback.width, fallback.height);
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, [fitCanvasToViewport]);

  useEffect(() => {
    setFloatingMedia(null);
  }, [project?.id]);

  useEffect(() => {
    setCurveNodes([]);
    setSelectedCurveNodeId(null);
    setCurveSettings((prev) => ({ ...prev, closed: false }));
  }, [project?.id, currentFrameIndex, activeLayerId]);

  // Keep activeRigId and selectedBoneId synchronized with current project rigs
  useEffect(() => {
    const rigs = project?.rigs || [];
    if (rigs.length === 0) {
      if (activeRigId !== null) setActiveRigId(null);
      if (selectedBoneId !== null) setSelectedBoneId(null);
      return;
    }
    const found = rigs.find((r) => r.id === activeRigId) || rigs[0];
    if (found.id !== activeRigId) {
      setActiveRigId(found.id);
      setSelectedBoneId(found.bones[0]?.id || null);
      return;
    }
    if (selectedBoneId && !found.bones.some((b) => b.id === selectedBoneId)) {
      setSelectedBoneId(found.bones[0]?.id || null);
    }
  }, [project?.rigs, activeRigId, selectedBoneId]);

  // Decode project audio buffer whenever project.audio changes
  useEffect(() => {
    let cancelled = false;
    if (!project?.audio?.dataUrl) {
      audioBufferRef.current = null;
      return;
    }
    decodeAudioDataUrl(project.audio.dataUrl)
      .then((buf) => {
        if (!cancelled) audioBufferRef.current = buf;
      })
      .catch(() => {
        if (!cancelled) audioBufferRef.current = null;
      });
    return () => {
      cancelled = true;
    };
  }, [project?.audio?.dataUrl]);

  // Debounced autosave to IndexedDB (skipped in Private Device-Only mode so others cannot access it)
  useEffect(() => {
    if (!project) return;
    if (project.storageScope === 'device-only') {
      if (lastDeviceSavedRef.current !== project) {
        setDeviceDirty(true);
      }
      setSaveStatus('saved');
      return;
    }
    setSaveStatus('saving');
    const timer = window.setTimeout(async () => {
      await saveProjectToDB(project).catch(() => undefined);
      setSaveStatus('saved');
    }, 550);
    return () => window.clearTimeout(timer);
  }, [project]);

  // Warn before closing tab if Private Device-Only project has unsaved edits
  useEffect(() => {
    if (project?.storageScope !== 'device-only' || !deviceDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [project?.storageScope, deviceDirty]);

  const handleSaveToPersonalDevice = useCallback(async () => {
    if (!project) return;
    try {
      const res = await saveProjectToPersonalDevice(project, deviceFileHandleRef.current);
      if (res.cancelled) return;
      deviceFileHandleRef.current = res.handle;
      lastDeviceSavedRef.current = project;
      setDeviceDirty(false);
      notify(
        res.method === 'picker'
          ? `Saved privately to "${res.filename}" on your device`
          : `Downloaded "${res.filename}" to your personal device`
      );
    } catch {
      notify('Could not save project file to personal device.');
    }
  }, [project, notify]);

  const handleToggleStorageScope = useCallback(async () => {
    if (!project) return;
    const currentlyPrivate = project.storageScope === 'device-only';
    if (!currentlyPrivate) {
      const res = await saveProjectToPersonalDevice(
        { ...project, storageScope: 'device-only' },
        deviceFileHandleRef.current
      );
      if (res.cancelled) return;
      deviceFileHandleRef.current = res.handle;
      await deleteProjectFromDB(project.id).catch(() => undefined);
      clearLastActiveProjectId();
      const updated: AnimationProject = { ...project, storageScope: 'device-only' };
      lastDeviceSavedRef.current = updated;
      setDeviceDirty(false);
      setProject(updated);
      notify(
        `Saved "${res.filename}" to your device & removed copy from browser so others cannot steal it.`
      );
    } else {
      const updated: AnimationProject = { ...project, storageScope: 'browser' };
      setProject(updated);
      await saveProjectToDB(updated).catch(() => undefined);
      setHasSavedProjects(true);
      setDeviceDirty(false);
      notify('Browser autosave enabled for this project.');
    }
  }, [project, notify]);

  const handleSaveCurrentAndRemoveFromBrowser = useCallback(async () => {
    if (!project) return;
    const updated: AnimationProject = { ...project, storageScope: 'device-only' };
    const res = await saveProjectToPersonalDevice(updated, deviceFileHandleRef.current);
    if (res.cancelled) return;
    deviceFileHandleRef.current = res.handle;
    await deleteProjectFromDB(project.id).catch(() => undefined);
    clearLastActiveProjectId();
    lastDeviceSavedRef.current = updated;
    setDeviceDirty(false);
    setProject(updated);
    notify(`Saved "${res.filename}" to personal device & scrubbed browser copy.`);
  }, [project, notify]);

  // Helper to push undo snapshot before mutating frames/layers/rigs
  const pushHistory = useCallback(
    (proj: AnimationProject) => {
      const snap: HistorySnapshot = {
        layers: proj.layers.map((l) => ({ ...l })),
        frames: proj.frames.map((f) => ({ ...f, cels: { ...f.cels } })),
        rigs: cloneRigs(proj.rigs),
        currentFrameIndex,
        activeLayerId,
      };
      setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), snap]);
      setFuture([]);
    },
    [currentFrameIndex, activeLayerId]
  );

  const handleUndo = useCallback(() => {
    if (!project || past.length === 0) return;
    const prevSnap = past[past.length - 1];
    const currentSnap: HistorySnapshot = {
      layers: project.layers.map((l) => ({ ...l })),
      frames: project.frames.map((f) => ({ ...f, cels: { ...f.cels } })),
      rigs: cloneRigs(project.rigs),
      currentFrameIndex,
      activeLayerId,
    };
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [currentSnap, ...f]);
    setProject((p) =>
      p
        ? {
            ...p,
            layers: prevSnap.layers,
            frames: prevSnap.frames,
            rigs: cloneRigs(prevSnap.rigs),
          }
        : p
    );
    setCurrentFrameIndex(Math.min(prevSnap.currentFrameIndex, prevSnap.frames.length - 1));
    setActiveLayerId(prevSnap.activeLayerId);
  }, [project, past, currentFrameIndex, activeLayerId]);

  const handleRedo = useCallback(() => {
    if (!project || future.length === 0) return;
    const nextSnap = future[0];
    const currentSnap: HistorySnapshot = {
      layers: project.layers.map((l) => ({ ...l })),
      frames: project.frames.map((f) => ({ ...f, cels: { ...f.cels } })),
      rigs: cloneRigs(project.rigs),
      currentFrameIndex,
      activeLayerId,
    };
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, currentSnap]);
    setProject((p) =>
      p
        ? {
            ...p,
            layers: nextSnap.layers,
            frames: nextSnap.frames,
            rigs: cloneRigs(nextSnap.rigs),
          }
        : p
    );
    setCurrentFrameIndex(Math.min(nextSnap.currentFrameIndex, nextSnap.frames.length - 1));
    setActiveLayerId(nextSnap.activeLayerId);
  }, [project, future, currentFrameIndex, activeLayerId]);

  // Stop audio playback helper
  const stopAudioSource = useCallback(() => {
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
      } catch {
        // Ignore already stopped
      }
      audioSourceRef.current.disconnect();
      audioSourceRef.current = null;
    }
  }, []);

  // Playback engine (frames + synchronized audio)
  useEffect(() => {
    if (!isPlaying || !project) {
      stopAudioSource();
      return;
    }

    let rafId = 0;
    let idx = currentFrameIndex;
    let lastTick = performance.now();

    // Start synchronized audio if present
    if (project.audio && !project.audio.muted && audioBufferRef.current) {
      try {
        const ctx = getAudioContext();
        const src = ctx.createBufferSource();
        src.buffer = audioBufferRef.current;
        src.loop = loop;
        const gain = ctx.createGain();
        gain.gain.value = project.audio.volume;
        src.connect(gain);
        gain.connect(ctx.destination);

        // Compute offset in seconds up to currentFrameIndex
        let offsetFrames = 0;
        for (let i = 0; i < idx; i++) {
          offsetFrames += project.frames[i]?.hold || 1;
        }
        const offsetSec = (offsetFrames / project.fps) % audioBufferRef.current.duration;
        src.start(0, offsetSec);
        audioSourceRef.current = src;
      } catch {
        // Ignore audio context autoplay restrictions
      }
    }

    const step = (now: number) => {
      const currentFrame = project.frames[idx];
      const frameDurationMs = (1000 / project.fps) * (currentFrame?.hold || 1);
      if (now - lastTick >= frameDurationMs) {
        lastTick = now;
        if (idx + 1 < project.frames.length) {
          idx += 1;
          setCurrentFrameIndex(idx);
        } else if (loop) {
          idx = 0;
          setCurrentFrameIndex(0);
        } else {
          setIsPlaying(false);
          return;
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      stopAudioSource();
    };
  }, [isPlaying, project?.fps, project?.frames, project?.audio, loop, stopAudioSource]);

  const handleTogglePlay = useCallback(() => {
    if (!isPlaying && project) {
      if (project.frames.length <= 1 && !project.audio) {
        notify('Only 1 frame in timeline — click + Frame to add frames to animate.');
      } else if (!loop && currentFrameIndex >= project.frames.length - 1) {
        setCurrentFrameIndex(0);
      }
    }
    setIsPlaying((p) => !p);
  }, [isPlaying, project, loop, currentFrameIndex, notify]);

  const handleStepFrame = useCallback(
    (delta: number) => {
      if (!project) return;
      setIsPlaying(false);
      setCurrentFrameIndex((idx) => {
        const next = idx + delta;
        if (next < 0) return project.frames.length - 1;
        if (next >= project.frames.length) return 0;
        return next;
      });
    },
    [project]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveToPersonalDevice();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else if (activeTool === 'curve' && curveNodes.length > 0) {
          setCurveNodes((prev) => {
            const next = prev.slice(0, -1);
            setSelectedCurveNodeId(next[next.length - 1]?.id || null);
            if (next.length < 3) {
              setCurveSettings((s) => ({ ...s, closed: false }));
            }
            return next;
          });
        } else {
          handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      switch (e.key.toLowerCase()) {
        case ' ':
          // Only toggle playback on Space tap if not holding pan? Let's use Enter or P, or Space when not drawing
          break;
        case 'p':
          e.preventDefault();
          handleTogglePlay();
          break;
        case ',':
        case 'arrowleft':
          e.preventDefault();
          handleStepFrame(-1);
          break;
        case '.':
        case 'arrowright':
          e.preventDefault();
          handleStepFrame(1);
          break;
        case 'b':
          setActiveTool('pen');
          break;
        case 'c':
          setActiveTool('curve');
          break;
        case 'e':
          setActiveTool('eraser');
          break;
        case 'f':
          setActiveTool('fill');
          break;
        case 's':
          setActiveTool('select');
          break;
        case 'u':
          setActiveTool('shape');
          break;
        case 't':
          setActiveTool('text');
          break;
        case 'm':
          setActiveTool('media');
          break;
        case 'l':
          setActiveTool('trace');
          break;
        case 'i':
          setActiveTool('eyedropper');
          break;
        case 'r':
          setActiveTool('rig');
          break;
        case 'h':
          setActiveTool('pan');
          break;
        case 'enter':
          if (activeTool === 'curve' && curveNodes.length >= 2) {
            e.preventDefault();
            setCommitCurveSignal((s) => s + 1);
          }
          break;
        case 'backspace':
        case 'delete':
          if (activeTool === 'curve' && curveNodes.length > 0) {
            e.preventDefault();
            setCurveNodes((prev) => {
              if (prev.length === 0) return prev;
              const removeIdx = selectedCurveNodeId
                ? prev.findIndex((n) => n.id === selectedCurveNodeId)
                : prev.length - 1;
              const idx = removeIdx === -1 ? prev.length - 1 : removeIdx;
              const next = prev.filter((_, i) => i !== idx);
              const nextSel = next[Math.min(idx, next.length - 1)]?.id || null;
              setSelectedCurveNodeId(nextSel);
              if (next.length < 3) {
                setCurveSettings((s) => ({ ...s, closed: false }));
              }
              return next;
            });
          }
          break;
        case 'escape':
          if (floatingMedia) {
            setFloatingMedia(null);
          } else if (activeTool === 'curve' && curveNodes.length > 0) {
            setCurveNodes([]);
            setSelectedCurveNodeId(null);
            setCurveSettings((s) => ({ ...s, closed: false }));
          }
          break;
        case 'o':
          setProject((p) =>
            p ? { ...p, onionSkin: { ...p.onionSkin, enabled: !p.onionSkin.enabled } } : p
          );
          break;
        case 'g':
          setShowGrid((g) => !g);
          break;
        case '[':
          setBrush((b) => ({ ...b, size: Math.max(1, b.size - 2) }));
          break;
        case ']':
          setBrush((b) => ({ ...b, size: Math.min(80, b.size + 2) }));
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleTogglePlay,
    handleStepFrame,
    handleSaveToPersonalDevice,
    floatingMedia,
    activeTool,
    curveNodes.length,
    selectedCurveNodeId,
  ]);

  // Cel commit from CanvasStage
  const handleCommitCel = useCallback(
    (layerId: string, dataUrl: string) => {
      setProject((prev) => {
        if (!prev) return prev;
        pushHistory(prev);
        const nextFrames = prev.frames.map((frame, idx) =>
          idx === currentFrameIndex
            ? { ...frame, cels: { ...frame.cels, [layerId]: dataUrl } }
            : frame
        );
        return { ...prev, frames: nextFrames };
      });
    },
    [currentFrameIndex, pushHistory]
  );

  // Brush & Recent Color tracking
  const handleChangeBrush = useCallback((patch: Partial<BrushSettings>) => {
    setBrush((b) => ({ ...b, ...patch }));
    if (patch.color) {
      const col = patch.color;
      setRecentColors((prev) => [col, ...prev.filter((c) => c.toLowerCase() !== col.toLowerCase())].slice(0, 8));
    }
  }, []);

  // Frame Manager operations
  const handleAddFrame = () => {
    if (!project) return;
    pushHistory(project);
    const newFrame: FrameData = {
      id: `frame_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      cels: {},
    };
    const nextFrames = [...project.frames];
    nextFrames.splice(currentFrameIndex + 1, 0, newFrame);
    setProject({ ...project, frames: nextFrames });
    setCurrentFrameIndex(currentFrameIndex + 1);
  };

  const handleDuplicateFrame = (index: number) => {
    if (!project) return;
    pushHistory(project);
    const src = project.frames[index];
    const dup: FrameData = {
      id: `frame_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      cels: { ...src.cels },
      viseme: src.viseme,
      hold: src.hold,
    };
    const nextFrames = [...project.frames];
    nextFrames.splice(index + 1, 0, dup);
    const nextRigs = project.rigs?.map((r) => {
      if (!r.keyframes[src.id]) return r;
      const clonedPose = Object.fromEntries(
        Object.entries(r.keyframes[src.id]).map(([bid, bp]) => [bid, { ...bp }])
      );
      return {
        ...r,
        keyframes: { ...r.keyframes, [dup.id]: clonedPose },
      };
    });
    setProject({ ...project, frames: nextFrames, rigs: nextRigs });
    setCurrentFrameIndex(index + 1);
    notify('Frame duplicated');
  };

  const handleDeleteFrame = (index: number) => {
    if (!project || project.frames.length <= 1) return;
    pushHistory(project);
    const deletedId = project.frames[index]?.id;
    const nextFrames = project.frames.filter((_, i) => i !== index);
    const nextRigs = project.rigs?.map((r) => {
      if (!deletedId || !r.keyframes[deletedId]) return r;
      const nextKf = { ...r.keyframes };
      delete nextKf[deletedId];
      return { ...r, keyframes: nextKf };
    });
    setProject({ ...project, frames: nextFrames, rigs: nextRigs });
    setCurrentFrameIndex(Math.min(index, nextFrames.length - 1));
  };

  const handleMoveFrame = (index: number, delta: number) => {
    if (!project) return;
    const target = index + delta;
    if (target < 0 || target >= project.frames.length) return;
    pushHistory(project);
    const nextFrames = [...project.frames];
    const [moved] = nextFrames.splice(index, 1);
    nextFrames.splice(target, 0, moved);
    setProject({ ...project, frames: nextFrames });
    setCurrentFrameIndex(target);
  };

  const handleCopyFrame = (index: number) => {
    if (!project) return;
    setCopiedFrame({
      ...project.frames[index],
      cels: { ...project.frames[index].cels },
    });
    notify(`Copied frame ${index + 1}`);
  };

  const handlePasteFrame = (index: number) => {
    if (!project || !copiedFrame) return;
    pushHistory(project);
    const pasted: FrameData = {
      id: `frame_${Date.now()}`,
      cels: { ...copiedFrame.cels },
      viseme: copiedFrame.viseme,
      hold: copiedFrame.hold,
    };
    const nextFrames = [...project.frames];
    nextFrames.splice(index + 1, 0, pasted);
    setProject({ ...project, frames: nextFrames });
    setCurrentFrameIndex(index + 1);
    notify('Pasted frame');
  };

  const handleSetFrameHold = (index: number, hold: number) => {
    if (!project) return;
    pushHistory(project);
    const nextFrames = project.frames.map((f, i) => (i === index ? { ...f, hold } : f));
    setProject({ ...project, frames: nextFrames });
  };

  // Layer Manager operations
  const handleAddLayer = () => {
    if (!project) return;
    pushHistory(project);
    const newLayer: Layer = {
      id: `layer_${Date.now()}`,
      name: `Layer ${project.layers.length + 1}`,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
    };
    setProject({ ...project, layers: [...project.layers, newLayer] });
    setActiveLayerId(newLayer.id);
  };

  const handleDuplicateLayer = (id: string) => {
    if (!project) return;
    const idx = project.layers.findIndex((l) => l.id === id);
    if (idx === -1) return;
    pushHistory(project);
    const orig = project.layers[idx];
    const newId = `layer_${Date.now()}`;
    const copy: Layer = { ...orig, id: newId, name: `${orig.name} Copy` };
    const nextLayers = [...project.layers];
    nextLayers.splice(idx + 1, 0, copy);
    const nextFrames = project.frames.map((f) => ({
      ...f,
      cels: f.cels[id] ? { ...f.cels, [newId]: f.cels[id] } : { ...f.cels },
    }));
    setProject({ ...project, layers: nextLayers, frames: nextFrames });
    setActiveLayerId(newId);
  };

  const handleDeleteLayer = (id: string) => {
    if (!project || project.layers.length <= 1) return;
    pushHistory(project);
    const idx = project.layers.findIndex((l) => l.id === id);
    const nextLayers = project.layers.filter((l) => l.id !== id);
    const nextFrames = project.frames.map((f) => {
      const cels = { ...f.cels };
      delete cels[id];
      return { ...f, cels };
    });
    const nextRigs = project.rigs?.map((r) => ({
      ...r,
      bones: r.bones.map((b) => (b.layerId === id ? { ...b, layerId: undefined } : b)),
    }));
    setProject({ ...project, layers: nextLayers, frames: nextFrames, rigs: nextRigs });
    if (activeLayerId === id) {
      setActiveLayerId(nextLayers[Math.max(0, idx - 1)]?.id || nextLayers[0].id);
    }
  };

  const handleUpdateLayer = (id: string, patch: Partial<Layer>) => {
    if (!project) return;
    setProject({
      ...project,
      layers: project.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  };

  const handleMoveLayer = (id: string, direction: 'up' | 'down') => {
    if (!project) return;
    const idx = project.layers.findIndex((l) => l.id === id);
    const target = direction === 'up' ? idx + 1 : idx - 1;
    if (idx === -1 || target < 0 || target >= project.layers.length) return;
    pushHistory(project);
    const nextLayers = [...project.layers];
    const [moved] = nextLayers.splice(idx, 1);
    nextLayers.splice(target, 0, moved);
    setProject({ ...project, layers: nextLayers });
  };

  const handleMergeLayerDown = async (id: string) => {
    if (!project) return;
    const idx = project.layers.findIndex((l) => l.id === id);
    if (idx <= 0) return;
    const topLayer = project.layers[idx];
    const bottomLayer = project.layers[idx - 1];
    pushHistory(project);

    const nextFrames: FrameData[] = [];
    const canvas = document.createElement('canvas');
    canvas.width = project.width;
    canvas.height = project.height;
    const ctx = canvas.getContext('2d')!;

    for (const frame of project.frames) {
      ctx.clearRect(0, 0, project.width, project.height);
      const bottomUrl = frame.cels[bottomLayer.id];
      if (bottomUrl) {
        const bImg = await loadImage(bottomUrl).catch(() => null);
        if (bImg) ctx.drawImage(bImg, 0, 0, project.width, project.height);
      }
      const topUrl = frame.cels[topLayer.id];
      if (topUrl) {
        const tImg = await loadImage(topUrl).catch(() => null);
        if (tImg) {
          ctx.save();
          ctx.globalAlpha = topLayer.opacity;
          ctx.globalCompositeOperation = topLayer.blendMode;
          ctx.drawImage(tImg, 0, 0, project.width, project.height);
          ctx.restore();
        }
      }
      const cels = { ...frame.cels };
      delete cels[topLayer.id];
      cels[bottomLayer.id] = canvas.toDataURL('image/png');
      nextFrames.push({ ...frame, cels });
    }

    const nextLayers = project.layers.filter((l) => l.id !== topLayer.id);
    setProject({ ...project, layers: nextLayers, frames: nextFrames });
    setActiveLayerId(bottomLayer.id);
    notify(`Merged "${topLayer.name}" down`);
  };

  // Puppet Rigging & Bone Animation Handlers
  const handleOpenRigInspector = useCallback(() => {
    setRequestedInspectorTab('rig');
    if (layout === 'focus') setFocusInspectorOpen(true);
    if (layout === 'storyboard') setStoryboardRightTab('inspector');
  }, [layout]);

  const handleSpawnPuppet = useCallback(
    (template: PuppetTemplateId) => {
      if (!project) return;
      pushHistory(project);
      const { layers: puppetLayers, cels: puppetCels, rig } = createPuppetFromTemplate(
        template,
        project.width,
        project.height
      );
      const nextLayers = [...project.layers, ...puppetLayers];
      const nextFrames = project.frames.map((f, idx) =>
        idx === 0 ? { ...f, cels: { ...f.cels, ...puppetCels } } : f
      );
      const nextRigs = [...(project.rigs || []), rig];
      setProject({
        ...project,
        layers: nextLayers,
        frames: nextFrames,
        rigs: nextRigs,
      });
      setActiveRigId(rig.id);
      setSelectedBoneId(rig.bones[0]?.id || null);
      setActiveLayerId(puppetLayers[puppetLayers.length - 1]?.id || activeLayerId);
      setActiveTool('rig');
      handleOpenRigInspector();
      const label =
        template === 'character'
          ? 'Studio Character'
          : template === 'mecha'
          ? 'Articulated Bot'
          : 'Custom Blank Rig';
      notify(`Added "${label}" (${rig.bones.length} bones) — drag joints on stage to pose!`);
    },
    [project, pushHistory, activeLayerId, handleOpenRigInspector, notify]
  );

  const handleUpdateRig = useCallback(
    (rigId: string, patch: Partial<PuppetRig>) => {
      if (!project) return;
      pushHistory(project);
      setProject({
        ...project,
        rigs: (project.rigs || []).map((r) => (r.id === rigId ? { ...r, ...patch } : r)),
      });
    },
    [project, pushHistory]
  );

  const handleDeleteRig = useCallback(
    (rigId: string) => {
      if (!project) return;
      pushHistory(project);
      const nextRigs = (project.rigs || []).filter((r) => r.id !== rigId);
      setProject({ ...project, rigs: nextRigs });
      if (activeRigId === rigId) {
        const next = nextRigs[0] || null;
        setActiveRigId(next ? next.id : null);
        setSelectedBoneId(next?.bones[0]?.id || null);
      }
      notify('Removed puppet rig');
    },
    [project, pushHistory, activeRigId, notify]
  );

  const handleBeginRigDrag = useCallback(() => {
    if (!project) return;
    pushHistory(project);
  }, [project, pushHistory]);

  const handleUpdateBonePose = useCallback(
    (rigId: string, patches: Record<string, Partial<BonePose>>) => {
      setProject((prev) => {
        if (!prev) return prev;
        const currentFrame = prev.frames[currentFrameIndex];
        if (!currentFrame) return prev;
        const nextRigs = (prev.rigs || []).map((rig) => {
          if (rig.id !== rigId) return rig;
          let targetFrameId = currentFrame.id;
          if (!autoKeyRig && !rig.keyframes[currentFrame.id]) {
            let foundPrior: string | null = null;
            for (let i = currentFrameIndex - 1; i >= 0; i--) {
              const fid = prev.frames[i].id;
              if (rig.keyframes[fid]) {
                foundPrior = fid;
                break;
              }
            }
            targetFrameId = foundPrior || prev.frames[0]?.id || currentFrame.id;
          }
          const targetIdx = Math.max(
            0,
            prev.frames.findIndex((f) => f.id === targetFrameId)
          );
          const interpolated = getInterpolatedRigPose(rig, prev.frames, targetIdx);
          const existingFrameKeys = rig.keyframes[targetFrameId] || {};
          const nextFrameKeys: Record<string, BonePose> = { ...existingFrameKeys };
          for (const [boneId, patch] of Object.entries(patches)) {
            const base = existingFrameKeys[boneId] || interpolated[boneId] || IDENTITY_BONE_POSE;
            nextFrameKeys[boneId] = {
              rotationDeg:
                patch.rotationDeg !== undefined
                  ? normalizeAngleDeg(patch.rotationDeg)
                  : base.rotationDeg,
              dx: patch.dx !== undefined ? patch.dx : base.dx,
              dy: patch.dy !== undefined ? patch.dy : base.dy,
              scale: patch.scale !== undefined ? patch.scale : base.scale ?? 1,
            };
          }
          return {
            ...rig,
            keyframes: {
              ...rig.keyframes,
              [targetFrameId]: nextFrameKeys,
            },
          };
        });
        return { ...prev, rigs: nextRigs };
      });
    },
    [currentFrameIndex, autoKeyRig]
  );

  const handleUpdateBoneRest = useCallback(
    (rigId: string, boneId: string, patch: Partial<PuppetBone>) => {
      setProject((prev) => {
        if (!prev) return prev;
        const nextRigs = (prev.rigs || []).map((rig) =>
          rig.id === rigId
            ? {
                ...rig,
                bones: rig.bones.map((b) => (b.id === boneId ? { ...b, ...patch } : b)),
              }
            : rig
        );
        return { ...prev, rigs: nextRigs };
      });
    },
    []
  );

  const handleCreateBone = useCallback(
    (rigId: string, boneData: Omit<PuppetBone, 'id'>) => {
      if (!project) return;
      pushHistory(project);
      const newBoneId = `bone_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newBone: PuppetBone = { ...boneData, id: newBoneId };
      setProject({
        ...project,
        rigs: (project.rigs || []).map((rig) =>
          rig.id === rigId ? { ...rig, bones: [...rig.bones, newBone] } : rig
        ),
      });
      setActiveRigId(rigId);
      setSelectedBoneId(newBoneId);
      notify(`Added bone "${newBone.name}"`);
    },
    [project, pushHistory, notify]
  );

  const handleDeleteBone = useCallback(
    (rigId: string, boneId: string) => {
      if (!project) return;
      const rig = (project.rigs || []).find((r) => r.id === rigId);
      if (!rig || rig.bones.length <= 1) {
        notify('A rig requires at least one root bone.');
        return;
      }
      const victim = rig.bones.find((b) => b.id === boneId);
      if (!victim) return;
      pushHistory(project);
      const nextBones = rig.bones
        .filter((b) => b.id !== boneId)
        .map((b) => (b.parentId === boneId ? { ...b, parentId: victim.parentId } : b));
      const nextKeyframes: typeof rig.keyframes = {};
      for (const [fid, framePose] of Object.entries(rig.keyframes)) {
        const cleaned = { ...framePose };
        delete cleaned[boneId];
        if (Object.keys(cleaned).length > 0) {
          nextKeyframes[fid] = cleaned;
        }
      }
      setProject({
        ...project,
        rigs: (project.rigs || []).map((r) =>
          r.id === rigId ? { ...r, bones: nextBones, keyframes: nextKeyframes } : r
        ),
      });
      if (selectedBoneId === boneId) {
        setSelectedBoneId(victim.parentId || nextBones[0]?.id || null);
      }
    },
    [project, pushHistory, selectedBoneId, notify]
  );

  const handleToggleRigKeyframe = useCallback(
    (rigId: string) => {
      if (!project) return;
      const frame = project.frames[currentFrameIndex];
      const rig = (project.rigs || []).find((r) => r.id === rigId);
      if (!frame || !rig) return;
      pushHistory(project);
      const hasKey = Boolean(
        rig.keyframes[frame.id] && Object.keys(rig.keyframes[frame.id]).length > 0
      );
      const nextKeyframes = { ...rig.keyframes };
      if (hasKey) {
        delete nextKeyframes[frame.id];
        notify(`Removed rig keyframe on page ${currentFrameIndex + 1}`);
      } else {
        const pose = getInterpolatedRigPose(rig, project.frames, currentFrameIndex);
        const snap: Record<string, BonePose> = {};
        for (const b of rig.bones) {
          snap[b.id] = { ...(pose[b.id] || IDENTITY_BONE_POSE) };
        }
        nextKeyframes[frame.id] = snap;
        notify(`Keyframed "${rig.name}" on page ${currentFrameIndex + 1}`);
      }
      setProject({
        ...project,
        rigs: (project.rigs || []).map((r) =>
          r.id === rigId ? { ...r, keyframes: nextKeyframes } : r
        ),
      });
    },
    [project, currentFrameIndex, pushHistory, notify]
  );

  const handleResetRigPose = useCallback(
    (rigId: string) => {
      if (!project) return;
      const frame = project.frames[currentFrameIndex];
      const rig = (project.rigs || []).find((r) => r.id === rigId);
      if (!frame || !rig) return;
      pushHistory(project);
      const resetPose: Record<string, BonePose> = {};
      for (const b of rig.bones) {
        resetPose[b.id] = { ...IDENTITY_BONE_POSE };
      }
      setProject({
        ...project,
        rigs: (project.rigs || []).map((r) =>
          r.id === rigId
            ? { ...r, keyframes: { ...r.keyframes, [frame.id]: resetPose } }
            : r
        ),
      });
      notify(`Reset "${rig.name}" pose on page ${currentFrameIndex + 1}`);
    },
    [project, currentFrameIndex, pushHistory, notify]
  );

  const handleJumpRigKeyframe = useCallback(
    (rigId: string, direction: -1 | 1) => {
      if (!project) return;
      const rig = (project.rigs || []).find((r) => r.id === rigId);
      if (!rig) return;
      setIsPlaying(false);
      const count = project.frames.length;
      for (let step = 1; step <= count; step++) {
        const idx = (currentFrameIndex + direction * step + count) % count;
        if (frameHasRigKeyframe([rig], project.frames[idx].id)) {
          setCurrentFrameIndex(idx);
          return;
        }
      }
      notify('No keyframes recorded for this puppet rig.');
    },
    [project, currentFrameIndex, notify]
  );

  const handleApplyMotionPreset = useCallback(
    (rigId: string, preset: PuppetMotionPresetId) => {
      if (!project) return;
      const rig = (project.rigs || []).find((r) => r.id === rigId);
      if (!rig) return;
      pushHistory(project);
      const neededFrames = preset === 'idle' ? 6 : 8;
      const nextFrames: FrameData[] = project.frames.map((f) => ({
        ...f,
        cels: { ...f.cels },
      }));
      while (nextFrames.length < neededFrames) {
        nextFrames.push({
          id: `frame_rig_${Date.now()}_${nextFrames.length}`,
          cels: {},
        });
      }
      const frameIds = nextFrames.slice(0, neededFrames).map((f) => f.id);
      const generatedKeys = buildMotionCycleKeyframes(rig, preset, frameIds);
      setProject({
        ...project,
        frames: nextFrames,
        rigs: (project.rigs || []).map((r) =>
          r.id === rigId ? { ...r, keyframes: { ...r.keyframes, ...generatedKeys } } : r
        ),
      });
      setCurrentFrameIndex(0);
      notify(`Applied ${preset.toUpperCase()} cycle (${neededFrames} pages) — press P to play!`);
    },
    [project, pushHistory, notify]
  );

  const handleBakeRigToCels = useCallback(
    async (rigId: string) => {
      if (!project) return;
      const rig = (project.rigs || []).find((r) => r.id === rigId);
      if (!rig) return;
      pushHistory(project);

      const boundLayerIds = Array.from(
        new Set(rig.bones.map((b) => b.layerId).filter((id): id is string => Boolean(id)))
      );
      const nextFrames: FrameData[] = project.frames.map((f) => ({
        ...f,
        cels: { ...f.cels },
      }));

      const canvas = document.createElement('canvas');
      canvas.width = project.width;
      canvas.height = project.height;
      const ctx = canvas.getContext('2d')!;

      for (let fi = 0; fi < project.frames.length; fi++) {
        const pose = getInterpolatedRigPose(rig, project.frames, fi);
        const xfs = computeRigWorldTransforms(rig, pose);
        for (const layerId of boundLayerIds) {
          const bone = rig.bones.find((b) => b.layerId === layerId);
          const xf = bone ? xfs[bone.id] : undefined;
          const url = resolveCelUrlForFrameLayer(project.frames, fi, layerId, true);
          if (!url || !xf) continue;
          const img = await loadImage(url).catch(() => null);
          if (!img) continue;
          ctx.clearRect(0, 0, project.width, project.height);
          ctx.save();
          applyBoneTransformToContext(ctx, xf);
          ctx.drawImage(img, 0, 0, project.width, project.height);
          ctx.restore();
          nextFrames[fi].cels[layerId] = canvas.toDataURL('image/png');
        }
      }

      const nextRigs = (project.rigs || []).filter((r) => r.id !== rigId);
      setProject({ ...project, frames: nextFrames, rigs: nextRigs });
      if (activeRigId === rigId) {
        const next = nextRigs[0] || null;
        setActiveRigId(next ? next.id : null);
        setSelectedBoneId(next?.bones[0]?.id || null);
      }
      notify(`Baked "${rig.name}" into standalone frame cels!`);
    },
    [project, pushHistory, activeRigId, notify]
  );

  // Keyboard shortcut K to keyframe active puppet rig
  useEffect(() => {
    const onRigKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'k' && project?.rigs?.length) {
        e.preventDefault();
        handleToggleRigKeyframe(activeRigId || project.rigs[0].id);
      }
    };
    window.addEventListener('keydown', onRigKey);
    return () => window.removeEventListener('keydown', onRigKey);
  }, [project?.rigs, activeRigId, handleToggleRigKeyframe]);

  // Audio & Lip Sync Handlers
  const handleUploadAudio = async (file: File) => {
    try {
      const audioTrack = await processUploadedAudioFile(file);
      setProject((p) => (p ? { ...p, audio: audioTrack } : p));
      notify(`Loaded audio "${audioTrack.name}"`);
    } catch {
      notify('Could not decode audio file.');
    }
  };

  const handleGenerateDemoAudio = async () => {
    try {
      const demo = await generateDemoVoiceTrack();
      setProject((p) => (p ? { ...p, audio: demo } : p));
      notify('Loaded Demo Voice Clip');
    } catch {
      notify('Could not synthesize demo audio.');
    }
  };

  const ensureLipSyncLayer = (proj: AnimationProject): { layers: Layer[]; lipLayerId: string } => {
    const existing = proj.layers.find((l) => l.name === 'Lip Sync Mouth');
    if (existing) return { layers: proj.layers, lipLayerId: existing.id };
    const newLayer: Layer = {
      id: `layer_lipsync_${Date.now()}`,
      name: 'Lip Sync Mouth',
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
    };
    return { layers: [...proj.layers, newLayer], lipLayerId: newLayer.id };
  };

  const renderMouthDataUrl = (
    viseme: VisemeType,
    w: number,
    h: number,
    mx: number,
    my: number,
    scale: number
  ): string => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    drawVisemeMouth(ctx, viseme, mx, my, scale);
    return c.toDataURL('image/png');
  };

  const handleAutoLipSync = async (mouthX: number, mouthY: number, mouthScale: number) => {
    if (!project?.audio) return;
    try {
      const buffer = audioBufferRef.current || (await decodeAudioDataUrl(project.audio.dataUrl));
      pushHistory(project);

      // Ensure enough frames to cover audio or analyze current frame span
      const neededFrames = Math.max(
        project.frames.length,
        Math.min(60, Math.ceil(buffer.duration * project.fps))
      );
      const visemes = analyzeAudioToVisemes(buffer, project.fps, neededFrames);
      const { layers: nextLayers, lipLayerId } = ensureLipSyncLayer(project);

      const nextFrames: FrameData[] = [];
      for (let i = 0; i < neededFrames; i++) {
        const baseFrame = project.frames[i] || {
          id: `frame_lip_${Date.now()}_${i}`,
          cels: { ...project.frames[project.frames.length - 1]?.cels },
        };
        const viseme = visemes[i];
        const mouthUrl = renderMouthDataUrl(
          viseme,
          project.width,
          project.height,
          mouthX,
          mouthY,
          mouthScale
        );
        nextFrames.push({
          ...baseFrame,
          viseme,
          cels: {
            ...baseFrame.cels,
            [lipLayerId]: mouthUrl,
          },
        });
      }

      setProject({ ...project, layers: nextLayers, frames: nextFrames });
      setActiveLayerId(lipLayerId);
      notify(`Synced ${neededFrames} frames to audio!`);
    } catch {
      notify('Lip-sync analysis failed.');
    }
  };

  const handleAssignFrameViseme = (
    viseme: VisemeType,
    mouthX: number,
    mouthY: number,
    mouthScale: number
  ) => {
    if (!project) return;
    pushHistory(project);
    const { layers: nextLayers, lipLayerId } = ensureLipSyncLayer(project);
    const mouthUrl = renderMouthDataUrl(
      viseme,
      project.width,
      project.height,
      mouthX,
      mouthY,
      mouthScale
    );
    const nextFrames = project.frames.map((f, idx) =>
      idx === currentFrameIndex
        ? {
            ...f,
            viseme,
            cels: { ...f.cels, [lipLayerId]: mouthUrl },
          }
        : f
    );
    setProject({ ...project, layers: nextLayers, frames: nextFrames });
    setActiveLayerId(lipLayerId);
  };

  // Image, GIF & Animated Sticker Handlers
  const handlePlaceMediaAsset = useCallback(
    (asset: ImportedMediaAsset) => {
      if (!project) return;
      setIsPlaying(false);
      const maxRatio = asset.kind === 'sticker' ? 0.38 : 0.65;
      const maxW = project.width * maxRatio;
      const maxH = project.height * maxRatio;
      const fitScale = Math.min(
        1,
        maxW / Math.max(1, asset.width),
        maxH / Math.max(1, asset.height)
      );
      const drawW = Math.max(32, Math.round(asset.width * fitScale));
      const drawH = Math.max(32, Math.round(asset.height * fitScale));

      setFloatingMedia({
        id: `${asset.id}_${Date.now()}`,
        name: asset.name,
        kind: asset.kind,
        frames: asset.frames,
        naturalWidth: asset.width,
        naturalHeight: asset.height,
        x: Math.round((project.width - drawW) / 2),
        y: Math.round((project.height - drawH) / 2),
        width: drawW,
        height: drawH,
        flipX: false,
        flipY: false,
        targetLayerMode: asset.frames.length > 1 ? 'new' : 'active',
        loopToTimelineEnd: false,
      });
    },
    [project]
  );

  const handleUploadMediaFiles = useCallback(
    async (files: FileList) => {
      const validFiles = Array.from(files).filter(
        (f) =>
          f.type.startsWith('image/') ||
          /\.(png|jpe?g|gif|webp|apng|svg|avif|bmp)$/i.test(f.name)
      );
      if (validFiles.length === 0) {
        notify('Please choose PNG, JPG, SVG, GIF, or WebP sticker files.');
        return;
      }

      setIsImportingMedia(true);
      try {
        const imported: ImportedMediaAsset[] = [];
        for (const file of validFiles) {
          const asset = await importMediaFile(file);
          imported.push(asset);
        }
        setUploadedMedia((prev) => [...imported, ...prev].slice(0, 24));
        if (imported[0]) {
          handlePlaceMediaAsset(imported[0]);
          const first = imported[0];
          if (first.frames.length > 1) {
            notify(
              `Decoded ${first.frames.length} frames from "${first.name}"${
                first.wasTruncated ? ' (capped at 60f)' : ''
              } — position & click Apply Animation.`
            );
          } else {
            notify(`Loaded "${first.name}" — drag/resize on stage and click Apply.`);
          }
        }
      } catch (err) {
        notify(`Could not import media: ${err instanceof Error ? err.message : 'Unknown error'}`);
      } finally {
        setIsImportingMedia(false);
      }
    },
    [handlePlaceMediaAsset, notify]
  );

  const handleInsertBuiltinSticker = useCallback(
    (stickerId: string) => {
      const asset = generateAnimatedStickerAsset(stickerId);
      handlePlaceMediaAsset(asset);
      notify(`Placed animated sticker "${asset.name}" — drag/resize and click Apply Animation.`);
    },
    [handlePlaceMediaAsset, notify]
  );

  const handleApplyFloatingMedia = useCallback(
    async (media: FloatingMedia) => {
      if (!project) return;
      pushHistory(project);

      const currentActiveLayer = project.layers.find((l) => l.id === activeLayerId);
      const mustCreateLayer =
        media.targetLayerMode === 'new' ||
        !currentActiveLayer ||
        currentActiveLayer.locked ||
        !currentActiveLayer.visible;

      let nextLayers = project.layers;
      let targetLayerId = activeLayerId;

      if (mustCreateLayer) {
        const prefix = media.kind === 'gif' ? 'GIF' : media.kind === 'sticker' ? 'Sticker' : 'Image';
        const newLayer: Layer = {
          id: `layer_media_${Date.now()}`,
          name: `${prefix}: ${media.name}`.slice(0, 28),
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'source-over',
        };
        nextLayers = [...project.layers, newLayer];
        targetLayerId = newLayer.id;
      }

      const seqCount = media.frames.length;
      const span =
        seqCount === 1
          ? 1
          : media.loopToTimelineEnd
          ? Math.max(seqCount, project.frames.length - currentFrameIndex)
          : seqCount;

      const totalTimelineFrames = Math.max(project.frames.length, currentFrameIndex + span);
      const nextFrames: FrameData[] = project.frames.map((f) => ({
        ...f,
        cels: { ...f.cels },
      }));

      while (nextFrames.length < totalTimelineFrames) {
        nextFrames.push({
          id: `frame_media_${Date.now()}_${nextFrames.length}`,
          cels: {},
        });
      }

      const compCanvas = document.createElement('canvas');
      compCanvas.width = project.width;
      compCanvas.height = project.height;
      const ctx = compCanvas.getContext('2d')!;

      for (let offset = 0; offset < span; offset++) {
        const frameIndex = currentFrameIndex + offset;
        const targetFrame = nextFrames[frameIndex];
        const mediaFrameUrl = media.frames[offset % seqCount];

        ctx.clearRect(0, 0, project.width, project.height);
        const existingCelUrl = !mustCreateLayer ? targetFrame.cels[targetLayerId] : undefined;
        if (existingCelUrl) {
          const existingImg = await loadImage(existingCelUrl).catch(() => null);
          if (existingImg) {
            ctx.drawImage(existingImg, 0, 0, project.width, project.height);
          }
        }

        const spriteImg = await loadImage(mediaFrameUrl).catch(() => null);
        if (spriteImg) {
          ctx.save();
          ctx.translate(media.x + media.width / 2, media.y + media.height / 2);
          ctx.scale(media.flipX ? -1 : 1, media.flipY ? -1 : 1);
          ctx.drawImage(
            spriteImg,
            -media.width / 2,
            -media.height / 2,
            media.width,
            media.height
          );
          ctx.restore();
        }

        targetFrame.cels[targetLayerId] = compCanvas.toDataURL('image/png');
      }

      setProject({ ...project, layers: nextLayers, frames: nextFrames });
      setActiveLayerId(targetLayerId);
      setFloatingMedia(null);
      notify(
        seqCount > 1
          ? `Applied ${span} animated frame${span > 1 ? 's' : ''} from "${media.name}"`
          : `Placed "${media.name}" on frame ${currentFrameIndex + 1}`
      );
    },
    [project, activeLayerId, currentFrameIndex, pushHistory, notify]
  );

  // Image Tracing & Mimic Handlers
  const handleSetTraceFromAsset = useCallback(
    (asset: ImportedMediaAsset) => {
      if (!project || !asset.frames[0]) return;
      setIsPlaying(false);
      const maxW = project.width * 0.78;
      const maxH = project.height * 0.78;
      const fitScale = Math.min(
        1,
        maxW / Math.max(1, asset.width),
        maxH / Math.max(1, asset.height)
      );
      const drawW = Math.max(40, Math.round(asset.width * fitScale));
      const drawH = Math.max(40, Math.round(asset.height * fitScale));
      const nextTrace: TraceReference = {
        id: `trace_${Date.now()}`,
        name: asset.name,
        imageDataUrl: asset.frames[0],
        naturalWidth: asset.width,
        naturalHeight: asset.height,
        x: Math.round((project.width - drawW) / 2),
        y: Math.round((project.height - drawH) / 2),
        width: drawW,
        height: drawH,
        opacity: 0.42,
        visible: true,
        locked: false,
        aboveArtwork: false,
        tint: 'original',
        flipX: false,
        flipY: false,
      };
      setProject((prev) => (prev ? { ...prev, traceReference: nextTrace } : prev));
      setActiveTool('trace');
      notify(`Loaded "${asset.name}" as Trace Sheet — drag/resize or Auto-Trace.`);
    },
    [project, notify]
  );

  const handleUploadTraceFiles = useCallback(
    async (files: FileList) => {
      const validFiles = Array.from(files).filter(
        (f) =>
          f.type.startsWith('image/') ||
          /\.(png|jpe?g|gif|webp|apng|svg|avif|bmp)$/i.test(f.name)
      );
      if (validFiles.length === 0) {
        notify('Please select an image file (PNG, JPG, WebP, SVG) to trace.');
        return;
      }
      setIsTracingImage(true);
      try {
        const asset = await importMediaFile(validFiles[0]);
        setUploadedMedia((prev) => [asset, ...prev].slice(0, 24));
        handleSetTraceFromAsset(asset);
      } catch (err) {
        notify(
          `Could not load trace image: ${err instanceof Error ? err.message : 'Unknown error'}`
        );
      } finally {
        setIsTracingImage(false);
      }
    },
    [handleSetTraceFromAsset, notify]
  );

  const handleSetFloatingAsTrace = useCallback(
    (media: FloatingMedia) => {
      if (!media.frames[0]) return;
      const nextTrace: TraceReference = {
        id: `trace_${Date.now()}`,
        name: media.name,
        imageDataUrl: media.frames[0],
        naturalWidth: media.naturalWidth,
        naturalHeight: media.naturalHeight,
        x: media.x,
        y: media.y,
        width: media.width,
        height: media.height,
        opacity: 0.42,
        visible: true,
        locked: true,
        aboveArtwork: false,
        tint: 'blue',
        flipX: media.flipX,
        flipY: media.flipY,
      };
      setProject((prev) => (prev ? { ...prev, traceReference: nextTrace } : prev));
      setFloatingMedia(null);
      setActiveTool('trace');
      notify('Converted to Blue-Line Trace Sheet — Auto-Trace or switch to Brush (B) to mimic!');
    },
    [notify]
  );

  const handleUpdateTraceReference = useCallback((patch: Partial<TraceReference>) => {
    setProject((prev) => {
      if (!prev?.traceReference) return prev;
      return {
        ...prev,
        traceReference: { ...prev.traceReference, ...patch },
      };
    });
  }, []);

  const handleClearTraceReference = useCallback(() => {
    setProject((prev) => (prev ? { ...prev, traceReference: null } : prev));
    notify('Cleared trace reference image');
  }, [notify]);

  const handleAutoTraceReference = useCallback(
    async (opts: {
      mode: AutoTraceMode;
      sensitivity: number;
      lineWeight: number;
      targetLayerMode: 'new' | 'active';
    }) => {
      if (!project?.traceReference) return;
      const traceRef = project.traceReference;
      setIsTracingImage(true);
      try {
        const tracedUrl = await autoTraceImageToLayerDataUrl({
          traceRef,
          stageWidth: project.width,
          stageHeight: project.height,
          mode: opts.mode,
          sensitivity: opts.sensitivity,
          lineWeight: opts.lineWeight,
          inkColor: brush.color,
        });

        pushHistory(project);

        const currentActiveLayer = project.layers.find((l) => l.id === activeLayerId);
        const mustCreateLayer =
          opts.targetLayerMode === 'new' ||
          !currentActiveLayer ||
          currentActiveLayer.locked ||
          !currentActiveLayer.visible;

        let nextLayers = project.layers;
        let targetLayerId = activeLayerId;

        if (mustCreateLayer) {
          const newLayer: Layer = {
            id: `layer_trace_${Date.now()}`,
            name: `Trace: ${traceRef.name}`.slice(0, 28),
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'source-over',
          };
          nextLayers = [...project.layers, newLayer];
          targetLayerId = newLayer.id;
        }

        const currentFrame = project.frames[currentFrameIndex];
        let finalCelUrl = tracedUrl;

        if (!mustCreateLayer && currentFrame?.cels[targetLayerId]) {
          const comp = document.createElement('canvas');
          comp.width = project.width;
          comp.height = project.height;
          const ctx = comp.getContext('2d');
          if (ctx) {
            const existingImg = await loadImage(currentFrame.cels[targetLayerId]).catch(
              () => null
            );
            if (existingImg) ctx.drawImage(existingImg, 0, 0, project.width, project.height);
            const tracedImg = await loadImage(tracedUrl).catch(() => null);
            if (tracedImg) ctx.drawImage(tracedImg, 0, 0, project.width, project.height);
            finalCelUrl = comp.toDataURL('image/png');
          }
        }

        const nextFrames = project.frames.map((frame, idx) =>
          idx === currentFrameIndex
            ? { ...frame, cels: { ...frame.cels, [targetLayerId]: finalCelUrl } }
            : frame
        );

        setProject((prev) =>
          prev ? { ...prev, layers: nextLayers, frames: nextFrames } : prev
        );
        setActiveLayerId(targetLayerId);
        notify(
          opts.mode === 'ink-lines'
            ? 'Auto-traced clean ink lines onto editable cel!'
            : opts.mode === 'manga-bw'
            ? 'Auto-traced sketch & shadows onto editable cel!'
            : 'Auto-traced flat cel posterization onto editable cel!'
        );
      } catch (err) {
        notify(
          `Auto-trace failed: ${err instanceof Error ? err.message : 'Unknown error'}`
        );
      } finally {
        setIsTracingImage(false);
      }
    },
    [project, brush.color, activeLayerId, currentFrameIndex, pushHistory, notify]
  );

  // Curve & Turn-Point Hand-Tracing Handlers
  const handleChangeCurveSettings = useCallback((patch: Partial<CurvePathSettings>) => {
    setCurveSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleCurveNodeType = useCallback(() => {
    if (!selectedCurveNodeId) return;
    setCurveNodes((prev) =>
      toggleCurveNodeCornerSmooth(prev, selectedCurveNodeId, curveSettings.closed)
    );
  }, [selectedCurveNodeId, curveSettings.closed]);

  const handleSmoothAllCurveNodes = useCallback(() => {
    setCurveNodes((prev) => smoothAllCurveNodes(prev, curveSettings.closed));
    notify('Smoothed turn points into continuous Bezier curves.');
  }, [curveSettings.closed, notify]);

  const handleDeleteSelectedCurveNode = useCallback(() => {
    setCurveNodes((prev) => {
      if (prev.length === 0) return prev;
      const removeIdx = selectedCurveNodeId
        ? prev.findIndex((n) => n.id === selectedCurveNodeId)
        : prev.length - 1;
      const idx = removeIdx === -1 ? prev.length - 1 : removeIdx;
      const next = prev.filter((_, i) => i !== idx);
      setSelectedCurveNodeId(next[Math.min(idx, next.length - 1)]?.id || null);
      if (next.length < 3) {
        setCurveSettings((s) => ({ ...s, closed: false }));
      }
      return next;
    });
  }, [selectedCurveNodeId]);

  const handleClearCurve = useCallback(() => {
    setCurveNodes([]);
    setSelectedCurveNodeId(null);
    setCurveSettings((prev) => ({ ...prev, closed: false }));
  }, []);

  const handleCommitCurve = useCallback(() => {
    setCommitCurveSignal((s) => s + 1);
  }, []);

  const selectedCurveNodeType =
    curveNodes.find((n) => n.id === selectedCurveNodeId)?.type || null;

  const handleApplyScreenSheet = useCallback(
    (preset: ScreenSheetPreset) => {
      if (!project) return;
      setProject({
        ...project,
        width: preset.width,
        height: preset.height,
        fps: preset.fps,
        screenSheetId: preset.id,
      });
      setShowSafeZones(true);
      setAutoFitZoom(true);
      fitCanvasToViewport(preset.width, preset.height);
      notify(`Applied ${preset.name} (${preset.width}×${preset.height})`);
    },
    [project, fitCanvasToViewport, notify]
  );

  const handleCreateNewFromSheet = useCallback(
    async (preset: ScreenSheetPreset) => {
      const fresh = createBlankProject(
        preset.name,
        preset.width,
        preset.height,
        preset.fps,
        '#FAF9F6',
        preset.id
      );
      await saveProjectToDB(fresh).catch(() => undefined);
      setIsPlaying(false);
      setPast([]);
      setFuture([]);
      setProject(fresh);
      setCurrentFrameIndex(0);
      setActiveLayerId(fresh.layers[fresh.layers.length - 1]?.id || '');
      setShowSafeZones(true);
      fitCanvasToViewport(fresh.width, fresh.height);
      notify(`Created "${preset.name}" screen sheet`);
    },
    [fitCanvasToViewport, notify]
  );

  const handleEnterStudio = useCallback(
    (options?: {
      layout?: WorkspaceLayout;
      blankPreset?: {
        name: string;
        width: number;
        height: number;
        fps: number;
        screenSheetId?: string;
      };
    }) => {
      if (options?.layout) {
        handleChangeLayout(options.layout);
      }
      setPendingPreset({
        ...(options?.blankPreset || {}),
        layout: options?.layout,
      });
      setViewMode('new-project');
      window.scrollTo({ top: 0 });
    },
    [handleChangeLayout]
  );

  const handleCreateFromSetup = useCallback(
    async (params: {
      name: string;
      fps: number;
      width: number;
      height: number;
      backgroundColor: string;
      screenSheetId?: string;
      layout?: WorkspaceLayout;
      storageScope?: 'browser' | 'device-only';
    }) => {
      const targetLayout = params.layout || layout;
      if (params.layout) {
        handleChangeLayout(params.layout);
      }
      const scope = params.storageScope || 'browser';
      const fresh: AnimationProject = {
        ...createBlankProject(
          params.name,
          params.width,
          params.height,
          params.fps,
          params.backgroundColor,
          params.screenSheetId
        ),
        storageScope: scope,
      };
      deviceFileHandleRef.current = null;
      lastDeviceSavedRef.current = fresh;
      setDeviceDirty(false);
      if (scope !== 'device-only') {
        await saveProjectToDB(fresh).catch(() => undefined);
        setHasSavedProjects(true);
      } else {
        clearLastActiveProjectId();
      }
      setIsPlaying(false);
      setPast([]);
      setFuture([]);
      setProject(fresh);
      setCurrentFrameIndex(0);
      setActiveLayerId(fresh.layers[fresh.layers.length - 1]?.id || '');
      setShowSafeZones(Boolean(params.screenSheetId));
      setAutoFitZoom(true);
      fitCanvasToViewport(fresh.width, fresh.height, targetLayout);
      setViewMode('studio');
      window.scrollTo({ top: 0 });
      notify(
        scope === 'device-only'
          ? `Created private sketchbook "${fresh.name}" — click Save to Device when done.`
          : `Created "${fresh.name}" (${fresh.width}×${fresh.height} · ${fresh.fps} FPS)`
      );
    },
    [layout, handleChangeLayout, fitCanvasToViewport, notify]
  );

  const handleOpenExistingFromSetup = useCallback(
    (
      loaded: AnimationProject,
      targetLayout?: WorkspaceLayout,
      deviceHandle?: DeviceFileHandleLike | null
    ) => {
      const activeLayout = targetLayout || layout;
      if (targetLayout) {
        handleChangeLayout(targetLayout);
      }
      deviceFileHandleRef.current = deviceHandle || null;
      lastDeviceSavedRef.current = loaded;
      setDeviceDirty(false);
      setIsPlaying(false);
      setPast([]);
      setFuture([]);
      setProject(loaded);
      setCurrentFrameIndex(0);
      setActiveLayerId(loaded.layers[loaded.layers.length - 1]?.id || '');
      setShowSafeZones(Boolean(loaded.screenSheetId));
      setAutoFitZoom(true);
      fitCanvasToViewport(loaded.width, loaded.height, activeLayout);
      setViewMode('studio');
      window.scrollTo({ top: 0 });
    },
    [layout, handleChangeLayout, fitCanvasToViewport]
  );

  if (viewMode === 'landing') {
    return (
      <>
        <LandingPage
          hasSavedProjects={hasSavedProjects}
          artTheme={artTheme}
          onChangeArtTheme={handleChangeArtTheme}
          fontMood={fontMood}
          onChangeFontMood={handleChangeFontMood}
          workbenchTexture={workbenchTexture}
          onChangeWorkbenchTexture={handleChangeWorkbenchTexture}
          onEnterStudio={handleEnterStudio}
          onOpenDesktopApp={() => setShowDesktopModal(true)}
        />
        {showDesktopModal && (
          <DesktopAppModal onClose={() => setShowDesktopModal(false)} onNotify={notify} />
        )}
        <OfflineIndicator />
      </>
    );
  }

  if (viewMode === 'new-project') {
    return (
      <>
        <NewProjectSetup
          initialPreset={pendingPreset}
          artTheme={artTheme}
          onChangeArtTheme={handleChangeArtTheme}
          fontMood={fontMood}
          onChangeFontMood={handleChangeFontMood}
          workbenchTexture={workbenchTexture}
          onChangeWorkbenchTexture={handleChangeWorkbenchTexture}
          onBackToLanding={() => {
            setViewMode('landing');
            window.scrollTo({ top: 0 });
          }}
          onCreateProject={handleCreateFromSetup}
          onOpenExistingProject={handleOpenExistingFromSetup}
          onNotify={notify}
        />
        {toastMsg && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-lg bg-[var(--cd-surface)] border border-[var(--cd-border-strong)] text-xs font-medium text-[var(--cd-text)] shadow-xl pointer-events-none">
            {toastMsg}
          </div>
        )}
        <OfflineIndicator />
      </>
    );
  }

  if (!project) {
    return (
      <div className="h-screen w-screen bg-[var(--cd-bg)] flex items-center justify-center text-sm text-[var(--cd-text-muted)]">
        Loading Animata Studio...
      </div>
    );
  }

  return (
    <div className="h-screen w-screen p-1.5 sm:p-2 book-cover-frame overflow-hidden flex flex-col">
      <div className="flex-1 min-h-0 w-full flex flex-col bg-[var(--cd-surface)] text-[var(--cd-text)] rounded-lg border border-[var(--cd-border-strong)] overflow-hidden shadow-inner">
        {/* Top Studio Bar */}
        <TopBar
        projectName={project.name}
        onRenameProject={(name) => setProject({ ...project, name })}
        onOpenProjects={() => setShowProjectsModal(true)}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        loop={loop}
        onToggleLoop={() => setLoop((l) => !l)}
        fps={project.fps}
        onChangeFps={(fps) => setProject({ ...project, fps })}
        currentFrameIndex={currentFrameIndex}
        totalFrames={project.frames.length}
        onStepFrame={handleStepFrame}
        onionSkinEnabled={project.onionSkin.enabled}
        onToggleOnionSkin={() =>
          setProject({
            ...project,
            onionSkin: { ...project.onionSkin, enabled: !project.onionSkin.enabled },
          })
        }
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid((g) => !g)}
        showSafeZones={showSafeZones}
        onToggleSafeZones={() => setShowSafeZones((s) => !s)}
        zoom={zoom}
        onZoomChange={(nextZoom) => {
          setAutoFitZoom(false);
          setZoom(nextZoom);
        }}
        onFitZoom={() => {
          setAutoFitZoom(true);
          fitCanvasToViewport(project.width, project.height);
        }}
        layout={layout}
        onChangeLayout={handleChangeLayout}
        artTheme={artTheme}
        onChangeArtTheme={handleChangeArtTheme}
        fontMood={fontMood}
        onChangeFontMood={handleChangeFontMood}
        workbenchTexture={workbenchTexture}
        onChangeWorkbenchTexture={handleChangeWorkbenchTexture}
        focusInspectorOpen={focusInspectorOpen}
        onToggleFocusInspector={() => {
          setFocusInspectorOpen((o) => !o);
          if (autoFitZoom) {
            requestAnimationFrame(() => fitCanvasToViewport(project.width, project.height));
          }
        }}
        onOpenSheets={() => setShowSheetsModal(true)}
        onOpenDesktopApp={() => setShowDesktopModal(true)}
        onOpenExport={() => {
          setIsPlaying(false);
          setShowExportModal(true);
        }}
        onGoHome={() => {
          setIsPlaying(false);
          if (project.storageScope !== 'device-only') {
            setHasSavedProjects(true);
          }
          setViewMode('landing');
        }}
        saveStatus={saveStatus}
        storageScope={project.storageScope || 'browser'}
        deviceDirty={deviceDirty}
        onSaveToPersonalDevice={() => void handleSaveToPersonalDevice()}
        onToggleStorageScope={() => void handleToggleStorageScope()}
      />

      {/* Middle Studio Workspace (adapts to selected Display Layout) */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        {layout === 'mirrored' && (
          <RightInspector
            side="left"
            layers={project.layers}
            activeLayerId={activeLayerId}
            onSelectLayer={setActiveLayerId}
            onAddLayer={handleAddLayer}
            onDuplicateLayer={handleDuplicateLayer}
            onDeleteLayer={handleDeleteLayer}
            onUpdateLayer={handleUpdateLayer}
            onMoveLayer={handleMoveLayer}
            onMergeLayerDown={handleMergeLayerDown}
            rigs={project.rigs}
            frames={project.frames}
            currentFrameIndex={currentFrameIndex}
            activeRigId={activeRigId}
            selectedBoneId={selectedBoneId}
            rigMode={rigMode}
            autoKeyRig={autoKeyRig}
            showBonesAlways={showBonesAlways}
            requestedTab={requestedInspectorTab}
            onClearRequestedTab={() => setRequestedInspectorTab(null)}
            onSelectRig={(rid) => {
              setActiveRigId(rid);
              const r = project.rigs?.find((item) => item.id === rid);
              setSelectedBoneId(r?.bones[0]?.id || null);
            }}
            onSelectBone={(rid, bid) => {
              setActiveRigId(rid);
              setSelectedBoneId(bid);
            }}
            onChangeRigMode={setRigMode}
            onToggleAutoKeyRig={() => setAutoKeyRig((v) => !v)}
            onToggleShowBonesAlways={() => setShowBonesAlways((v) => !v)}
            onSpawnPuppet={handleSpawnPuppet}
            onUpdateRig={handleUpdateRig}
            onDeleteRig={handleDeleteRig}
            onUpdateBonePose={handleUpdateBonePose}
            onUpdateBoneRest={handleUpdateBoneRest}
            onCreateBone={handleCreateBone}
            onDeleteBone={handleDeleteBone}
            onToggleRigKeyframe={handleToggleRigKeyframe}
            onResetRigPose={handleResetRigPose}
            onJumpRigKeyframe={handleJumpRigKeyframe}
            onApplyMotionPreset={handleApplyMotionPreset}
            onBakeRigToCels={(rid) => void handleBakeRigToCels(rid)}
            onSelectRigTool={() => setActiveTool('rig')}
            audio={project.audio}
            onUploadAudio={handleUploadAudio}
            onSetAudio={(track: AudioTrackData) =>
              setProject((p) => (p ? { ...p, audio: track } : p))
            }
            onGenerateDemoAudio={handleGenerateDemoAudio}
            onUpdateAudio={(patch: Partial<AudioTrackData>) =>
              setProject((p) => (p && p.audio ? { ...p, audio: { ...p.audio, ...patch } } : p))
            }
            onRemoveAudio={() => setProject((p) => (p ? { ...p, audio: null } : p))}
            onStartRecordingPlayback={() => {
              setCurrentFrameIndex(0);
              setIsPlaying(true);
            }}
            onStopRecordingPlayback={() => setIsPlaying(false)}
            onNotify={notify}
            currentViseme={project.frames[currentFrameIndex]?.viseme}
            onAutoLipSync={handleAutoLipSync}
            onAssignFrameViseme={handleAssignFrameViseme}
            width={project.width}
            height={project.height}
            backgroundColor={project.backgroundColor}
            screenSheetId={project.screenSheetId}
            showSafeZones={showSafeZones}
            onToggleSafeZones={() => setShowSafeZones((s) => !s)}
            onOpenSheets={() => setShowSheetsModal(true)}
            onChangeStage={handleChangeStage}
            onionSkin={project.onionSkin}
            onChangeOnionSkin={(patch: Partial<OnionSkinSettings>) =>
              setProject({ ...project, onionSkin: { ...project.onionSkin, ...patch } })
            }
            showGrid={showGrid}
            onToggleGrid={() => setShowGrid((g) => !g)}
            gridSettings={gridSettings}
            onChangeGridSettings={(patch) => setGridSettings((prev) => ({ ...prev, ...patch }))}
          />
        )}

        {layout !== 'mirrored' && (
          <LeftToolbar
            compact={layout === 'focus'}
            side="left"
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            brush={brush}
            onChangeBrush={handleChangeBrush}
            shape={shape}
            onChangeShape={(patch) => setShape((s) => ({ ...s, ...patch }))}
            recentColors={recentColors}
            uploadedMedia={uploadedMedia}
            onUploadMediaFiles={handleUploadMediaFiles}
            onPlaceMediaAsset={handlePlaceMediaAsset}
            onInsertBuiltinSticker={handleInsertBuiltinSticker}
            isImportingMedia={isImportingMedia}
            hasRig={Boolean(project.rigs && project.rigs.length > 0)}
            rigMode={rigMode}
            onChangeRigMode={setRigMode}
            onSpawnPuppet={handleSpawnPuppet}
            onResetRigPose={() => {
              const targetId = activeRigId || project.rigs?.[0]?.id;
              if (targetId) handleResetRigPose(targetId);
            }}
            onOpenRigInspector={handleOpenRigInspector}
            traceReference={project.traceReference || null}
            onUploadTraceFiles={handleUploadTraceFiles}
            onUseMediaAsTrace={handleSetTraceFromAsset}
            onUpdateTraceReference={handleUpdateTraceReference}
            onAutoTraceReference={(opts) => void handleAutoTraceReference(opts)}
            onClearTraceReference={handleClearTraceReference}
            isTracingImage={isTracingImage}
            curveSettings={curveSettings}
            onChangeCurveSettings={handleChangeCurveSettings}
            curveNodeCount={curveNodes.length}
            selectedCurveNodeType={selectedCurveNodeType}
            onToggleCurveNodeType={handleToggleCurveNodeType}
            onSmoothAllCurveNodes={handleSmoothAllCurveNodes}
            onDeleteSelectedCurveNode={handleDeleteSelectedCurveNode}
            onCommitCurve={handleCommitCurve}
            onClearCurve={handleClearCurve}
          />
        )}

        <div className="relative flex-1 flex min-w-0 min-h-0">
          <CanvasStage
            width={project.width}
            height={project.height}
            backgroundColor={project.backgroundColor}
            layers={project.layers}
            frames={project.frames}
            currentFrameIndex={currentFrameIndex}
            activeLayerId={activeLayerId}
            onionSkin={project.onionSkin}
            isPlaying={isPlaying}
            showGrid={showGrid}
            gridSettings={gridSettings}
            showSafeZones={showSafeZones}
            screenSheetId={project.screenSheetId}
            workbenchTexture={workbenchTexture}
            activeTool={activeTool}
            brush={brush}
            shape={shape}
            zoom={zoom}
            pan={pan}
            onZoomChange={(nextZoom) => {
              setAutoFitZoom(false);
              setZoom(nextZoom);
            }}
            onPanChange={setPan}
            onCommitCel={handleCommitCel}
            onPickColor={(hex) => handleChangeBrush({ color: hex })}
            onNotify={notify}
            floatingMedia={floatingMedia}
            onChangeFloatingMedia={setFloatingMedia}
            onApplyFloatingMedia={handleApplyFloatingMedia}
            onDropMediaFiles={handleUploadMediaFiles}
            rigs={project.rigs}
            activeRigId={activeRigId}
            selectedBoneId={selectedBoneId}
            rigMode={rigMode}
            showBonesAlways={showBonesAlways}
            onChangeRigMode={setRigMode}
            onSelectBone={(rid, bid) => {
              setActiveRigId(rid);
              setSelectedBoneId(bid);
            }}
            onBeginRigDrag={handleBeginRigDrag}
            onUpdateBonePose={handleUpdateBonePose}
            onUpdateBoneRest={handleUpdateBoneRest}
            onCreateBone={handleCreateBone}
            onToggleRigKeyframe={handleToggleRigKeyframe}
            onResetRigPose={handleResetRigPose}
            onSpawnPuppet={handleSpawnPuppet}
            traceReference={project.traceReference || null}
            onUpdateTraceReference={handleUpdateTraceReference}
            onSetFloatingAsTrace={handleSetFloatingAsTrace}
            onAutoTraceReference={(opts) => void handleAutoTraceReference(opts)}
            onUploadTraceFiles={handleUploadTraceFiles}
            onClearTraceReference={handleClearTraceReference}
            isTracingImage={isTracingImage}
            curveNodes={curveNodes}
            onChangeCurveNodes={setCurveNodes}
            selectedCurveNodeId={selectedCurveNodeId}
            onSelectCurveNode={setSelectedCurveNodeId}
            curveSettings={curveSettings}
            onChangeCurveSettings={handleChangeCurveSettings}
            onToggleCurveNodeType={handleToggleCurveNodeType}
            onSmoothAllCurveNodes={handleSmoothAllCurveNodes}
            onDeleteSelectedCurveNode={handleDeleteSelectedCurveNode}
            onClearCurve={handleClearCurve}
            commitCurveSignal={commitCurveSignal}
            onSelectCurveTool={() => setActiveTool('curve')}
          />
        </div>

        {layout === 'mirrored' && (
          <LeftToolbar
            side="right"
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            brush={brush}
            onChangeBrush={handleChangeBrush}
            shape={shape}
            onChangeShape={(patch) => setShape((s) => ({ ...s, ...patch }))}
            recentColors={recentColors}
            uploadedMedia={uploadedMedia}
            onUploadMediaFiles={handleUploadMediaFiles}
            onPlaceMediaAsset={handlePlaceMediaAsset}
            onInsertBuiltinSticker={handleInsertBuiltinSticker}
            isImportingMedia={isImportingMedia}
            hasRig={Boolean(project.rigs && project.rigs.length > 0)}
            rigMode={rigMode}
            onChangeRigMode={setRigMode}
            onSpawnPuppet={handleSpawnPuppet}
            onResetRigPose={() => {
              const targetId = activeRigId || project.rigs?.[0]?.id;
              if (targetId) handleResetRigPose(targetId);
            }}
            onOpenRigInspector={handleOpenRigInspector}
            traceReference={project.traceReference || null}
            onUploadTraceFiles={handleUploadTraceFiles}
            onUseMediaAsTrace={handleSetTraceFromAsset}
            onUpdateTraceReference={handleUpdateTraceReference}
            onAutoTraceReference={(opts) => void handleAutoTraceReference(opts)}
            onClearTraceReference={handleClearTraceReference}
            isTracingImage={isTracingImage}
            curveSettings={curveSettings}
            onChangeCurveSettings={handleChangeCurveSettings}
            curveNodeCount={curveNodes.length}
            selectedCurveNodeType={selectedCurveNodeType}
            onToggleCurveNodeType={handleToggleCurveNodeType}
            onSmoothAllCurveNodes={handleSmoothAllCurveNodes}
            onDeleteSelectedCurveNode={handleDeleteSelectedCurveNode}
            onCommitCurve={handleCommitCurve}
            onClearCurve={handleClearCurve}
          />
        )}

        {(layout === 'studio' || (layout === 'focus' && focusInspectorOpen)) && (
          <RightInspector
            side="right"
            layers={project.layers}
            activeLayerId={activeLayerId}
            onSelectLayer={setActiveLayerId}
            onAddLayer={handleAddLayer}
            onDuplicateLayer={handleDuplicateLayer}
            onDeleteLayer={handleDeleteLayer}
            onUpdateLayer={handleUpdateLayer}
            onMoveLayer={handleMoveLayer}
            onMergeLayerDown={handleMergeLayerDown}
            rigs={project.rigs}
            frames={project.frames}
            currentFrameIndex={currentFrameIndex}
            activeRigId={activeRigId}
            selectedBoneId={selectedBoneId}
            rigMode={rigMode}
            autoKeyRig={autoKeyRig}
            showBonesAlways={showBonesAlways}
            requestedTab={requestedInspectorTab}
            onClearRequestedTab={() => setRequestedInspectorTab(null)}
            onSelectRig={(rid) => {
              setActiveRigId(rid);
              const r = project.rigs?.find((item) => item.id === rid);
              setSelectedBoneId(r?.bones[0]?.id || null);
            }}
            onSelectBone={(rid, bid) => {
              setActiveRigId(rid);
              setSelectedBoneId(bid);
            }}
            onChangeRigMode={setRigMode}
            onToggleAutoKeyRig={() => setAutoKeyRig((v) => !v)}
            onToggleShowBonesAlways={() => setShowBonesAlways((v) => !v)}
            onSpawnPuppet={handleSpawnPuppet}
            onUpdateRig={handleUpdateRig}
            onDeleteRig={handleDeleteRig}
            onUpdateBonePose={handleUpdateBonePose}
            onUpdateBoneRest={handleUpdateBoneRest}
            onCreateBone={handleCreateBone}
            onDeleteBone={handleDeleteBone}
            onToggleRigKeyframe={handleToggleRigKeyframe}
            onResetRigPose={handleResetRigPose}
            onJumpRigKeyframe={handleJumpRigKeyframe}
            onApplyMotionPreset={handleApplyMotionPreset}
            onBakeRigToCels={(rid) => void handleBakeRigToCels(rid)}
            onSelectRigTool={() => setActiveTool('rig')}
            audio={project.audio}
            onUploadAudio={handleUploadAudio}
            onSetAudio={(track: AudioTrackData) =>
              setProject((p) => (p ? { ...p, audio: track } : p))
            }
            onGenerateDemoAudio={handleGenerateDemoAudio}
            onUpdateAudio={(patch: Partial<AudioTrackData>) =>
              setProject((p) => (p && p.audio ? { ...p, audio: { ...p.audio, ...patch } } : p))
            }
            onRemoveAudio={() => setProject((p) => (p ? { ...p, audio: null } : p))}
            onStartRecordingPlayback={() => {
              setCurrentFrameIndex(0);
              setIsPlaying(true);
            }}
            onStopRecordingPlayback={() => setIsPlaying(false)}
            onNotify={notify}
            currentViseme={project.frames[currentFrameIndex]?.viseme}
            onAutoLipSync={handleAutoLipSync}
            onAssignFrameViseme={handleAssignFrameViseme}
            width={project.width}
            height={project.height}
            backgroundColor={project.backgroundColor}
            screenSheetId={project.screenSheetId}
            showSafeZones={showSafeZones}
            onToggleSafeZones={() => setShowSafeZones((s) => !s)}
            onOpenSheets={() => setShowSheetsModal(true)}
            onChangeStage={handleChangeStage}
            onionSkin={project.onionSkin}
            onChangeOnionSkin={(patch: Partial<OnionSkinSettings>) =>
              setProject({ ...project, onionSkin: { ...project.onionSkin, ...patch } })
            }
            showGrid={showGrid}
            onToggleGrid={() => setShowGrid((g) => !g)}
            gridSettings={gridSettings}
            onChangeGridSettings={(patch) => setGridSettings((prev) => ({ ...prev, ...patch }))}
          />
        )}

        {layout === 'storyboard' && (
          <div className="w-84 bg-[var(--cd-surface)] border-l border-[var(--cd-border)] flex flex-col h-full shrink-0 z-10">
            <div className="p-2 border-b border-[var(--cd-border)]">
              <div className="grid grid-cols-2 gap-1 bg-[var(--cd-bg)] p-1 rounded-lg border border-[var(--cd-border)]">
                <button
                  type="button"
                  onClick={() => setStoryboardRightTab('frames')}
                  className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    storyboardRightTab === 'frames'
                      ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)]'
                      : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                  }`}
                >
                  Storyboard ({project.frames.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStoryboardRightTab('inspector')}
                  className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    storyboardRightTab === 'inspector'
                      ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)]'
                      : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                  }`}
                >
                  Inspector
                </button>
              </div>
            </div>

            {storyboardRightTab === 'frames' ? (
              <Timeline
                variant="grid"
                frames={project.frames}
                layers={project.layers}
                rigs={project.rigs}
                width={project.width}
                height={project.height}
                backgroundColor={project.backgroundColor}
                fps={project.fps}
                currentFrameIndex={currentFrameIndex}
                isPlaying={isPlaying}
                loop={loop}
                audio={project.audio}
                hasCopiedFrame={Boolean(copiedFrame)}
                onTogglePlay={handleTogglePlay}
                onToggleLoop={() => setLoop((l) => !l)}
                onStepFrame={handleStepFrame}
                onSelectFrame={(idx) => {
                  setIsPlaying(false);
                  setCurrentFrameIndex(idx);
                }}
                onAddFrame={handleAddFrame}
                onDuplicateFrame={handleDuplicateFrame}
                onDeleteFrame={handleDeleteFrame}
                onMoveFrame={handleMoveFrame}
                onCopyFrame={handleCopyFrame}
                onPasteFrame={handlePasteFrame}
                onSetFrameHold={handleSetFrameHold}
              />
            ) : (
              <RightInspector
                side="right"
                className="w-full border-l-0 flex-1 min-h-0"
                layers={project.layers}
                activeLayerId={activeLayerId}
                onSelectLayer={setActiveLayerId}
                onAddLayer={handleAddLayer}
                onDuplicateLayer={handleDuplicateLayer}
                onDeleteLayer={handleDeleteLayer}
                onUpdateLayer={handleUpdateLayer}
                onMoveLayer={handleMoveLayer}
                onMergeLayerDown={handleMergeLayerDown}
                rigs={project.rigs}
                frames={project.frames}
                currentFrameIndex={currentFrameIndex}
                activeRigId={activeRigId}
                selectedBoneId={selectedBoneId}
                rigMode={rigMode}
                autoKeyRig={autoKeyRig}
                showBonesAlways={showBonesAlways}
                requestedTab={requestedInspectorTab}
                onClearRequestedTab={() => setRequestedInspectorTab(null)}
                onSelectRig={(rid) => {
                  setActiveRigId(rid);
                  const r = project.rigs?.find((item) => item.id === rid);
                  setSelectedBoneId(r?.bones[0]?.id || null);
                }}
                onSelectBone={(rid, bid) => {
                  setActiveRigId(rid);
                  setSelectedBoneId(bid);
                }}
                onChangeRigMode={setRigMode}
                onToggleAutoKeyRig={() => setAutoKeyRig((v) => !v)}
                onToggleShowBonesAlways={() => setShowBonesAlways((v) => !v)}
                onSpawnPuppet={handleSpawnPuppet}
                onUpdateRig={handleUpdateRig}
                onDeleteRig={handleDeleteRig}
                onUpdateBonePose={handleUpdateBonePose}
                onUpdateBoneRest={handleUpdateBoneRest}
                onCreateBone={handleCreateBone}
                onDeleteBone={handleDeleteBone}
                onToggleRigKeyframe={handleToggleRigKeyframe}
                onResetRigPose={handleResetRigPose}
                onJumpRigKeyframe={handleJumpRigKeyframe}
                onApplyMotionPreset={handleApplyMotionPreset}
                onBakeRigToCels={(rid) => void handleBakeRigToCels(rid)}
                onSelectRigTool={() => setActiveTool('rig')}
                audio={project.audio}
                onUploadAudio={handleUploadAudio}
                onSetAudio={(track: AudioTrackData) =>
                  setProject((p) => (p ? { ...p, audio: track } : p))
                }
                onGenerateDemoAudio={handleGenerateDemoAudio}
                onUpdateAudio={(patch: Partial<AudioTrackData>) =>
                  setProject((p) => (p && p.audio ? { ...p, audio: { ...p.audio, ...patch } } : p))
                }
                onRemoveAudio={() => setProject((p) => (p ? { ...p, audio: null } : p))}
                onStartRecordingPlayback={() => {
                  setCurrentFrameIndex(0);
                  setIsPlaying(true);
                }}
                onStopRecordingPlayback={() => setIsPlaying(false)}
                onNotify={notify}
                currentViseme={project.frames[currentFrameIndex]?.viseme}
                onAutoLipSync={handleAutoLipSync}
                onAssignFrameViseme={handleAssignFrameViseme}
                width={project.width}
                height={project.height}
                backgroundColor={project.backgroundColor}
                screenSheetId={project.screenSheetId}
                showSafeZones={showSafeZones}
                onToggleSafeZones={() => setShowSafeZones((s) => !s)}
                onOpenSheets={() => setShowSheetsModal(true)}
                onChangeStage={handleChangeStage}
                onionSkin={project.onionSkin}
                onChangeOnionSkin={(patch: Partial<OnionSkinSettings>) =>
                  setProject({ ...project, onionSkin: { ...project.onionSkin, ...patch } })
                }
                showGrid={showGrid}
                onToggleGrid={() => setShowGrid((g) => !g)}
                gridSettings={gridSettings}
                onChangeGridSettings={(patch) =>
                  setGridSettings((prev) => ({ ...prev, ...patch }))
                }
              />
            )}
          </div>
        )}
      </div>

      {/* Bottom Timeline & Frame Manager (hidden when docked in Storyboard Grid) */}
      {layout !== 'storyboard' && (
        <Timeline
          variant={layout === 'focus' ? 'compact' : 'strip'}
          frames={project.frames}
          layers={project.layers}
          rigs={project.rigs}
          width={project.width}
          height={project.height}
          backgroundColor={project.backgroundColor}
          fps={project.fps}
          currentFrameIndex={currentFrameIndex}
          isPlaying={isPlaying}
          loop={loop}
          audio={project.audio}
          hasCopiedFrame={Boolean(copiedFrame)}
          onTogglePlay={handleTogglePlay}
          onToggleLoop={() => setLoop((l) => !l)}
          onStepFrame={handleStepFrame}
          onSelectFrame={(idx) => {
            setIsPlaying(false);
            setCurrentFrameIndex(idx);
          }}
          onAddFrame={handleAddFrame}
          onDuplicateFrame={handleDuplicateFrame}
          onDeleteFrame={handleDeleteFrame}
          onMoveFrame={handleMoveFrame}
          onCopyFrame={handleCopyFrame}
          onPasteFrame={handlePasteFrame}
          onSetFrameHold={handleSetFrameHold}
        />
      )}

      {/* Export Studio Modal */}
      {showExportModal && (
        <ExportModal
          project={project}
          currentFrameIndex={currentFrameIndex}
          onClose={() => setShowExportModal(false)}
          onNotify={notify}
        />
      )}

      {/* Projects Hub Modal */}
      {showProjectsModal && (
        <ProjectsModal
          activeProjectId={project.id}
          activeProjectName={project.name}
          activeStorageScope={project.storageScope || 'browser'}
          onSelectProject={(loaded, deviceHandle) => {
            deviceFileHandleRef.current = deviceHandle || null;
            lastDeviceSavedRef.current = loaded;
            setDeviceDirty(false);
            setIsPlaying(false);
            setPast([]);
            setFuture([]);
            setProject(loaded);
            setCurrentFrameIndex(0);
            setActiveLayerId(loaded.layers[loaded.layers.length - 1]?.id || '');
            fitCanvasToViewport(loaded.width, loaded.height);
          }}
          onSaveCurrentAndRemoveFromBrowser={handleSaveCurrentAndRemoveFromBrowser}
          onClose={() => setShowProjectsModal(false)}
          onNotify={notify}
        />
      )}

      {/* Animation Screen Sheets Modal (YouTube, TikTok, Instagram, Cinema, Game Dev) */}
      {showSheetsModal && (
        <ScreenSheetsModal
          currentWidth={project.width}
          currentHeight={project.height}
          currentScreenSheetId={project.screenSheetId}
          onApplyToCurrent={handleApplyScreenSheet}
          onCreateNewFromSheet={handleCreateNewFromSheet}
          onClose={() => setShowSheetsModal(false)}
        />
      )}

      {/* Offline & Windows Desktop (.exe) Modal */}
      {showDesktopModal && (
        <DesktopAppModal onClose={() => setShowDesktopModal(false)} onNotify={notify} />
      )}

      {/* Non-intrusive Studio Toast tucked neatly below TopBar */}
      {toastMsg && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-lg bg-[var(--cd-surface)] border border-[var(--cd-border-strong)] text-xs font-medium text-[var(--cd-text)] shadow-xl pointer-events-none">
          {toastMsg}
        </div>
      )}
      </div>
    </div>
  );
}
