import { PauseIcon, PlayIcon } from "@phosphor-icons/react";

type Props = {
  playing: boolean;
  // whether reading has started (and not ended)
  started: boolean;
  // length of audio
  minutes: number;
  // position and length of audio, in seconds
  time: number;
  duration: number;
  // playback speed
  rate: number;
  onToggle: () => void;
  onSeek: (time: number) => void;
  onRate: (rate: number) => void;
};

// playback speeds to cycle through
const rates = [1, 1.25, 1.5, 1.75, 2, 0.75];

// play/pause, progress, and speed of lesson audio, in lesson header
export default function Player({
  playing,
  started,
  minutes,
  time,
  duration,
  rate,
  onToggle,
  onSeek,
  onRate,
}: Props) {
  // % of audio played
  const progress = duration ? Math.min((time / duration) * 100, 100) : 0;

  return (
    <div className="flex h-10 max-w-full items-center gap-3 rounded-full bg-white p-1 pr-4 font-sans print:hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-label={playing ? "Pause" : started ? "Resume" : "Listen"}
        className="grid size-8 shrink-0 place-items-center rounded-full bg-theme text-sm text-white transition hocus:bg-black"
      >
        {playing ? <PauseIcon weight="fill" /> : <PlayIcon weight="fill" />}
      </button>

      {started ? (
        <>
          {/* progress bar, over a hidden native slider for dragging and keyboard */}
          <div className="relative h-1 w-36 min-w-0 shrink rounded-full bg-gray/30 has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-theme">
            <div
              className="h-full rounded-full bg-theme"
              style={{ width: `${progress}%` }}
            />
            <div
              className="absolute top-1/2 size-2.5 -translate-1/2 rounded-full bg-theme"
              style={{ left: `${progress}%` }}
            />
            <input
              type="range"
              aria-label="Position"
              min={0}
              max={Math.round(duration)}
              value={Math.round(time)}
              onChange={(event) => onSeek(Number(event.target.value))}
              className="absolute inset-x-0 -inset-y-2 cursor-pointer opacity-0"
            />
          </div>
          <span className="shrink-0 text-sm text-dark-gray tabular-nums">
            {formatTime(time)} / {formatTime(duration)}
          </span>
          <button
            type="button"
            aria-label="Playback speed"
            onClick={() =>
              onRate(rates[(rates.indexOf(rate) + 1) % rates.length] ?? 1)
            }
            className="shrink-0 text-sm text-dark-gray tabular-nums transition hocus:text-theme"
          >
            {rate}×
          </button>
        </>
      ) : (
        <span className="flex items-baseline gap-2 whitespace-nowrap">
          Listen
          <span className="text-sm text-gray">{minutes} min</span>
        </span>
      )}
    </div>
  );
}

// seconds as m:ss
const formatTime = (seconds: number) => {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};
