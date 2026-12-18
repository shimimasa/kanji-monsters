// Original, synthesized minigame completion and impact variations. No samples or packages.
// Usage: node scripts/audio/generate-minigame-feedback.mjs [path-to-ffmpeg]
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const ffmpeg = process.argv[2] || 'ffmpeg';
const rate = 44100, out = 'public/assets/audio';
const work = mkdtempSync(join(tmpdir(), 'yomitabi-minigame-se-'));
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

function makeWav(path, duration, notes, noise = []) {
  const count = Math.ceil(duration * rate), pcm = new Float32Array(count);
  for (const n of notes) {
    const start = Math.floor(n.at * rate), length = Math.floor(n.len * rate);
    for (let j = 0; j < length && start + j < count; j++) {
      const t = j / rate, p = t / n.len;
      const env = Math.min(1, t / (n.attack || 0.008)) * (1 - p) ** (n.decay || 2.2);
      const phase = 2 * Math.PI * hz(n.pitch) * t;
      pcm[start + j] += n.gain * env * (Math.sin(phase) + (n.harmonics || 0.25) * Math.sin(phase * 2));
    }
  }
  for (const n of noise) {
    const start = Math.floor(n.at * rate), length = Math.floor(n.len * rate);
    let seed = n.seed || 19;
    for (let j = 0; j < length && start + j < count; j++) {
      seed = (seed * 16807) % 2147483647;
      const p = j / length, env = Math.min(1, j / 24) * (1 - p) ** n.decay;
      pcm[start + j] += (((seed / 1073741823.5) - 1) * n.gain * env);
    }
  }
  const data = Buffer.alloc(44 + count * 2);
  data.write('RIFF', 0); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 2, 28); data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++) data.writeInt16LE(Math.round(Math.max(-0.92, Math.min(0.92, pcm[i])) * 32767), 44 + i * 2);
  writeFileSync(path, data);
}

const specs = [
  ['se_minigame_clear_a', 1.55, [[0,[60,64,67]],[0.24,[64,67,72]],[0.49,[67,72,76]],[0.78,[72,76,79,84]]]],
  ['se_minigame_clear_b', 1.72, [[0,[57,64,69]],[0.28,[60,67,72]],[0.56,[64,72,76]],[0.88,[69,76,81,85]]]],
  ['se_minigame_clear_c', 1.82, [[0,[55,62,67]],[0.3,[59,65,71]],[0.62,[62,69,74]],[0.96,[67,74,79,83]]]],
  ['se_minigame_hit_a', 0.34, [[0,[79,91]]]],
  ['se_minigame_hit_b', 0.40, [[0,[72,84]],[0.055,[79,91]]]],
  ['se_minigame_hit_c', 0.38, [[0,[67,79]],[0.035,[74,86]]]],
];

try {
  for (const [name, duration, chords] of specs) {
    const notes = chords.flatMap(([at, pitches], i) => pitches.map(pitch => ({
      at, len: name.includes('clear') ? (i === 3 ? 0.52 : 0.25) : 0.19,
      pitch, gain: name.includes('clear') ? (i === 3 ? 0.105 : 0.072) : 0.085,
      attack: name.includes('clear') ? 0.012 : 0.003, decay: name.includes('clear') ? 1.8 : 2.6,
    })));
    const noise = name.includes('hit') ? [{ at: 0, len: 0.075, gain: 0.095, decay: 8, seed: name.endsWith('a') ? 13 : name.endsWith('b') ? 31 : 47 }] : [];
    const wav = join(work, `${name}.wav`); makeWav(wav, duration, notes, noise);
    for (const [ext, codec] of [['mp3','libmp3lame'],['m4a','aac'],['ogg','libopus']]) {
      const result = spawnSync(ffmpeg, ['-hide_banner','-loglevel','error','-y','-i',wav,'-c:a',codec,'-b:a','96k',`${out}/${name}.${ext}`], { encoding:'utf8' });
      if (result.status !== 0) throw new Error(`${name}.${ext}: ${result.stderr || result.error}`);
    }
    console.log(`${name}: ${duration}s, mp3/m4a/ogg`);
  }
} finally { rmSync(work, { recursive:true, force:true }); }
