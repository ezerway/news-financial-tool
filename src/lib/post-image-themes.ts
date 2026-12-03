export type PostImageAspect = '4:5' | '1:1';

export type PostImageStyleTheme =
  | 'obsidian_glow'
  | 'bloomberg_terminal'
  | 'editorial_ivory'
  | 'swiss_minimal'
  | 'emerald_wealth'
  | 'crimson_gazette'
  | 'royal_sapphire'
  | 'cyber_prism';

export type PostImageThemeId = PostImageStyleTheme;
export type PostImageThemeChoice = 'random' | PostImageStyleTheme;

export interface PostImageThemeMeta {
  id: PostImageStyleTheme;
  labelVi: string;
  labelEn: string;
  mode: 'dark' | 'light';
}

export const POST_IMAGE_THEMES: PostImageThemeMeta[] = [
  {
    id: 'obsidian_glow',
    labelVi: 'Obsidian Glow (Tối hiện đại)',
    labelEn: 'Obsidian Glow (Modern Dark)',
    mode: 'dark',
  },
  {
    id: 'bloomberg_terminal',
    labelVi: 'Bloomberg Terminal (Bảng điện tử)',
    labelEn: 'Bloomberg Terminal',
    mode: 'dark',
  },
  {
    id: 'editorial_ivory',
    labelVi: 'Editorial Ivory (Báo giấy FT sáng)',
    labelEn: 'Editorial Ivory (FT Warm Light)',
    mode: 'light',
  },
  {
    id: 'swiss_minimal',
    labelVi: 'Swiss Minimal (Trắng tối giản)',
    labelEn: 'Swiss Minimal (Clean Light)',
    mode: 'light',
  },
  {
    id: 'emerald_wealth',
    labelVi: 'Emerald Wealth (Ngọc lục bảo & Vàng)',
    labelEn: 'Emerald Private Wealth',
    mode: 'dark',
  },
  {
    id: 'crimson_gazette',
    labelVi: 'Crimson Broadcast (Đỏ Tin nóng)',
    labelEn: 'Crimson Breaking Broadcast',
    mode: 'dark',
  },
  {
    id: 'royal_sapphire',
    labelVi: 'Royal Sapphire (Xanh Navy Phố Wall)',
    labelEn: 'Royal Sapphire Institutional',
    mode: 'dark',
  },
  {
    id: 'cyber_prism',
    labelVi: 'Cyber Prism (Tím Neon Fintech)',
    labelEn: 'Cyber Prism Fintech',
    mode: 'dark',
  },
];

export const POST_IMAGE_THEME_IDS = new Set<string>(POST_IMAGE_THEMES.map((t) => t.id));

export function isValidPostImageStyleTheme(val: unknown): val is PostImageStyleTheme {
  return typeof val === 'string' && POST_IMAGE_THEME_IDS.has(val);
}
