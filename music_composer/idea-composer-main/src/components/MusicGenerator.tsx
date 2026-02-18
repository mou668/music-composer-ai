import { useState, useRef, useCallback } from "react";
import { Music2, Play, Pause, Download, RefreshCw, Loader2 } from "lucide-react";
import { generateTrack, audioBufferToWav } from "@/lib/musicEngine";
import type { Mood, Genre, Style } from "@/lib/musicEngine";
import AudioVisualizer from "./AudioVisualizer";
import { supabase } from "@/integrations/supabase/client";

const MOOD_EMOJI: Record<Mood, string> = {
  happy: "😄",
  sad: "😢",
  energetic: "⚡",
  calm: "🌿",
};

const GENRE_EMOJI: Record<Genre, string> = {
  Pop: "🎵",
  Rock: "🎸",
  Jazz: "🎷",
  Electronic: "🔊",
};

interface GeneratedTrack {
  audioBuffer: AudioBuffer;
  mood: Mood;
  genre: Genre;
  tempo: number;
  style: Style;
  wavBlob: Blob;
  wavUrl: string;
}

export default function MusicGenerator() {
  const [mood, setMood] = useState<Mood>("happy");
  const [genre, setGenre] = useState<Genre>("Pop");
  const [tempo, setTempo] = useState(120);
  const [style, setStyle] = useState<Style>("Simple");
  const [generating, setGenerating] = useState(false);
  const [track, setTrack] = useState<GeneratedTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState("");

  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const getAudioCtx = () => {
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new AudioContext();
    }
    return audioCtxRef.current;
  };

  const handleGenerate = useCallback(async () => {
    setError("");
    setGenerating(true);
    setIsPlaying(false);
    if (sourceRef.current) { try { sourceRef.current.stop(); } catch { /* ignore */ } }

    try {
      const ctx = getAudioCtx();
      if (ctx.state === "suspended") await ctx.resume();

      const buffer = await generateTrack(mood, genre, tempo, style, ctx);
      const wavBlob = audioBufferToWav(buffer);
      const wavUrl = URL.createObjectURL(wavBlob);

      setTrack({ audioBuffer: buffer, mood, genre, tempo, style, wavBlob, wavUrl });

      // Save to DB
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from("generated_tracks").insert({
          user_id: user.id,
          mood,
          genre,
          tempo,
          style,
        });
      }
    } catch (err) {
      console.error(err);
      setError("Generation failed. Please try again.");
    } finally {
      setGenerating(false);
    }
  }, [mood, genre, tempo, style]);

  const handlePlay = useCallback(() => {
    if (!track) return;
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        audioRef.current.play();
        setIsPlaying(true);
      }
    }
  }, [track, isPlaying]);

  const handleDownload = useCallback(() => {
    if (!track) return;
    const a = document.createElement("a");
    a.href = track.wavUrl;
    a.download = `covercomposer_${track.mood}_${track.genre}_${track.tempo}bpm_${track.style}.wav`;
    a.click();
  }, [track]);

  return (
    <div className="space-y-8 animate-fade-in">
      {/* ─── Controls Card ─── */}
      <div className="glass-card rounded-2xl p-6 md:p-8">
        <h2 className="text-2xl font-display text-foreground mb-6 flex items-center gap-2">
          <Music2 className="w-6 h-6 text-primary" />
          Generate Your Track
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Mood */}
          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-3">
              Mood
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["happy", "sad", "energetic", "calm"] as Mood[]).map(m => (
                <button
                  key={m}
                  onClick={() => setMood(m)}
                  className={`px-4 py-3 rounded-xl text-sm font-medium capitalize transition-all border
                    ${mood === m
                      ? "bg-primary/20 border-primary text-primary glow-primary"
                      : "bg-surface-raised border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    }`}
                >
                  {MOOD_EMOJI[m]} {m}
                </button>
              ))}
            </div>
          </div>

          {/* Genre */}
          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-3">
              Genre
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["Pop", "Rock", "Jazz", "Electronic"] as Genre[]).map(g => (
                <button
                  key={g}
                  onClick={() => setGenre(g)}
                  className={`px-4 py-3 rounded-xl text-sm font-medium transition-all border
                    ${genre === g
                      ? "bg-accent/20 border-accent text-accent glow-accent"
                      : "bg-surface-raised border-border text-muted-foreground hover:border-accent/40 hover:text-foreground"
                    }`}
                >
                  {GENRE_EMOJI[g]} {g}
                </button>
              ))}
            </div>
          </div>

          {/* Tempo */}
          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-3">
              Tempo: <span className="text-primary font-bold">{tempo} BPM</span>
            </label>
            <div className="relative">
              <input
                type="range"
                min={60}
                max={200}
                value={tempo}
                onChange={e => setTempo(Number(e.target.value))}
                className="w-full h-2 rounded-full appearance-none cursor-pointer
                  bg-gradient-to-r from-primary to-accent"
                style={{
                  background: `linear-gradient(to right, hsl(180 90% 50%) 0%, hsl(265 80% 60%) ${((tempo - 60) / 140) * 100}%, hsl(220 15% 18%) ${((tempo - 60) / 140) * 100}%)`,
                }}
              />
              <div className="flex justify-between text-xs text-muted-foreground mt-1">
                <span>60</span>
                <span>130</span>
                <span>200</span>
              </div>
            </div>
          </div>

          {/* Style */}
          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-3">
              Style
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["Simple", "Complex"] as Style[]).map(s => (
                <button
                  key={s}
                  onClick={() => setStyle(s)}
                  className={`px-4 py-3 rounded-xl text-sm font-medium transition-all border
                    ${style === s
                      ? "bg-primary/20 border-primary text-primary glow-primary"
                      : "bg-surface-raised border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    }`}
                >
                  {s === "Simple" ? "🎹 Simple" : "🎼 Complex"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-sm">
            {error}
          </div>
        )}

        <button
          onClick={handleGenerate}
          disabled={generating}
          className="mt-6 w-full py-4 rounded-xl bg-primary text-primary-foreground font-display text-lg tracking-wide glow-primary hover:bg-primary/90 transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-3"
        >
          {generating ? (
            <><Loader2 className="w-5 h-5 animate-spin" /> Composing your track...</>
          ) : (
            <><Music2 className="w-5 h-5" /> Generate Track</>
          )}
        </button>
      </div>

      {/* ─── Result Card ─── */}
      {track && (
        <div className="glass-card rounded-2xl p-6 md:p-8 border-primary/20 glow-primary animate-fade-in">
          <h2 className="text-2xl font-display gradient-primary-text mb-6">
            🎵 Your AI-Generated Track
          </h2>

          {/* Track info badges */}
          <div className="flex flex-wrap gap-3 mb-6">
            {[
              { label: "Mood", value: `${MOOD_EMOJI[track.mood]} ${track.mood}` },
              { label: "Genre", value: `${GENRE_EMOJI[track.genre]} ${track.genre}` },
              { label: "Tempo", value: `${track.tempo} BPM` },
              { label: "Style", value: track.style },
            ].map(({ label, value }) => (
              <div key={label} className="px-4 py-2 rounded-lg bg-surface-raised border border-border">
                <span className="text-muted-foreground text-xs mr-1">{label}:</span>
                <span className="text-foreground text-sm font-medium capitalize">{value}</span>
              </div>
            ))}
          </div>

          {/* Visualizer */}
          <div className="mb-4">
            <AudioVisualizer isPlaying={isPlaying} barCount={32} />
          </div>

          {/* Audio element */}
          <audio
            ref={audioRef}
            src={track.wavUrl}
            onEnded={() => setIsPlaying(false)}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            className="w-full mb-4 rounded-lg"
            controls
          />

          {/* Action buttons */}
          <div className="flex gap-3 flex-wrap">
            <button
              onClick={handlePlay}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary/20 border border-primary text-primary hover:bg-primary/30 transition-all text-sm font-medium"
            >
              {isPlaying ? <><Pause className="w-4 h-4" /> Pause</> : <><Play className="w-4 h-4" /> Play</>}
            </button>
            <button
              onClick={handleDownload}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent/20 border border-accent text-accent hover:bg-accent/30 transition-all text-sm font-medium"
            >
              <Download className="w-4 h-4" /> Download WAV
            </button>
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-surface-raised border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all text-sm font-medium"
            >
              <RefreshCw className="w-4 h-4" /> Generate Again
            </button>
          </div>

          {/* Algorithm info */}
          <div className="mt-6 p-4 rounded-xl bg-surface-sunken border border-border">
            <p className="text-xs text-muted-foreground">
              <span className="text-primary font-semibold">Algorithm:</span> Markov Chain melody generation on{" "}
              <span className="text-foreground capitalize">{track.mood}</span> scale →{" "}
              Multi-track synthesis: Melody ({track.genre} timbre) + Bass (−2 octaves) + Drums (kick/snare
              {track.style === "Complex" ? "/hi-hat" : ""}). Rendered via Web Audio API OfflineAudioContext.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
