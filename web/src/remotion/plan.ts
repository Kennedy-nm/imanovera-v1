// 19a plan.ts
export type Focus = {x: number; y: number; w: number; h: number; label?: string};

export type ImageLayer = {
  id: string;
  type: 'image';
  fit: 'contain' | 'cover';
  // Walkthroughs: the part of the picture to point at (0 to 1 of the picture's width and height) and the picture's width / height.
  focus?: Focus;
  aspect?: number;
  // Screen recordings: when set, `path` is a video and only this part of it is shown.
  video?: {startSec: number; endSec: number};
  // Saved in the database:
  path: string;
  // Temporary signed link, never saved:
  url?: string;
};

export type CharacterLayer = {
  id: string;
  type: 'character';
  characterId: string;
  characterName: string;
  // What the character is doing. Editing this means a new pose gets drawn.
  pose: string;
  // The saved pose (null = the character's original standing look).
  poseId?: string | null;
  // Saved in the database. Missing until the pose has been drawn.
  path?: string;
  // Horizontal position (0 = left edge, 1 = right edge) and size (share of the frame height).
  x: number;
  scale: number;
  // Temporary signed link, never saved:
  url?: string;
};

export type Layer = ImageLayer | CharacterLayer;

// One spoken line in a story scene.
export type DialogueLine = {
  id: string;
  characterId: string | null; // null = the narrator
  speakerName: string;
  text: string;
  voice: string;
  // 'child' = spoken in a child-like voice.
  voiceAge?: string;
  // How the line is spoken (see SPEECH_STYLES in lib/style.ts).
  emotion?: string;
  // Saved in the database:
  audioPath?: string;
  audioSec?: number;
  // Temporary signed link, never saved:
  audioUrl?: string;
};

export type SceneMotion = 'none' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';

export type Scene = {
  id: string;
  title: string;
  narration: string;
  durationSec: number;
  visualIdea: string;
  // Walkthroughs: the step number shown on the screen.
  step?: number;
  // How the picture moves. Missing means the gentle default zoom.
  motion?: SceneMotion;
  background: string;
  textColor: string;
  // Saved in the database:
  audioPath?: string;
  imagePath?: string;
  layers?: Layer[];
  dialogue?: DialogueLine[];
  // Temporary signed links, never saved:
  audioUrl?: string;
  imageUrl?: string;
};

export type Plan = {
  title: string;
  fps: number;
  width: number;
  height: number;
  starter?: 'explainer' | 'business' | 'teacher' | 'story';
  seriesId?: string;
  narratorVoice?: string;
  music?: {trackId: string; volume: number};
  // Missing means captions are shown.
  captions?: boolean;
  scenes: Scene[];
};

export const planDurationInFrames = (plan: Plan): number =>
  plan.scenes.reduce((total, s) => total + Math.round(s.durationSec * plan.fps), 0);

// Timing of spoken lines inside a scene.
export const DIALOGUE_LEAD_SEC = 0.4;
export const DIALOGUE_GAP_SEC = 0.35;
export const DIALOGUE_TAIL_SEC = 0.8;

export function dialogueDurationSec(lines: DialogueLine[]): number {
  const spoken = lines.filter((l) => typeof l.audioSec === 'number');
  const sum = spoken.reduce((t, l) => t + (l.audioSec as number), 0);
  const total = DIALOGUE_LEAD_SEC + sum + DIALOGUE_GAP_SEC * Math.max(0, spoken.length - 1) + DIALOGUE_TAIL_SEC;
  return Math.round(total * 10) / 10;
}

export type TimedLine = {line: DialogueLine; startFrame: number; endFrame: number};

export function dialogueTimeline(lines: DialogueLine[] | undefined, fps: number): TimedLine[] {
  const out: TimedLine[] = [];
  let t = DIALOGUE_LEAD_SEC;
  for (const line of lines ?? []) {
    if (typeof line.audioSec !== 'number') continue;
    out.push({line, startFrame: Math.round(t * fps), endFrame: Math.round((t + line.audioSec) * fps)});
    t += line.audioSec + DIALOGUE_GAP_SEC;
  }
  return out;
}
