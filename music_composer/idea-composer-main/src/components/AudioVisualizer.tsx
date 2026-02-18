import { useEffect, useRef } from "react";

interface VisualizerProps {
  isPlaying: boolean;
  barCount?: number;
}

export default function AudioVisualizer({ isPlaying, barCount = 24 }: VisualizerProps) {
  const barsRef = useRef<HTMLDivElement[]>([]);

  const durations = Array.from({ length: barCount }, () =>
    (0.5 + Math.random() * 1.0).toFixed(2) + "s"
  );
  const heights = Array.from({ length: barCount }, () =>
    20 + Math.random() * 80
  );

  return (
    <div className="flex items-end justify-center gap-1 h-16">
      {Array.from({ length: barCount }).map((_, i) => (
        <div
          key={i}
          ref={el => { if (el) barsRef.current[i] = el; }}
          className="visualizer-bar"
          style={{
            "--duration": durations[i],
            height: `${heights[i]}%`,
            animationDelay: `${(i * 0.05).toFixed(2)}s`,
            animationPlayState: isPlaying ? "running" : "paused",
            opacity: isPlaying ? 1 : 0.25,
            transition: "opacity 0.3s ease",
          } as React.CSSProperties}
        />
      ))}
    </div>
  );
}
