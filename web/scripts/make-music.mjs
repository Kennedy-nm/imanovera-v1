// 8a make-music.mjs
// Creates three short, seamless background-music loops from scratch (no outside audio is used,
// so there is nothing to license). Run from the web folder: node scripts/make-music.mjs
import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';

const RATE = 32000;
const outDir = path.join(process.cwd(), 'public', 'music');
mkdirSync(outDir, {recursive: true});

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;

const voices = {
  pluck: (f, t, dur) => {
    const body = Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * 2 * f * t) * Math.exp(-6 * t) + 0.2 * Math.sin(TAU * 3 * f * t) * Math.exp(-10 * t);
    return body * Math.min(t / 0.004, 1) * Math.exp(-t * 5);
  },
  bell: (f, t, dur) => {
    const body = Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * 2 * f * t) * Math.exp(-8 * t) + 0.15 * Math.sin(TAU * 4.2 * f * t) * Math.exp(-14 * t);
    return body * Math.min(t / 0.003, 1) * Math.exp(-t * 2.6);
  },
  pad: (f, t, dur) => {
    const body = Math.sin(TAU * f * t) + 0.6 * Math.sin(TAU * f * 1.004 * t) + 0.3 * Math.sin(TAU * f * 0.5 * t);
    const attack = Math.min(t / 0.35, 1);
    const release = t < dur ? 1 : Math.exp(-(t - dur) * 5);
    return body * attack * release;
  },
  bass: (f, t, dur) => (Math.sin(TAU * f * t) + 0.25 * Math.sin(TAU * 2 * f * t)) * Math.min(t / 0.005, 1) * Math.exp(-t * 3.2),
};

function build({bpm, bars, chords, scale, lo, hi, melodyVoice, melodyGain, density, seed, drums, padGain, bassGain}) {
  const beat = 60 / bpm;
  const total = Math.round(bars * 4 * beat * RATE);
  const buf = new Float32Array(total);
  const rnd = random(seed);

  function note(startSec, durSec, midi, voice, gain) {
    const f = hz(midi);
    const start = Math.round(startSec * RATE);
    const n = Math.round((durSec + 0.6) * RATE);
    const fn = voices[voice];
    for (let i = 0; i < n; i++) buf[(start + i) % total] += fn(f, i / RATE, durSec) * gain;
  }

  const scaleNotes = [];
  for (let m = lo; m <= hi; m++) if (scale.includes(((m % 12) + 12) % 12)) scaleNotes.push(m);
  let idx = Math.floor(scaleNotes.length / 2);

  for (let bar = 0; bar < bars; bar++) {
    const chord = chords[bar % chords.length];
    const barStart = bar * 4 * beat;

    // Warm pad on the chord
    for (const m of chord.tones) note(barStart, 4 * beat, m - 12, 'pad', padGain);

    // Bass on beats 1 and 3
    note(barStart, 1.8 * beat, chord.root - 24, 'bass', bassGain);
    note(barStart + 2 * beat, 1.8 * beat, chord.root - 24, 'bass', bassGain * 0.85);

    // Melody on eighth notes
    for (let step = 0; step < 8; step++) {
      if (step !== 0 && rnd() > density) continue;
      if (step === 0) {
        const tones = scaleNotes.filter((m) => chord.tones.some((c) => (m - c) % 12 === 0));
        let best = tones[0];
        for (const m of tones) if (Math.abs(m - scaleNotes[idx]) < Math.abs(best - scaleNotes[idx])) best = m;
        idx = scaleNotes.indexOf(best);
      } else {
        const move = [-2, -1, -1, 0, 1, 1, 2][Math.floor(rnd() * 7)];
        idx = Math.min(scaleNotes.length - 1, Math.max(0, idx + move));
      }
      note(barStart + step * 0.5 * beat, 0.5 * beat, scaleNotes[idx], melodyVoice, melodyGain);
    }

    // Light drums
    if (drums) {
      for (let b = 0; b < 4; b++) {
        const t0 = barStart + b * beat;
        if (b % 2 === 0) {
          const s = Math.round(t0 * RATE);
          for (let i = 0; i < 0.25 * RATE; i++) {
            const t = i / RATE;
            const phase = TAU * (50 * t + (110 * (1 - Math.exp(-35 * t))) / 35);
            buf[(s + i) % total] += Math.sin(phase) * Math.exp(-t * 10) * 0.35;
          }
        }
        for (const off of [0, 0.5]) {
          const s = Math.round((t0 + off * beat) * RATE);
          let prev = 0;
          for (let i = 0; i < 0.06 * RATE; i++) {
            const t = i / RATE;
            const n = rnd() * 2 - 1;
            buf[(s + i) % total] += (n - prev) * Math.exp(-t * 70) * 0.08;
            prev = n;
          }
        }
      }
    }
  }

  // Soft limit, then set the loudest point to a comfortable level.
  let peak = 0;
  for (let i = 0; i < total; i++) {
    buf[i] = Math.tanh(buf[i] * 1.3);
    peak = Math.max(peak, Math.abs(buf[i]));
  }
  const scaleTo = 0.8 / (peak || 1);
  const pcm = Buffer.alloc(44 + total * 2);
  pcm.write('RIFF', 0);
  pcm.writeUInt32LE(36 + total * 2, 4);
  pcm.write('WAVEfmt ', 8);
  pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20);
  pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(RATE, 24);
  pcm.writeUInt32LE(RATE * 2, 28);
  pcm.writeUInt16LE(2, 32);
  pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36);
  pcm.writeUInt32LE(total * 2, 40);
  for (let i = 0; i < total; i++) pcm.writeInt16LE(Math.round(buf[i] * scaleTo * 32767), 44 + i * 2);
  return {pcm, seconds: total / RATE};
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const triad = (root, minor) => [root, root + (minor ? 3 : 4), root + 7];

const tracks = {
  'sunny-day': {
    bpm: 112, bars: 8, scale: MAJOR, lo: 67, hi: 88, melodyVoice: 'pluck', melodyGain: 0.30, density: 0.7, seed: 11, drums: true, padGain: 0.07, bassGain: 0.30,
    chords: [
      {root: 60, tones: triad(60, false)}, // C
      {root: 67, tones: triad(67, false)}, // G
      {root: 57, tones: triad(57, true)},  // Am
      {root: 65, tones: triad(65, false)}, // F
    ],
  },
  'gentle-dreams': {
    bpm: 76, bars: 8, scale: MAJOR.map((n) => (n + 5) % 12), lo: 69, hi: 93, melodyVoice: 'bell', melodyGain: 0.26, density: 0.5, seed: 23, drums: false, padGain: 0.10, bassGain: 0.22,
    chords: [
      {root: 65, tones: triad(65, false)}, // F
      {root: 62, tones: triad(62, true)},  // Dm
      {root: 70, tones: triad(70, false)}, // Bb
      {root: 60, tones: triad(60, false)}, // C
    ],
  },
  adventure: {
    bpm: 128, bars: 8, scale: MINOR.map((n) => (n + 9) % 12), lo: 64, hi: 86, melodyVoice: 'pluck', melodyGain: 0.30, density: 0.8, seed: 37, drums: true, padGain: 0.06, bassGain: 0.32,
    chords: [
      {root: 57, tones: triad(57, true)},  // Am
      {root: 65, tones: triad(65, false)}, // F
      {root: 60, tones: triad(60, false)}, // C
      {root: 67, tones: triad(67, false)}, // G
    ],
  },
};

for (const [name, spec] of Object.entries(tracks)) {
  const {pcm, seconds} = build(spec);
  const file = path.join(outDir, `${name}.wav`);
  writeFileSync(file, pcm);
  console.log(`${name}.wav  ${seconds.toFixed(1)} seconds  ${(pcm.length / 1024 / 1024).toFixed(1)} MB`);
}
console.log('Done. Files are in', outDir);
