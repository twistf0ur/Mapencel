import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Film,
  Layers,
  Mic,
  MonitorDown,
  Paintbrush,
  Palette,
  Play,
  Type,
} from 'lucide-react';
import {
  ArtThemeId,
  FontMoodId,
  WorkbenchTexture,
  WorkspaceLayout,
} from '../types/animation';
import {
  ART_THEMES,
  FONT_MOODS,
  WORKBENCH_TEXTURES,
} from '../utils/themes';

interface LandingPageProps {
  hasSavedProjects: boolean;
  artTheme: ArtThemeId;
  onChangeArtTheme: (id: ArtThemeId) => void;
  fontMood: FontMoodId;
  onChangeFontMood: (id: FontMoodId) => void;
  workbenchTexture: WorkbenchTexture;
  onChangeWorkbenchTexture: (texture: WorkbenchTexture) => void;
  onEnterStudio: (options?: {
    layout?: WorkspaceLayout;
    blankPreset?: {
      name: string;
      width: number;
      height: number;
      fps: number;
      screenSheetId?: string;
    };
  }) => void;
  onOpenDesktopApp?: () => void;
}

const CAPABILITY_LIST = [
  {
    num: '03.',
    page: 'p. 06',
    title: 'Multi-Layer Cel Stack',
    desc: 'Separate stage backgrounds, rough pencils, ink linework, color fills, and mouth rigs with Normal, Multiply, and Screen blend modes.',
  },
  {
    num: '04.',
    page: 'p. 07',
    title: 'Tactile Brush & Transform Tools',
    desc: 'Draw with Ink, Pencil, Marker, or Spray presets, flood-fill enclosed shapes, stamp text, and resize or flip from all sides.',
  },
  {
    num: '05.',
    page: 'p. 08',
    title: 'Private Personal-Device Saving',
    desc: 'Save sketchbooks directly to your personal folder or USB drive in Private Device-Only mode so other users on shared computers cannot access or copy your work.',
  },
];

const LAYOUT_CARDS: {
  id: WorkspaceLayout;
  title: string;
  desc: string;
}[] = [
  {
    id: 'studio',
    title: 'Classic Spread',
    desc: 'Tools on the left margin, layers on the right, and a flipbook strip anchored below.',
  },
  {
    id: 'storyboard',
    title: 'Storyboard Folio',
    desc: 'Multi-column contact sheet docked on the right for organizing chapters at a glance.',
  },
  {
    id: 'focus',
    title: 'Focus Desk',
    desc: 'Slim tool margin and compact strip that dedicate nearly the entire spread to drawing.',
  },
  {
    id: 'mirrored',
    title: 'Left-Handed',
    desc: 'Mirrored tool tray on the right page edge for natural left-hand stylus ergonomics.',
  },
];

const EXPORT_FORMATS = [
  {
    format: 'Video (MP4 / WebM with Audio)',
    detail: 'Frame-accurate video rendering with synchronized project audio and loop repeats.',
  },
  {
    format: 'Animated GIF',
    detail: 'Quantized palette loop matching exact frame rate and hold durations.',
  },
  {
    format: 'Sprite Sheet + JSON Atlas',
    detail: 'Configurable column grid packed with frame coordinates for 2D game engines.',
  },
  {
    format: 'PNG Sequence (.zip)',
    detail: 'Numbered lossless frames bundled into a single archive for video compositing.',
  },
  {
    format: 'Project Archive (.animata.json)',
    detail: 'Complete portable snapshot preserving layers, audio tracks, and visemes.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  hasSavedProjects,
  artTheme,
  onChangeArtTheme,
  fontMood,
  onChangeFontMood,
  workbenchTexture,
  onChangeWorkbenchTexture,
  onEnterStudio,
  onOpenDesktopApp,
}) => {
  const [heroImgError, setHeroImgError] = useState(false);
  const [onionImgError, setOnionImgError] = useState(false);
  const [lipImgError, setLipImgError] = useState(false);

  const textureClass =
    workbenchTexture === 'dots'
      ? 'workbench-dots'
      : workbenchTexture === 'grid'
      ? 'workbench-grid'
      : '';

  return (
    <div className="min-h-screen bg-[var(--cd-bg)] text-[var(--cd-text)] flex flex-col transition-colors duration-200">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[var(--cd-surface)]/95 backdrop-blur-md border-b border-[var(--cd-border-strong)]">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            className="flex items-center gap-2.5 text-lg font-display font-bold tracking-tight text-[var(--cd-text)] whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-5 h-5 text-[var(--cd-accent)] shrink-0" />
            <span>Animata</span>
          </a>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--cd-text-muted)]">
            <a
              href="#capabilities"
              className="hover:text-[var(--cd-text)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Chapters
            </a>
            <a
              href="#atmosphere"
              className="hover:text-[var(--cd-text)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Binding &amp; Type
            </a>
            <a
              href="#exports"
              className="hover:text-[var(--cd-text)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Editions
            </a>
            <a
              href="#quickstart"
              className="hover:text-[var(--cd-text)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Quick Start
            </a>
          </nav>

          {/* Zone 3: Offline Download + Primary CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            {onOpenDesktopApp && (
              <button
                type="button"
                onClick={onOpenDesktopApp}
                title="How to Download for Offline Use / Desktop App (.exe)"
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border-strong)] text-xs font-medium text-[var(--cd-text)] transition-colors whitespace-nowrap shrink-0"
              >
                <MonitorDown className="w-3.5 h-3.5 text-[var(--cd-secondary)]" />
                <span className="hidden sm:inline">Offline / .exe</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onEnterStudio()}
              className="px-4 py-2 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {hasSavedProjects ? 'Resume Folio' : 'Open Book'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className={`flex-1 ${textureClass}`}>
        {/* Section 1: Hardcover Open Book Title Spread */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-14 lg:pb-20">
          <div className="p-2.5 sm:p-3.5 rounded-2xl book-cover-frame">
            <div className="relative rounded-xl bg-[var(--cd-surface)] border border-[var(--cd-border-strong)] book-folio-pages overflow-hidden">
              {/* Top-Right Ribbon Bookmark */}
              <div
                aria-hidden="true"
                className="hidden sm:block absolute top-0 right-8 w-5 h-10 bg-[var(--cd-accent)] book-ribbon z-20 shadow-md"
              />

              {/* Center Book Spine Shadow on Desktop */}
              <div
                aria-hidden="true"
                className="hidden lg:block pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-12 book-spine-gutter z-10"
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                {/* Verso (Left Page): Book Title Page */}
                <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[var(--cd-border)]">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[var(--cd-text-faint)] pb-4 mb-7 border-b border-[var(--cd-border)]">
                      <span>FOLIO EDITION · 2D ANIMATION</span>
                      <span>p. 01</span>
                    </div>

                    <h1
                      className="font-display font-bold tracking-tight text-[var(--cd-text)] leading-[1.08] mb-5"
                      style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.35rem)', textWrap: 'balance' }}
                    >
                      Frame-by-frame animation, bound like a living sketchbook.
                    </h1>

                    <p className="text-base text-[var(--cd-text-muted)] leading-relaxed max-w-xl mb-8">
                      Turn every page of your story with directional onion skinning, multi-layer
                      cel compositing, in-app microphone voice recording, private personal-device
                      saving, and instant video, GIF, or sprite sheet printing.
                    </p>

                    <div className="flex flex-wrap items-center gap-3.5 mb-8">
                      <button
                        type="button"
                        onClick={() => onEnterStudio()}
                        className="px-6 py-3 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>{hasSavedProjects ? 'Open Sketchbook' : 'Start First Chapter'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onEnterStudio({
                            blankPreset: {
                              name: 'YouTube 16:9 Animation',
                              width: 1280,
                              height: 720,
                              fps: 24,
                              screenSheetId: 'youtube-hd',
                            },
                          })
                        }
                        className="px-5 py-3 rounded-lg bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border-strong)] text-sm font-medium text-[var(--cd-text)] transition-colors whitespace-nowrap shrink-0"
                      >
                        New 16:9 Folio Sheet
                      </button>
                    </div>
                  </div>

                  <div className="pt-5 border-t border-[var(--cd-border)] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--cd-text-faint)]">
                    <span>In-app voice recording</span>
                    <span aria-hidden="true">·</span>
                    <span>Private device-only save</span>
                    <span aria-hidden="true">·</span>
                    <span>Works offline</span>
                  </div>
                </div>

                {/* Recto (Right Page): Frontispiece Plate */}
                <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 bg-[var(--cd-surface)] flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[var(--cd-text-faint)] pb-4 mb-6 border-b border-[var(--cd-border)]">
                    <span>FRONTISPIECE</span>
                    <span>p. 02</span>
                  </div>

                  <div className="flex-1 flex flex-col">
                    <div className="flex-1 rounded-lg p-1.5 border border-[var(--cd-border-strong)] bg-[var(--cd-bg)]">
                      <div className="w-full h-full rounded overflow-hidden border border-[var(--cd-border)] bg-[var(--cd-surface-alt)] aspect-video lg:aspect-auto lg:min-h-[300px]">
                        {!heroImgError ? (
                          <img
                            src="./src/assets/images/hero_animation_desk_1795098019495.jpg"
                            alt="Animator drawing frame-by-frame onion-skin character poses on a studio pen display"
                            referrerPolicy="no-referrer"
                            onError={() => setHeroImgError(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full min-h-[260px] flex flex-col items-center justify-center p-8 text-center">
                            <Film className="w-10 h-10 text-[var(--cd-accent)] mb-3" />
                            <span className="font-display text-base font-semibold text-[var(--cd-text)]">
                              Plate I — Animata Sketchbook Desk
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between text-xs text-[var(--cd-text-muted)]">
                      <span className="font-display italic">
                        Plate I. Hand-drawn keyframes &amp; light-table sheets.
                      </span>
                      <span className="font-mono text-[11px] text-[var(--cd-text-faint)]">
                        Fig. 1
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Chapter I — Illustrated Capabilities Spread */}
        <section id="capabilities" className="max-w-6xl mx-auto px-4 sm:px-6 pb-14 lg:pb-20">
          <div className="rounded-xl bg-[var(--cd-surface)] border border-[var(--cd-border-strong)] book-folio-pages p-7 sm:p-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-8 border-b border-[var(--cd-border)]">
              <div className="max-w-2xl">
                <div className="text-[11px] font-mono text-[var(--cd-accent)] font-semibold mb-2">
                  CHAPTER I · CRAFT &amp; MOTION
                </div>
                <h2
                  className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cd-text)] mb-2"
                  style={{ textWrap: 'balance' }}
                >
                  Built around the traditional animation folio
                </h2>
                <p className="text-sm sm:text-base text-[var(--cd-text-muted)] leading-relaxed">
                  Every page and margin tool maps directly to traditional 2D frame production—without
                  bloated menus or cloud render queues.
                </p>
              </div>
              <span className="font-mono text-xs text-[var(--cd-text-faint)] shrink-0">
                pp. 03–08
              </span>
            </div>

            {/* Asymmetric 2-Row Plate Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
              {/* Feature 01 (2-col span visual plate) */}
              <div className="lg:col-span-2 rounded-lg border border-[var(--cd-border-strong)] bg-[var(--cd-bg)]/45 overflow-hidden grid grid-cols-1 md:grid-cols-2">
                <div className="p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs font-mono text-[var(--cd-accent)] mb-2">
                      <span>01. Onion Skinning</span>
                      <span className="text-[var(--cd-text-faint)]">p. 03</span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-[var(--cd-text)] mb-3">
                      See spacing and arcs across turned pages
                    </h3>
                    <p className="text-sm text-[var(--cd-text-muted)] leading-relaxed">
                      Toggle translucent Rose previews for up to three previous pages and Sky blue
                      previews for upcoming frames, with adjustable vellum ghost opacity.
                    </p>
                  </div>
                  <div className="pt-6 text-xs font-mono text-[var(--cd-text-faint)] tabular-nums border-t border-[var(--cd-border)] mt-5">
                    Prev 0–3 pages · Next 0–3 pages · Key O
                  </div>
                </div>
                <div className="bg-[var(--cd-surface-alt)] border-t md:border-t-0 md:border-l border-[var(--cd-border)] min-h-[220px]">
                  {!onionImgError ? (
                    <img
                      src="./src/assets/images/bento_onion_skin_1795098018991.jpg"
                      alt="Layered rose and sky-blue onion skin character keyframes on a light-table"
                      referrerPolicy="no-referrer"
                      onError={() => setOnionImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-6">
                      <Layers className="w-8 h-8 text-[var(--cd-secondary)]" />
                    </div>
                  )}
                </div>
              </div>

              {/* Feature 02 (1-col visual plate) */}
              <div className="rounded-lg border border-[var(--cd-border-strong)] bg-[var(--cd-bg)]/45 overflow-hidden flex flex-col">
                <div className="h-44 bg-[var(--cd-surface-alt)] border-b border-[var(--cd-border)]">
                  {!lipImgError ? (
                    <img
                      src="./src/assets/images/bento_lip_sync_1795098020103.jpg"
                      alt="Mouth viseme keyframes paired with an audio waveform"
                      referrerPolicy="no-referrer"
                      onError={() => setLipImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Mic className="w-8 h-8 text-[var(--cd-accent)]" />
                    </div>
                  )}
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs font-mono text-[var(--cd-secondary)] mb-2">
                      <span>02. Voice Recording &amp; Lip Sync</span>
                      <span className="text-[var(--cd-text-faint)]">p. 05</span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-[var(--cd-text)] mb-2">
                      Record voiceovers &amp; auto-sync mouths
                    </h3>
                    <p className="text-sm text-[var(--cd-text-muted)] leading-relaxed">
                      Record dialogue directly from your mic while watching your frames play—or
                      import MP3/WAV audio—to analyze RMS speech energy and stamp lip-synced mouths.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Clean numbered editorial list with hairline page dividers */}
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--cd-border)] border border-[var(--cd-border)] rounded-lg bg-[var(--cd-surface)]">
              {CAPABILITY_LIST.map((cap) => (
                <div key={cap.num} className="p-6">
                  <div className="flex items-center justify-between font-mono text-xs text-[var(--cd-text-faint)] mb-2">
                    <span>{cap.num}</span>
                    <span>{cap.page}</span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-[var(--cd-text)] mb-2">
                    {cap.title}
                  </h3>
                  <p className="text-sm text-[var(--cd-text-muted)] leading-relaxed">{cap.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: Chapter II — Book Binding, Typography & Studio Layouts */}
        <section id="atmosphere" className="max-w-6xl mx-auto px-4 sm:px-6 pb-14 lg:pb-20">
          <div className="rounded-xl bg-[var(--cd-surface)] border border-[var(--cd-border-strong)] book-folio-pages p-7 sm:p-10 space-y-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--cd-border)]">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-[var(--cd-accent)] font-semibold mb-2">
                  <Palette className="w-3.5 h-3.5" />
                  <span>CHAPTER II · BINDING, TYPE &amp; FOLIO LAYOUT</span>
                </div>
                <h2
                  className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cd-text)] mb-2"
                  style={{ textWrap: 'balance' }}
                >
                  Choose your book binding, paper ink, and typography
                </h2>
                <p className="text-sm text-[var(--cd-text-muted)] max-w-2xl">
                  Switch between warm cream paper folios and cloth-bound dark sketchbooks, pair
                  editorial book serif or grotesque display faces, and rule the page desk.
                </p>
              </div>
              <span className="font-mono text-xs text-[var(--cd-text-faint)] shrink-0">
                pp. 09–12
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* 5 Book Binding Themes */}
              <div className="lg:col-span-7 space-y-2.5">
                <div className="text-xs font-semibold text-[var(--cd-text-muted)]">
                  Book Binding &amp; Paper Palette
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {ART_THEMES.map((theme) => {
                    const active = theme.id === artTheme;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => onChangeArtTheme(theme.id)}
                        className={`p-3 rounded-lg border text-left transition-all flex items-start gap-2.5 ${
                          active
                            ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)] ring-1 ring-[var(--cd-accent)]/40'
                            : 'bg-[var(--cd-bg)]/45 border-[var(--cd-border)] hover:border-[var(--cd-border-strong)]'
                        }`}
                      >
                        {/* Mini Book Cover + Page Edge Chip */}
                        <div
                          className="w-8 h-9 rounded border shrink-0 flex overflow-hidden mt-0.5 shadow-sm"
                          style={{
                            borderColor: theme.tokens.borderStrong,
                            backgroundColor: theme.tokens.cover,
                          }}
                        >
                          <span
                            className="w-1.5 h-full"
                            style={{ backgroundColor: theme.tokens.spine }}
                          />
                          <span
                            className="flex-1 h-full"
                            style={{ backgroundColor: theme.tokens.surface }}
                          />
                          <span
                            className="w-1.5 h-full"
                            style={{ backgroundColor: theme.tokens.accent }}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display text-xs font-bold text-[var(--cd-text)] truncate">
                              {theme.name}
                            </span>
                            {active && (
                              <Check className="w-3.5 h-3.5 text-[var(--cd-accent)] shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--cd-text-muted)] truncate">
                            {theme.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Display Font + Page Surface */}
              <div className="lg:col-span-5 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cd-text-muted)]">
                    <Type className="w-3.5 h-3.5 text-[var(--cd-secondary)]" />
                    <span>Book &amp; Studio Typography</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {FONT_MOODS.map((f) => {
                      const active = f.id === fontMood;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => onChangeFontMood(f.id)}
                          className={`px-3 py-2 rounded-lg border text-left transition-colors ${
                            active
                              ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)] text-[var(--cd-text)]'
                              : 'bg-[var(--cd-bg)]/45 border-[var(--cd-border)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                          }`}
                        >
                          <div
                            className="text-xs font-bold truncate"
                            style={{ fontFamily: f.displayFamily }}
                          >
                            {f.name}
                          </div>
                          <div className="text-[10px] text-[var(--cd-text-faint)] truncate">
                            {f.sample}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--cd-text-muted)]">
                    Page Desk Ruling
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {WORKBENCH_TEXTURES.map((tex) => {
                      const active = tex.id === workbenchTexture;
                      return (
                        <button
                          key={tex.id}
                          type="button"
                          onClick={() => onChangeWorkbenchTexture(tex.id)}
                          className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)] text-[var(--cd-text)]'
                              : 'bg-[var(--cd-bg)]/45 border-[var(--cd-border)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                          }`}
                        >
                          {tex.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Book Spread Layouts */}
            <div id="layouts" className="pt-8 border-t border-[var(--cd-border)]">
              <div className="mb-6">
                <h3
                  className="font-display text-xl font-bold tracking-tight text-[var(--cd-text)] mb-1"
                  style={{ textWrap: 'balance' }}
                >
                  Open-book studio arrangements
                </h3>
                <p className="text-sm text-[var(--cd-text-muted)] max-w-xl">
                  Switch layouts anytime inside the book bar—or open directly into your preferred
                  margin arrangement.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {LAYOUT_CARDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onEnterStudio({ layout: card.id })}
                    className="group text-left p-4 rounded-lg border border-[var(--cd-border)] bg-[var(--cd-bg)]/45 hover:border-[var(--cd-accent)] transition-colors flex flex-col justify-between"
                  >
                    <div>
                      <div className="h-24 rounded-md bg-[var(--cd-surface)] border border-[var(--cd-border-strong)] p-2.5 mb-3.5 flex flex-col gap-1.5">
                        {card.id === 'studio' && (
                          <>
                            <div className="flex-1 flex gap-1.5">
                              <div className="w-5 rounded bg-[var(--cd-surface-hover)]" />
                              <div className="flex-1 rounded bg-[var(--cd-surface-alt)]" />
                              <div className="w-7 rounded bg-[var(--cd-surface-hover)]" />
                            </div>
                            <div className="h-4 rounded bg-[var(--cd-accent)]/80" />
                          </>
                        )}
                        {card.id === 'storyboard' && (
                          <div className="flex-1 flex gap-1.5">
                            <div className="w-5 rounded bg-[var(--cd-surface-hover)]" />
                            <div className="flex-1 rounded bg-[var(--cd-surface-alt)]" />
                            <div className="w-14 grid grid-cols-2 gap-1">
                              <div className="rounded bg-[var(--cd-accent)]/80" />
                              <div className="rounded bg-[var(--cd-accent)]/80" />
                              <div className="rounded bg-[var(--cd-accent)]/80" />
                              <div className="rounded bg-[var(--cd-accent)]/80" />
                            </div>
                          </div>
                        )}
                        {card.id === 'focus' && (
                          <>
                            <div className="flex-1 flex gap-1.5">
                              <div className="w-3 rounded bg-[var(--cd-surface-hover)]" />
                              <div className="flex-1 rounded bg-[var(--cd-surface-alt)]" />
                            </div>
                            <div className="h-2.5 rounded bg-[var(--cd-accent)]/80" />
                          </>
                        )}
                        {card.id === 'mirrored' && (
                          <>
                            <div className="flex-1 flex gap-1.5">
                              <div className="w-7 rounded bg-[var(--cd-surface-hover)]" />
                              <div className="flex-1 rounded bg-[var(--cd-surface-alt)]" />
                              <div className="w-5 rounded bg-[var(--cd-surface-hover)]" />
                            </div>
                            <div className="h-4 rounded bg-[var(--cd-accent)]/80" />
                          </>
                        )}
                      </div>

                      <h4 className="font-display text-sm font-bold text-[var(--cd-text)] mb-1">
                        {card.title}
                      </h4>
                      <p className="text-xs text-[var(--cd-text-muted)] leading-relaxed mb-3.5">
                        {card.desc}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 text-xs font-semibold text-[var(--cd-accent)] group-hover:translate-x-0.5 transition-transform">
                      <span>Open {card.title}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Chapter III — Editions Index & Quick-Start Folios */}
        <section id="exports" className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
          <div className="relative rounded-xl bg-[var(--cd-surface)] border border-[var(--cd-border-strong)] book-folio-pages overflow-hidden">
            <div
              aria-hidden="true"
              className="hidden lg:block pointer-events-none absolute inset-y-0 left-[58.333%] -translate-x-1/2 w-10 book-spine-gutter z-10"
            />
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left Page: Printed Editions Index */}
              <div className="lg:col-span-7 p-7 sm:p-10 border-b lg:border-b-0 lg:border-r border-[var(--cd-border)]">
                <div className="flex items-center justify-between text-[11px] font-mono text-[var(--cd-text-faint)] pb-3 mb-5 border-b border-[var(--cd-border)]">
                  <span>CHAPTER III · EDITION INDEX</span>
                  <span>p. 13</span>
                </div>

                <h2
                  className="font-display text-2xl font-bold tracking-tight text-[var(--cd-text)] mb-2"
                  style={{ textWrap: 'balance' }}
                >
                  Ready to print for social loops and game engines
                </h2>
                <p className="text-sm text-[var(--cd-text-muted)] mb-6 max-w-xl">
                  Render transparent or solid-paper exports locally with adjustable scale, audio
                  mixing, and column packing.
                </p>

                <div className="divide-y divide-[var(--cd-border)] border border-[var(--cd-border)] rounded-lg bg-[var(--cd-bg)]/35">
                  {EXPORT_FORMATS.map((item) => (
                    <div
                      key={item.format}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <span className="font-display text-sm font-semibold text-[var(--cd-text)]">
                        {item.format}
                      </span>
                      <span className="text-xs text-[var(--cd-text-muted)] sm:text-right">
                        {item.detail}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Page: Quick-Start Chapter Launcher */}
              <div id="quickstart" className="lg:col-span-5 p-7 sm:p-10 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[var(--cd-text-faint)] pb-3 mb-5 border-b border-[var(--cd-border)]">
                    <span>QUICK-START FOLIOS</span>
                    <span>p. 14</span>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--cd-accent)] mb-2">
                    <Paintbrush className="w-3.5 h-3.5" />
                    <span>Platform Page Sizes</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-[var(--cd-text)] mb-2">
                    Open a pre-ruled screen sheet
                  </h3>
                  <p className="text-sm text-[var(--cd-text-muted)] mb-5">
                    Start directly on a sized page with built-in UI safe-zone guides for YouTube,
                    TikTok, Reels, or 2D game sprites.
                  </p>

                  <div className="divide-y divide-[var(--cd-border)] border border-[var(--cd-border)] rounded-lg bg-[var(--cd-bg)]/35 mb-6 overflow-hidden">
                    {[
                      {
                        name: 'YouTube 16:9 HD',
                        width: 1280,
                        height: 720,
                        fps: 24,
                        screenSheetId: 'youtube-hd',
                      },
                      {
                        name: 'TikTok Vertical 9:16',
                        width: 1080,
                        height: 1920,
                        fps: 30,
                        screenSheetId: 'tiktok-vertical',
                      },
                      {
                        name: 'YouTube Shorts 9:16',
                        width: 1080,
                        height: 1920,
                        fps: 30,
                        screenSheetId: 'youtube-shorts',
                      },
                      {
                        name: 'Instagram 4:5 Portrait',
                        width: 1080,
                        height: 1350,
                        fps: 15,
                        screenSheetId: 'instagram-portrait',
                      },
                      {
                        name: '2D Game Sprite 1:1',
                        width: 512,
                        height: 512,
                        fps: 12,
                        screenSheetId: 'game-sprite-tile',
                      },
                    ].map((preset) => (
                      <button
                        key={preset.screenSheetId}
                        type="button"
                        onClick={() => onEnterStudio({ blankPreset: preset })}
                        className="w-full px-4 py-2.5 hover:bg-[var(--cd-surface-alt)] flex items-center justify-between text-xs transition-colors"
                      >
                        <span className="font-semibold text-[var(--cd-text)]">{preset.name}</span>
                        <span className="font-mono text-[var(--cd-text-muted)] tabular-nums">
                          {preset.width}×{preset.height} · {preset.fps} FPS
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onEnterStudio()}
                  className="w-full py-3 px-4 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{hasSavedProjects ? 'Resume Active Folio' : 'Open Studio Book'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Book Colophon Footer */}
      <footer className="border-t border-[var(--cd-border-strong)] bg-[var(--cd-surface)]">
        <div className="max-w-6xl mx-auto px-6 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--cd-text-faint)]">
          <div className="flex items-center gap-2 text-[var(--cd-text-muted)] font-semibold">
            <span className="font-display">Animata</span>
            <span aria-hidden="true">·</span>
            <span className="font-normal text-[var(--cd-text-faint)]">
              Illustrated Frame-by-Frame Sketchbook Studio
            </span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#capabilities" className="hover:text-[var(--cd-text)] transition-colors">
              Chapters
            </a>
            <a href="#atmosphere" className="hover:text-[var(--cd-text)] transition-colors">
              Binding &amp; Type
            </a>
            <a href="#exports" className="hover:text-[var(--cd-text)] transition-colors">
              Editions
            </a>
            {onOpenDesktopApp && (
              <button
                type="button"
                onClick={onOpenDesktopApp}
                className="hover:text-[var(--cd-text)] transition-colors"
              >
                Offline Download
              </button>
            )}
            <button
              type="button"
              onClick={() => onEnterStudio()}
              className="text-[var(--cd-accent)] hover:underline font-medium"
            >
              Open Book
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
