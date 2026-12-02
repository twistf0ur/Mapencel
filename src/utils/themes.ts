import { ArtThemeId, FontMoodId, WorkbenchTexture } from '../types/animation';

export interface ArtThemePalette {
  id: ArtThemeId;
  name: string;
  subtitle: string;
  mode: 'dark' | 'light';
  defaultFont: FontMoodId;
  defaultTexture: WorkbenchTexture;
  tokens: {
    bg: string;
    cover: string;
    spine: string;
    surface: string;
    surfaceAlt: string;
    surfaceHover: string;
    border: string;
    borderStrong: string;
    text: string;
    textMuted: string;
    textFaint: string;
    accent: string;
    accentHover: string;
    accentText: string;
    secondary: string;
    dot: string;
    checkerA: string;
    checkerB: string;
  };
}

export const ART_THEMES: ArtThemePalette[] = [
  {
    id: 'sumi-paper',
    name: 'Sumi & Washi',
    subtitle: 'Cream folio pages & vermilion ribbon',
    mode: 'light',
    defaultFont: 'atelier-serif',
    defaultTexture: 'grid',
    tokens: {
      bg: '#E6DFD1',
      cover: '#3D2E24',
      spine: '#2A1F18',
      surface: '#FBF7EE',
      surfaceAlt: '#EFE8D8',
      surfaceHover: '#E4DBC7',
      border: '#D6CCB8',
      borderStrong: '#BCAE95',
      text: '#1E1A16',
      textMuted: '#5B5146',
      textFaint: '#7D7265',
      accent: '#B83D24',
      accentHover: '#CC4A2F',
      accentText: '#FFFFFF',
      secondary: '#265D82',
      dot: '#C5B9A3',
      checkerA: '#EFE8DA',
      checkerB: '#E1D9C7',
    },
  },
  {
    id: 'risograph-studio',
    name: 'Risograph Press',
    subtitle: 'Bristol book paper & cobalt ink',
    mode: 'light',
    defaultFont: 'atelier-serif',
    defaultTexture: 'dots',
    tokens: {
      bg: '#DFE6F0',
      cover: '#1D2D4F',
      spine: '#131F38',
      surface: '#FCFDFE',
      surfaceAlt: '#EAF0F8',
      surfaceHover: '#DCE5F2',
      border: '#CBD5E5',
      borderStrong: '#AEBED6',
      text: '#131926',
      textMuted: '#4A5770',
      textFaint: '#6C7A94',
      accent: '#234BE3',
      accentHover: '#355DF0',
      accentText: '#FFFFFF',
      secondary: '#D9435A',
      dot: '#BAC7DC',
      checkerA: '#E9EEF5',
      checkerB: '#DCE4F0',
    },
  },
  {
    id: 'charcoal-atelier',
    name: 'Charcoal Atelier',
    subtitle: 'Black cloth hardcover & vermilion cel',
    mode: 'dark',
    defaultFont: 'atelier-serif',
    defaultTexture: 'dots',
    tokens: {
      bg: '#101217',
      cover: '#08090C',
      spine: '#040507',
      surface: '#171A22',
      surfaceAlt: '#1E232D',
      surfaceHover: '#272D3B',
      border: '#2A303E',
      borderStrong: '#3B4458',
      text: '#F3F1EC',
      textMuted: '#A1A6B3',
      textFaint: '#707787',
      accent: '#FF5A36',
      accentHover: '#FF6E4E',
      accentText: '#FFFFFF',
      secondary: '#38BDF8',
      dot: '#2F3647',
      checkerA: '#1C1F26',
      checkerB: '#252932',
    },
  },
  {
    id: 'prussian-blueprint',
    name: 'Prussian Blueprint',
    subtitle: 'Midnight indigo binding & amber gold',
    mode: 'dark',
    defaultFont: 'atelier-serif',
    defaultTexture: 'grid',
    tokens: {
      bg: '#0A121C',
      cover: '#060B12',
      spine: '#03060A',
      surface: '#121E2F',
      surfaceAlt: '#192940',
      surfaceHover: '#223654',
      border: '#243752',
      borderStrong: '#344E72',
      text: '#EFF3F9',
      textMuted: '#99ADC9',
      textFaint: '#6A82A3',
      accent: '#E59A38',
      accentHover: '#F0AA4A',
      accentText: '#14110B',
      secondary: '#5AC8E8',
      dot: '#283F60',
      checkerA: '#152233',
      checkerB: '#1C2C42',
    },
  },
  {
    id: 'forest-gouache',
    name: 'Sage & Gouache',
    subtitle: 'Forest cloth folio & raw sienna',
    mode: 'dark',
    defaultFont: 'atelier-serif',
    defaultTexture: 'dots',
    tokens: {
      bg: '#0E1512',
      cover: '#070B09',
      spine: '#030605',
      surface: '#151F1B',
      surfaceAlt: '#1D2A24',
      surfaceHover: '#25362E',
      border: '#273830',
      borderStrong: '#364D42',
      text: '#F1F4F0',
      textMuted: '#99AEA3',
      textFaint: '#6B8276',
      accent: '#DE7A48',
      accentHover: '#EC8A59',
      accentText: '#FFFFFF',
      secondary: '#5EEAD4',
      dot: '#2B3D35',
      checkerA: '#18231E',
      checkerB: '#202E27',
    },
  },
];

export interface FontMoodOption {
  id: FontMoodId;
  name: string;
  sample: string;
  displayFamily: string;
  sansFamily: string;
}

export const FONT_MOODS: FontMoodOption[] = [
  {
    id: 'atelier-serif',
    name: 'Atelier Book Serif',
    sample: 'Fraunces + Jakarta',
    displayFamily: '"Fraunces", Georgia, serif',
    sansFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'cel-grotesque',
    name: 'Cel Grotesque',
    sample: 'Bricolage + Jakarta',
    displayFamily: '"Bricolage Grotesque", "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    sansFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'studio-sans',
    name: 'Studio Clean',
    sample: 'Plus Jakarta Sans',
    displayFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    sansFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'drafting-mono',
    name: 'Typewriter Mono',
    sample: 'JetBrains Mono + Sans',
    displayFamily: '"JetBrains Mono", ui-monospace, monospace',
    sansFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  },
];

export const WORKBENCH_TEXTURES: { id: WorkbenchTexture; label: string }[] = [
  { id: 'dots', label: 'Dot Grid' },
  { id: 'grid', label: 'Ruled Grid' },
  { id: 'clean', label: 'Blank Paper' },
];

export function getArtTheme(id: ArtThemeId): ArtThemePalette {
  return ART_THEMES.find((t) => t.id === id) || ART_THEMES[0];
}

export function getFontMood(id: FontMoodId): FontMoodOption {
  return FONT_MOODS.find((f) => f.id === id) || FONT_MOODS[0];
}

export function applyArtAtmosphere(
  themeId: ArtThemeId,
  fontId: FontMoodId,
  texture: WorkbenchTexture
) {
  const theme = getArtTheme(themeId);
  const font = getFontMood(fontId);
  const root = document.documentElement;

  root.dataset.artTheme = theme.id;
  root.dataset.themeMode = theme.mode;
  root.dataset.workbenchTexture = texture;
  root.style.colorScheme = theme.mode;

  root.style.setProperty('--cd-bg', theme.tokens.bg);
  root.style.setProperty('--cd-cover', theme.tokens.cover);
  root.style.setProperty('--cd-spine', theme.tokens.spine);
  root.style.setProperty('--cd-surface', theme.tokens.surface);
  root.style.setProperty('--cd-surface-alt', theme.tokens.surfaceAlt);
  root.style.setProperty('--cd-surface-hover', theme.tokens.surfaceHover);
  root.style.setProperty('--cd-border', theme.tokens.border);
  root.style.setProperty('--cd-border-strong', theme.tokens.borderStrong);
  root.style.setProperty('--cd-text', theme.tokens.text);
  root.style.setProperty('--cd-text-muted', theme.tokens.textMuted);
  root.style.setProperty('--cd-text-faint', theme.tokens.textFaint);
  root.style.setProperty('--cd-accent', theme.tokens.accent);
  root.style.setProperty('--cd-accent-hover', theme.tokens.accentHover);
  root.style.setProperty('--cd-accent-text', theme.tokens.accentText);
  root.style.setProperty('--cd-secondary', theme.tokens.secondary);
  root.style.setProperty('--cd-dot', theme.tokens.dot);
  root.style.setProperty('--cd-checker-a', theme.tokens.checkerA);
  root.style.setProperty('--cd-checker-b', theme.tokens.checkerB);

  root.style.setProperty('--font-display', font.displayFamily);
  root.style.setProperty('--font-sans', font.sansFamily);
}

export const STORAGE_THEME_KEY = 'celdraft_art_theme';
export const STORAGE_FONT_KEY = 'celdraft_font_mood';
export const STORAGE_TEXTURE_KEY = 'celdraft_workbench_texture';
