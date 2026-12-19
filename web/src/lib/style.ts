// 8d style.ts
export const FLAT_CARTOON_STYLE =
  "Friendly flat-colour children's cartoon style, simple shapes, bold clean outlines, bright colours.";

export const CHARACTER_PROMPT_PREFIX =
  `${FLAT_CARTOON_STYLE} An original fictional character (not a real person and not an existing cartoon character). ` +
  'Full-body single character, centred, standing relaxed and facing the viewer with a friendly expression, ' +
  'no background, no ground, no shadow, no text, no letters. Character: ';

export const NARRATOR_VOICES = ['alloy', 'ash', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer'] as const;
export type NarratorVoice = (typeof NARRATOR_VOICES)[number];

export const MAX_SERIES = 10;
// How many characters one person can keep in their library, and how many can be in one episode.
export const MAX_CHARACTERS = 12;
export const MAX_CAST = 3;

// How a spoken line should sound. The story planner picks one per line.
export const SPEECH_STYLE_IDS = [
  'warm',
  'cheerful',
  'excited',
  'curious',
  'gentle',
  'worried',
  'sad',
  'proud',
  'silly',
] as const;
export type SpeechStyle = (typeof SPEECH_STYLE_IDS)[number];

export const SPEECH_STYLES: Record<SpeechStyle, string> = {
  warm: 'Speak warmly and clearly, like a friendly storyteller reading to children.',
  cheerful: 'Speak in a bright, cheerful, happy voice, for children.',
  excited: 'Speak with excitement and energy, as if something wonderful just happened, for children.',
  curious: 'Speak with curiosity and wonder, for children.',
  gentle: 'Speak softly and gently, calm and kind, for children.',
  worried: 'Speak in a slightly worried, unsure voice that is still mild and friendly, never scary.',
  sad: 'Speak in a soft, mildly sad voice that is still gentle and comforting, never scary.',
  proud: 'Speak proudly and confidently, with a smile in the voice, for children.',
  silly: 'Speak in a playful, silly, giggly voice, for children.',
};


// What each voice generally sounds like. OpenAI does not publish these, so they are approximate: use Listen to check.
export const VOICE_LABELS: Record<NarratorVoice, string> = {
  alloy: 'neutral, calm',
  ash: 'man, clear',
  coral: 'woman, warm',
  echo: 'man, calm',
  fable: 'man, storyteller',
  nova: 'woman, bright',
  onyx: 'man, deep',
  sage: 'woman, soft',
  shimmer: 'woman, gentle',
};

export const voiceName = (v: string): string => {
  const label = (VOICE_LABELS as Record<string, string>)[v];
  return label ? `${v} (${label})` : v;
};

// "child" asks the voice to speak like a young child. It is an imitation, not a real child's voice.
export const VOICE_AGES = ['adult', 'child'] as const;
export type VoiceAge = (typeof VOICE_AGES)[number];
export const CHILD_VOICE_STYLE =
  'Speak like a young child about 7 years old: a higher-pitched, bright, playful child-like voice.';
export const VOICE_SAMPLE_TEXT = "Hello! I'm so happy to meet you. Let's tell a story together.";
