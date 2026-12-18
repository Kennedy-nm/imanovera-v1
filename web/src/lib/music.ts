// 8a music.ts
export const MUSIC_IDS = ['sunny-day', 'gentle-dreams', 'adventure'] as const;
export type MusicId = (typeof MUSIC_IDS)[number];

export const MUSIC_TRACKS: {id: MusicId; name: string; mood: string; file: string}[] = [
  {id: 'sunny-day', name: 'Sunny Day', mood: 'bouncy and cheerful', file: 'sunny-day.wav'},
  {id: 'gentle-dreams', name: 'Gentle Dreams', mood: 'soft and calm', file: 'gentle-dreams.wav'},
  {id: 'adventure', name: 'Adventure', mood: 'fast and playful', file: 'adventure.wav'},
];

export const DEFAULT_MUSIC_VOLUME = 0.2;
