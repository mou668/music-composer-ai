import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Music2, LogOut, Clock, ChevronRight } from "lucide-react";
import MusicGenerator from "@/components/MusicGenerator";
import { useNavigate } from "react-router-dom";

interface TrackRecord {
  id: string;
  mood: string;
  genre: string;
  tempo: number;
  style: string;
  created_at: string;
}

export default function Index() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [recentTracks, setRecentTracks] = useState<TrackRecord[]>([]);
  const [activeTab, setActiveTab] = useState<"generate" | "history">("generate");

  useEffect(() => {
    const initUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate("/login");
        return;
      }
      // Fetch profile
      const { data: profile } = await supabase
        .from("profiles")
        .select("username")
        .eq("user_id", user.id)
        .maybeSingle();
      if (profile) setUsername(profile.username);

      // Fetch recent tracks
      const { data: tracks } = await supabase
        .from("generated_tracks")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10);
      if (tracks) setRecentTracks(tracks);
    };
    initUser();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) navigate("/login");
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  const MOOD_EMOJI: Record<string, string> = {
    happy: "😄", sad: "😢", energetic: "⚡", calm: "🌿",
  };
  const GENRE_EMOJI: Record<string, string> = {
    Pop: "🎵", Rock: "🎸", Jazz: "🎷", Electronic: "🔊",
  };

  return (
    <div className="min-h-screen gradient-bg">
      {/* ─── Header ─── */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center">
              <Music2 className="w-5 h-5 text-primary" />
            </div>
            <span className="text-xl font-display gradient-primary-text">CoverComposer</span>
          </div>

          <div className="flex items-center gap-4">
            {username && (
              <span className="text-sm text-muted-foreground hidden sm:block">
                Welcome, <span className="text-foreground font-medium">{username}</span>
              </span>
            )}
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-surface-raised transition-all border border-border"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:block">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* ─── Hero ─── */}
        <div className="text-center mb-10">
          <h1 className="text-5xl md:text-6xl font-display gradient-primary-text mb-3">
            AI Music Generator
          </h1>
          <p className="text-muted-foreground text-base md:text-lg max-w-xl mx-auto">
            Generate custom instrumental tracks using Markov Chain AI. Choose your mood, genre, tempo and style.
          </p>
        </div>

        {/* ─── Tabs ─── */}
        <div className="flex gap-2 mb-8 bg-surface-raised rounded-xl p-1 w-fit mx-auto">
          <button
            onClick={() => setActiveTab("generate")}
            className={`px-6 py-2.5 rounded-lg text-sm font-medium transition-all ${
              activeTab === "generate"
                ? "bg-primary text-primary-foreground glow-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            🎹 Generate
          </button>
          <button
            onClick={() => setActiveTab("history")}
            className={`px-6 py-2.5 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
              activeTab === "history"
                ? "bg-primary text-primary-foreground glow-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Clock className="w-4 h-4" />
            History
            {recentTracks.length > 0 && (
              <span className="bg-accent text-accent-foreground rounded-full w-5 h-5 text-xs flex items-center justify-center">
                {recentTracks.length}
              </span>
            )}
          </button>
        </div>

        {/* ─── Content ─── */}
        {activeTab === "generate" && (
          <div className="max-w-3xl mx-auto">
            <MusicGenerator />
          </div>
        )}

        {activeTab === "history" && (
          <div className="max-w-3xl mx-auto animate-fade-in">
            <div className="glass-card rounded-2xl p-6">
              <h2 className="text-2xl font-display text-foreground mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5 text-primary" />
                Generation History
              </h2>

              {recentTracks.length === 0 ? (
                <div className="text-center py-16">
                  <div className="w-16 h-16 rounded-2xl bg-muted/30 flex items-center justify-center mx-auto mb-4">
                    <Music2 className="w-8 h-8 text-muted-foreground" />
                  </div>
                  <p className="text-muted-foreground">No tracks generated yet.</p>
                  <button
                    onClick={() => setActiveTab("generate")}
                    className="mt-4 px-6 py-2.5 rounded-xl bg-primary/20 border border-primary text-primary text-sm hover:bg-primary/30 transition-all"
                  >
                    Generate your first track
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {recentTracks.map(t => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between px-4 py-3 rounded-xl bg-surface-raised border border-border hover:border-primary/30 transition-all group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center text-lg">
                          {MOOD_EMOJI[t.mood] || "🎵"}
                        </div>
                        <div>
                          <div className="text-sm font-medium text-foreground capitalize">
                            {t.mood} • {GENRE_EMOJI[t.genre]} {t.genre} • {t.tempo} BPM
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {t.style} style • {new Date(t.created_at).toLocaleDateString("en-IN", {
                              day: "numeric", month: "short", year: "numeric",
                              hour: "2-digit", minute: "2-digit",
                            })}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* ─── Footer ─── */}
      <footer className="border-t border-border mt-16 py-8">
        <div className="max-w-6xl mx-auto px-4 text-center">
          <p className="text-muted-foreground text-sm">
            <span className="gradient-primary-text font-display">CoverComposer</span> — Generative AI Music Platform
          </p>
          <p className="text-muted-foreground/50 text-xs mt-1">
            Markov Chain · Multi-track Synthesis · Web Audio API
          </p>
        </div>
      </footer>
    </div>
  );
}
