// 7b plan.ts
export type ImageLayer = {
  id: string;
  type: 'image';
  fit: 'contain' | 'cover';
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

export type Scene = {
  id: string;
  title: string;
  narration: string;
  durationSec: number;
  visualIdea: string;
  background: string;
  textColor: string;
  // Saved in the database:
  audioPath?: string;
  imagePath?: string;
  layers?: Layer[];
  // Temporary signed links, never saved:
  audioUrl?: string;
  imageUrl?: string;
};

export type Plan = {
  title: string;
  fps: number;
  width: number;
  height: number;
  starter?: 'explainer' | 'business' | 'teacher';
  seriesId?: string;
  narratorVoice?: string;
  scenes: Scene[];
};

export const planDurationInFrames = (plan: Plan): number =>
  plan.scenes.reduce((total, s) => total + Math.round(s.durationSec * plan.fps), 0);