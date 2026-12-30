// 17a format.ts
// The two video shapes the app can make.
export type VideoFormat = 'landscape' | 'portrait' | 'square';

export const FORMATS: Record<
  VideoFormat,
  {width: number; height: number; label: string; hint: string; imageSize: string}
> = {
  landscape: {
    width: 1280,
    height: 720,
    label: 'Widescreen',
    hint: 'YouTube, websites, classrooms',
    imageSize: '1536x864',
  },
  square: {
    width: 1080,
    height: 1080,
    label: 'Square',
    hint: 'Instagram and Facebook feed, LinkedIn',
    imageSize: '1024x1024',
  },
  portrait: {
    width: 720,
    height: 1280,
    label: 'Vertical',
    hint: 'YouTube Shorts, TikTok, Reels, WhatsApp status',
    imageSize: '864x1536',
  },
};

export function parseFormat(value: unknown): VideoFormat {
  return value === 'portrait' ? 'portrait' : value === 'square' ? 'square' : 'landscape';
}

export const formatOf = (plan: {width: number; height: number}): VideoFormat =>
  plan.height > plan.width ? 'portrait' : plan.height === plan.width ? 'square' : 'landscape';

// Extra guidance for the planners when the video is tall.
export const PORTRAIT_PLANNER_NOTE =
  ' The video is VERTICAL (9:16, tall, for phones). Picture ideas must work as tall scenes: put the main subject in the ' +
  'middle, keep the top and bottom of the picture simple, and avoid wide panoramas or scenes that need a wide frame.';
