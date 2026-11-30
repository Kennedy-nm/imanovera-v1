// 7a style.ts
export const FLAT_CARTOON_STYLE =
  "Friendly flat-colour children's cartoon style, simple shapes, bold clean outlines, bright colours.";

export const CHARACTER_PROMPT_PREFIX =
  `${FLAT_CARTOON_STYLE} An original fictional character (not a real person and not an existing cartoon character). ` +
  'Full-body single character, centred, standing relaxed and facing the viewer with a friendly expression, ' +
  'no background, no ground, no shadow, no text, no letters. Character: ';

export const NARRATOR_VOICES = ['alloy', 'ash', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer'] as const;
export type NarratorVoice = (typeof NARRATOR_VOICES)[number];

export const MAX_SERIES = 10;
export const MAX_CHARACTERS = 3;