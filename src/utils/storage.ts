import { AnimationProject, ProjectSummary } from '../types/animation';
import { generateThumbnailDataUrl } from './drawing';

const DB_NAME = 'CelDraftStudioDB';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const ACTIVE_PROJECT_KEY = 'celdraft_active_project_id';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectToDB(project: AnimationProject): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    store.put({ ...project, updatedAt: Date.now() });
    tx.oncomplete = () => {
      try {
        localStorage.setItem(ACTIVE_PROJECT_KEY, project.id);
      } catch {
        // Ignore quota errors on localStorage key
      }
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadProjectFromDB(id: string): Promise<AnimationProject | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.get(id);
    req.onsuccess = () => resolve((req.result as AnimationProject) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteProjectFromDB(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listProjectsFromDB(): Promise<AnimationProject[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as AnimationProject[]) || [];
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function listProjectSummaries(): Promise<ProjectSummary[]> {
  const projects = await listProjectsFromDB();
  const summaries: ProjectSummary[] = [];
  for (const proj of projects) {
    let thumbnailUrl = '';
    if (proj.frames.length > 0) {
      thumbnailUrl = await generateThumbnailDataUrl(
        proj.frames[0],
        proj.layers,
        proj.width,
        proj.height,
        proj.backgroundColor,
        180,
        proj.rigs,
        proj.frames,
        0
      ).catch(() => '');
    }
    summaries.push({
      id: proj.id,
      name: proj.name,
      width: proj.width,
      height: proj.height,
      fps: proj.fps,
      frameCount: proj.frames.length,
      thumbnailUrl,
      updatedAt: proj.updatedAt,
    });
  }
  return summaries;
}

export function getLastActiveProjectId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function clearLastActiveProjectId(): void {
  try {
    localStorage.removeItem(ACTIVE_PROJECT_KEY);
  } catch {
    // ignore
  }
}

export async function clearAllProjectsFromDB(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    store.clear();
    tx.oncomplete = () => {
      clearLastActiveProjectId();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function buildProjectFilename(name: string): string {
  const slug =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'animata-project';
  return `${slug}.animata.json`;
}

export interface DeviceFileHandleLike {
  name?: string;
  createWritable?: () => Promise<{
    write: (data: string | Blob) => Promise<void>;
    close: () => Promise<void>;
  }>;
  getFile?: () => Promise<File>;
}

function canUseNativeFilePicker(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.self !== window.top) return false;
  } catch {
    return false;
  }
  return typeof (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker === 'function';
}

export async function saveProjectToPersonalDevice(
  project: AnimationProject,
  existingHandle?: DeviceFileHandleLike | null,
  forceNewLocation = false
): Promise<{
  handle: DeviceFileHandleLike | null;
  filename: string;
  method: 'picker' | 'download';
  cancelled?: boolean;
}> {
  const filename = buildProjectFilename(project.name);
  const payload: AnimationProject = {
    ...project,
    updatedAt: Date.now(),
  };
  const jsonText = JSON.stringify(payload, null, 2);

  // If we already have a writable handle from this session, save directly in-place
  if (!forceNewLocation && existingHandle?.createWritable) {
    try {
      const writable = await existingHandle.createWritable();
      await writable.write(jsonText);
      await writable.close();
      return {
        handle: existingHandle,
        filename: existingHandle.name || filename,
        method: 'picker',
      };
    } catch {
      // Fall through to picker or download if permission lapsed
    }
  }

  if (canUseNativeFilePicker()) {
    try {
      const pickerFn = (
        window as unknown as {
          showSaveFilePicker: (opts: unknown) => Promise<DeviceFileHandleLike>;
        }
      ).showSaveFilePicker;
      const handle = await pickerFn({
        suggestedName: filename,
        types: [
          {
            description: 'Animata Animation Project',
            accept: { 'application/json': ['.animata.json', '.celdraft.json', '.json'] },
          },
        ],
      });
      if (handle.createWritable) {
        const writable = await handle.createWritable();
        await writable.write(jsonText);
        await writable.close();
        return {
          handle,
          filename: handle.name || filename,
          method: 'picker',
        };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { handle: existingHandle || null, filename, method: 'picker', cancelled: true };
      }
      // SecurityError or unsupported: fall back to direct file download
    }
  }

  const blob = new Blob([jsonText], { type: 'application/json' });
  downloadBlob(blob, filename);
  return {
    handle: null,
    filename,
    method: 'download',
  };
}

export function parseImportedProjectText(
  text: string,
  options?: { keepDeviceOnly?: boolean }
): AnimationProject {
  const parsed = JSON.parse(text) as AnimationProject;
  if (!parsed.frames || !parsed.layers || !parsed.width || !parsed.height) {
    throw new Error('Invalid Animata project file');
  }
  return {
    ...parsed,
    id: `proj_${Date.now()}`,
    storageScope: options?.keepDeviceOnly ? 'device-only' : parsed.storageScope,
    updatedAt: Date.now(),
  };
}

export async function openProjectFromNativePicker(options?: {
  keepDeviceOnly?: boolean;
}): Promise<{ project: AnimationProject; handle: DeviceFileHandleLike } | null> {
  if (typeof window === 'undefined') return null;
  try {
    if (window.self !== window.top) return null;
  } catch {
    return null;
  }
  const openFn = (
    window as unknown as {
      showOpenFilePicker?: (opts: unknown) => Promise<DeviceFileHandleLike[]>;
    }
  ).showOpenFilePicker;
  if (typeof openFn !== 'function') return null;

  const handles = await openFn({
    multiple: false,
    types: [
      {
        description: 'Animata Project File',
        accept: { 'application/json': ['.animata.json', '.celdraft.json', '.json'] },
      },
    ],
  });
  const handle = handles?.[0];
  if (!handle?.getFile) return null;
  const file = await handle.getFile();
  const text = await file.text();
  return {
    project: parseImportedProjectText(text, options),
    handle,
  };
}

