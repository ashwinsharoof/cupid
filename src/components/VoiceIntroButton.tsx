import { useState } from 'react';
import { Play, Square, Volume2 } from 'lucide-react';
import { playVoiceIntro, stopActiveVoiceIntro } from '../lib/voiceIntro';

interface VoiceIntroButtonProps {
  displayName: string;
  city: string;
  pronunciation?: string;
  audioData?: string;
  script?: string;
  durationSec?: number;
  compact?: boolean;
}

export function VoiceIntroButton({
  displayName,
  city,
  pronunciation,
  audioData,
  script,
  durationSec,
  compact = false,
}: VoiceIntroButtonProps) {
  const [playing, setPlaying] = useState(false);

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (playing) {
      stopActiveVoiceIntro();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    playVoiceIntro({
      audioData,
      script,
      displayName,
      city,
      onEnd: () => setPlaying(false),
      onError: () => setPlaying(false),
    });
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? `Stop ${displayName}'s voice intro` : `Play ${displayName}'s voice intro`}
        className={`min-h-[34px] px-2.5 rounded-xl backdrop-blur-md border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
          playing
            ? 'rose-violet-gradient border-transparent text-white'
            : 'bg-black/55 hover:bg-black/75 border-white/20 text-white/95'
        }`}
      >
        {playing ? (
          <Square className="w-3 h-3 fill-white shrink-0" />
        ) : (
          <Play className="w-3 h-3 fill-white shrink-0" />
        )}
        <span>{playing ? 'Playing' : 'Voice intro'}</span>
        {pronunciation && !playing && (
          <span className="text-white/70 hidden sm:inline">· {pronunciation}</span>
        )}
      </button>
    );
  }

  return (
    <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? 'Stop voice intro' : 'Play voice intro'}
          className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 ${
            playing
              ? 'bg-white/15 border border-fuchsia-400/60 text-white'
              : 'rose-violet-gradient text-white shadow-md shadow-fuchsia-950/40'
          }`}
        >
          {playing ? (
            <Square className="w-4 h-4 fill-white" />
          ) : (
            <Play className="w-4 h-4 fill-white ml-0.5" />
          )}
        </button>
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <Volume2 className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" />
            <span className="truncate">Voice intro</span>
            {durationSec && durationSec > 0 ? (
              <span className="text-[11px] font-normal text-[#a199b5] tabular-nums">
                · {durationSec}s
              </span>
            ) : null}
          </div>
          <p className="text-xs text-[#b5a7c8] truncate">
            {pronunciation ? `Say it: “${pronunciation}”` : `Hear ${displayName} say hello`}
          </p>
        </div>
      </div>

      {/* Subtle static/active equalizer bars */}
      <div className="flex items-end gap-[3px] h-5 shrink-0 pr-1" aria-hidden="true">
        {[0.45, 0.9, 0.65, 1, 0.5, 0.8].map((h, i) => (
          <span
            key={i}
            className={`w-[3px] rounded-full transition-opacity ${
              playing ? 'bg-fuchsia-400 opacity-100' : 'bg-white/25 opacity-70'
            }`}
            style={{ height: `${Math.round(h * 18)}px` }}
          />
        ))}
      </div>
    </div>
  );
}
