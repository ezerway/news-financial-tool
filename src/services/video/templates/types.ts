import { VideoSlideScript } from '../../video-script-generator';

export type VideoTemplateId =
  | 'modern_dark'
  | 'bloomberg_terminal'
  | 'editorial_magazine'
  | 'neon_cyber'
  | 'crimson_breaking'
  | 'emerald_wealth'
  | 'sunset_gradient'
  | 'kinetic_swiss'
  | 'apple_spatial'
  | 'prism_kinetic'
  | 'neo_brutalist'
  | 'cinema_noir'
  | 'origami_horizon'
  | 'liquid_chrome'
  | 'viral_social_card'
  | 'acid_rave_kinetic'
  | 'warm_clay_podcast'
  | 'matcha_quiet_luxury'
  | 'retro_y2k_crt'
  | 'cobalt_morning_brief'
  | 'paper_collage_scrapbook';

export interface TemplateRenderOptions {
  width?: number; // 720 hoặc 1080
  height?: number; // 1280 hoặc 1920
  duration?: number; // 20 (seconds)
  language?: string; // 'vi' | 'en' | 'ja'
}

export interface VideoTemplateMeta {
  id: VideoTemplateId;
  name: string;
  nameEn: string;
  tagline: string;
  badge: string;
  category: string;
  previewColor: string; // Background visual representation (hex/gradient)
  accentColor: string; // Accent color hex
  fontFamily: string;
  features: string[];
}

export type TemplateRenderFunction = (
  script: VideoSlideScript,
  options?: TemplateRenderOptions
) => string;

export interface VideoTemplateDefinition extends VideoTemplateMeta {
  render: TemplateRenderFunction;
}
