/**
 * musicEngine.ts
 * 
 * Implements the CoverComposer music generation algorithm using:
 * - Mood-to-scale mapping (Happy=Major, Sad=Minor, Energetic=Lydian, Calm=Pentatonic)
 * - Markov Chain melody generation (as per reference PDF)
 * - Multi-track synthesis: Melody + Bass + Drums
 * - Web Audio API for real-time audio synthesis
 */

export type Mood = "happy" | "sad" | "energetic" | "calm";
export type Genre = "Pop" | "Rock" | "Jazz" | "Electronic";
export type Style = "Simple" | "Complex";

// ─── MIDI note numbers (matching reference PDF) ───────────────────────────
export const MOOD_SCALES: Record<Mood, number[]> = {
  happy:     [60, 62, 64, 65, 67, 69, 71, 72], // C Major
  sad:       [60, 62, 63, 65, 67, 68, 70, 72], // C Minor
  energetic: [60, 62, 64, 66, 67, 69, 71, 72], // C Lydian
  calm:      [60, 62, 64, 67, 69, 72],          // C Pentatonic
};

// Instrument oscillator types per genre
export const GENRE_OSCILLATOR: Record<Genre, OscillatorType> = {
  Pop:        "sine",
  Rock:       "sawtooth",
  Jazz:       "triangle",
  Electronic: "square",
};

// Instrument base frequency ratios for timbre
export const GENRE_DETUNE: Record<Genre, number> = {
  Pop:        0,
  Rock:       10,
  Jazz:       5,
  Electronic: 20,
};

/** 
 * Markov Chain Melody Generator
 * Builds transition table from scale, then walks it probabilistically.
 * Exactly as described in the reference PDF.
 */
export function markovMelody(seedScale: number[], length: number = 16): number[] {
  // Build transition map
  const transitions: Map<number, number[]> = new Map();
  for (let i = 0; i < seedScale.length - 1; i++) {
    const curr = seedScale[i];
    const next = seedScale[i + 1];
    if (!transitions.has(curr)) transitions.set(curr, []);
    transitions.get(curr)!.push(next);
  }

  // Walk chain
  let current = seedScale[Math.floor(Math.random() * seedScale.length)];
  const melody: number[] = [current];
  for (let i = 0; i < length - 1; i++) {
    const options = transitions.get(current) ?? seedScale;
    current = options[Math.floor(Math.random() * options.length)];
    melody.push(current);
  }
  return melody;
}

/** Convert MIDI note number to frequency (Hz) */
export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Style pattern: applies duration & velocity based on style */
interface NotePattern {
  note: number;
  time: number;
  duration: number;
  velocity: number;
}

export function stylePattern(notes: number[], style: Style): NotePattern[] {
  const pattern: NotePattern[] = [];
  let time = 0;
  for (const note of notes) {
    const duration = style === "Complex"
      ? [0.5, 1, 1.5][Math.floor(Math.random() * 3)]
      : 1;
    const velocity = style === "Complex"
      ? 0.7 + Math.random() * 0.3
      : 0.88;
    pattern.push({ note, time, duration, velocity });
    time += duration;
  }
  return pattern;
}

/** Drum pattern: kick + snare alternation (MIDI drums ch 9) */
export function drumPattern(length: number): Array<{ note: number; time: number }> {
  const drums: Array<{ note: number; time: number }> = [];
  for (let i = 0; i < length; i++) {
    drums.push({ note: 36, time: i });          // Kick
    drums.push({ note: 38, time: i + 0.5 });    // Snare
  }
  return drums;
}

/** Full generate function: returns an AudioBuffer */
export async function generateTrack(
  mood: Mood,
  genre: Genre,
  tempo: number,
  style: Style,
  audioCtx: AudioContext
): Promise<AudioBuffer> {
  const scale = MOOD_SCALES[mood];
  const melodyNotes = markovMelody(scale, 16);
  const pattern = stylePattern(melodyNotes, style);
  const oscType = GENRE_OSCILLATOR[genre];
  const detune = GENRE_DETUNE[genre];
  const secondsPerBeat = 60 / tempo;

  // Calculate total duration
  const lastNote = pattern[pattern.length - 1];
  const totalDuration = (lastNote.time + lastNote.duration) * secondsPerBeat + 1.5;

  // Create offline context to render audio buffer
  const offlineCtx = new OfflineAudioContext(2, Math.ceil(totalDuration * audioCtx.sampleRate), audioCtx.sampleRate);

  // Master gain
  const masterGain = offlineCtx.createGain();
  masterGain.gain.setValueAtTime(0.6, 0);
  masterGain.connect(offlineCtx.destination);

  // Reverb convolver (simple IR)
  const convolver = offlineCtx.createConvolver();
  const reverbBuffer = createReverbIR(offlineCtx, 1.5, 0.5);
  convolver.buffer = reverbBuffer;
  convolver.connect(masterGain);

  // ─── Track 0: Melody ─────────────────────────────────────────────
  const melodyGain = offlineCtx.createGain();
  melodyGain.gain.setValueAtTime(0.45, 0);
  melodyGain.connect(masterGain);
  melodyGain.connect(convolver);

  for (const { note, time, duration, velocity } of pattern) {
    const t = time * secondsPerBeat;
    const d = duration * secondsPerBeat;
    const osc = offlineCtx.createOscillator();
    const gain = offlineCtx.createGain();
    osc.type = oscType;
    osc.frequency.setValueAtTime(midiToFreq(note), t);
    osc.detune.setValueAtTime(detune, t);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(velocity * 0.5, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + d * 0.95);
    osc.connect(gain);
    gain.connect(melodyGain);
    osc.start(t);
    osc.stop(t + d);
  }

  // ─── Track 1: Bass (octave below) ────────────────────────────────
  const bassGain = offlineCtx.createGain();
  bassGain.gain.setValueAtTime(0.35, 0);
  bassGain.connect(masterGain);

  for (const { note, time, duration, velocity } of pattern) {
    const t = time * secondsPerBeat;
    const d = duration * secondsPerBeat;
    const osc = offlineCtx.createOscillator();
    const gain = offlineCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(midiToFreq(note - 24), t); // 2 octaves below
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(velocity * 0.4, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, t + d * 0.9);
    osc.connect(gain);
    gain.connect(bassGain);
    osc.start(t);
    osc.stop(t + d);
  }

  // ─── Track 2: Drums ──────────────────────────────────────────────
  const drumsGain = offlineCtx.createGain();
  drumsGain.gain.setValueAtTime(0.3, 0);
  drumsGain.connect(masterGain);

  const numBeats = Math.floor(totalDuration / secondsPerBeat);
  for (let i = 0; i < numBeats; i++) {
    // Kick (low thump)
    const kickT = i * secondsPerBeat;
    addPercussion(offlineCtx, drumsGain, kickT, 80, 0.2, "kick");
    // Snare (mid snap)
    const snareT = (i + 0.5) * secondsPerBeat;
    if (snareT < totalDuration) {
      addPercussion(offlineCtx, drumsGain, snareT, 200, 0.15, "snare");
    }
    // Hi-hat (for Complex style)
    if (style === "Complex") {
      for (let h = 0; h < 4; h++) {
        const hihatT = i * secondsPerBeat + h * (secondsPerBeat / 4);
        if (hihatT < totalDuration) {
          addPercussion(offlineCtx, drumsGain, hihatT, 800, 0.05, "hihat");
        }
      }
    }
  }

  const rendered = await offlineCtx.startRendering();
  return rendered;
}

/** Add a percussion hit */
function addPercussion(
  ctx: OfflineAudioContext,
  destination: AudioNode,
  time: number,
  freq: number,
  duration: number,
  type: "kick" | "snare" | "hihat"
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  if (type === "kick") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(20, time + duration);
    gain.gain.setValueAtTime(1, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
  } else if (type === "snare") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.6, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    // Add noise for snare texture
    const noise = createNoiseNode(ctx, time, duration * 0.8, 0.2, destination);
    void noise;
  } else {
    osc.type = "square";
    osc.frequency.setValueAtTime(freq + Math.random() * 200, time);
    gain.gain.setValueAtTime(0.15, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration * 0.5);
  }

  osc.connect(gain);
  gain.connect(destination);
  osc.start(time);
  osc.stop(time + duration + 0.05);
}

/** Simple noise node for snare */
function createNoiseNode(
  ctx: OfflineAudioContext,
  time: number,
  duration: number,
  gainValue: number,
  destination: AudioNode
): AudioBufferSourceNode {
  const bufferSize = Math.ceil(ctx.sampleRate * duration);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
  source.connect(gain);
  gain.connect(destination);
  source.start(time);
  return source;
}

/** Simple reverb impulse response */
function createReverbIR(
  ctx: OfflineAudioContext,
  duration: number,
  decay: number
): AudioBuffer {
  const length = Math.ceil(ctx.sampleRate * duration);
  const ir = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return ir;
}

/** Convert AudioBuffer to downloadable WAV blob */
export function audioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = length * blockAlign;
  const headerSize = 44;
  const totalSize = headerSize + dataSize;

  const arrayBuffer = new ArrayBuffer(totalSize);
  const view = new DataView(arrayBuffer);

  // WAV header
  writeString(view, 0, "RIFF");
  view.setUint32(4, totalSize - 8, true);
  writeString(view, 8, "WAVE");
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bytesPerSample * 8, true);
  writeString(view, 36, "data");
  view.setUint32(40, dataSize, true);

  // Interleave channels
  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}
