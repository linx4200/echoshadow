import { useEffect, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';

const ANCHOR_DUPLICATE_TOLERANCE_SECONDS = 0.1;
const ANCHOR_NAVIGATION_EPSILON_SECONDS = 0.001;
const STATUS_MESSAGE_TIMEOUT_MS = 2200;

interface WaveformProps {
  fileName: string;
  playbackRate: number;
  url: string;
}

interface Anchor {
  id: string;
  time: number;
}

function formatTime(value: number) {
  if (!Number.isFinite(value)) {
    return '0:00';
  }

  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function formatSpeedLabel(speed: number) {
  if (Number.isInteger(speed)) {
    return `${speed.toFixed(1)}x`;
  }

  return `${speed.toString().replace(/0$/, '')}x`;
}

export default function Waveform({ fileName, playbackRate, url }: WaveformProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const waveSurferRef = useRef<WaveSurfer | null>(null);
  const statusTimeoutRef = useRef<number | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [anchors, setAnchors] = useState<Anchor[]>([]);
  const [activeAnchorId, setActiveAnchorId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    setIsReady(false);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setAnchors([]);
    setActiveAnchorId(null);
    setStatusMessage('');
    if (statusTimeoutRef.current) {
      window.clearTimeout(statusTimeoutRef.current);
      statusTimeoutRef.current = null;
    }

    const waveSurfer = WaveSurfer.create({
      container: containerRef.current,
      url,
      height: 160,
      normalize: true,
      autoCenter: true,
      cursorColor: '#111827',
      cursorWidth: 2,
      waveColor: '#94a3b8',
      progressColor: '#0f172a',
      barWidth: 3,
      barGap: 2,
      barRadius: 999,
    });

    waveSurferRef.current = waveSurfer;

    waveSurfer.on('ready', () => {
      setDuration(waveSurfer.getDuration());
      waveSurfer.setPlaybackRate(playbackRate);
      setIsReady(true);
    });

    waveSurfer.on('play', () => setIsPlaying(true));
    waveSurfer.on('pause', () => setIsPlaying(false));
    waveSurfer.on('finish', () => {
      setIsPlaying(false);
      setCurrentTime(waveSurfer.getDuration());
      setActiveAnchorId(null);
    });
    waveSurfer.on('timeupdate', (time) => setCurrentTime(time));
    waveSurfer.on('seeking', (time) => {
      setCurrentTime(time);
      setActiveAnchorId(null);
    });
    waveSurfer.on('interaction', () => setActiveAnchorId(null));

    return () => {
      waveSurfer.destroy();
      waveSurferRef.current = null;
    };
  }, [url]);

  useEffect(() => {
    waveSurferRef.current?.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isReady) {
        return;
      }

      if (event.repeat) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        handleTogglePlayback();
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        seekToPreviousAnchor(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isReady, currentTime, anchors]);

  useEffect(() => {
    if (isPlaying) {
      setActiveAnchorId(null);
    }
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      if (statusTimeoutRef.current) {
        window.clearTimeout(statusTimeoutRef.current);
      }
    };
  }, []);

  const showStatusMessage = (message: string) => {
    setStatusMessage(message);
    if (statusTimeoutRef.current) {
      window.clearTimeout(statusTimeoutRef.current);
    }
    statusTimeoutRef.current = window.setTimeout(() => {
      setStatusMessage('');
      statusTimeoutRef.current = null;
    }, STATUS_MESSAGE_TIMEOUT_MS);
  };

  const currentTimeHasAnchor = anchors.some(
    (anchor) => Math.abs(anchor.time - currentTime) < ANCHOR_DUPLICATE_TOLERANCE_SECONDS,
  );

  const addAnchorDisabled = !isReady || isPlaying || currentTimeHasAnchor;
  const addAnchorTitle = !isReady
    ? 'Load audio to add an anchor'
    : isPlaying
      ? 'Pause to add an anchor'
      : currentTimeHasAnchor
        ? 'Anchor already exists here'
        : 'Add anchor at current time';

  const handleTogglePlayback = () => {
    waveSurferRef.current?.playPause();
  };

  const handleAddAnchor = () => {
    if (!isReady || isPlaying) {
      return;
    }

    if (currentTimeHasAnchor) {
      showStatusMessage('Anchor already exists here');
      return;
    }

    const nextAnchor: Anchor = {
      id: `${Date.now()}-${currentTime.toFixed(3)}`,
      time: currentTime,
    };

    setAnchors((currentAnchors) => (
      [...currentAnchors, nextAnchor].sort((firstAnchor, secondAnchor) => (
        firstAnchor.time - secondAnchor.time
      ))
    ));
    setActiveAnchorId(null);
  };

  const handleReturnToAnchor = () => {
    seekToPreviousAnchor(true);
  };

  const seekToPreviousAnchor = (allowStartFallback: boolean) => {
    if (!isReady || !waveSurferRef.current) {
      return;
    }

    if (!allowStartFallback && Math.abs(currentTime) < ANCHOR_NAVIGATION_EPSILON_SECONDS) {
      return;
    }

    const matchingAnchor = anchors.find(
      (anchor) => Math.abs(anchor.time - currentTime) <= ANCHOR_NAVIGATION_EPSILON_SECONDS,
    );
    const latestEligibleAnchor = anchors
      .filter((anchor) => (
        matchingAnchor
          ? anchor.time < matchingAnchor.time - ANCHOR_NAVIGATION_EPSILON_SECONDS
          : anchor.time <= currentTime + ANCHOR_NAVIGATION_EPSILON_SECONDS
      ))
      .at(-1);
    const targetTime = latestEligibleAnchor?.time ?? 0;

    waveSurferRef.current.setTime(targetTime);
    setCurrentTime(targetTime);
    setActiveAnchorId(null);
  };

  const handleAnchorClick = (anchorId: string) => {
    setActiveAnchorId((currentAnchorId) => (
      currentAnchorId === anchorId ? null : anchorId
    ));
  };

  const handleDeleteAnchor = (anchorId: string) => {
    setAnchors((currentAnchors) => currentAnchors.filter((anchor) => anchor.id !== anchorId));
    setActiveAnchorId(null);
  };

  const activeAnchor = anchors.find((anchor) => anchor.id === activeAnchorId) ?? null;

  return (
    <section className="waveform-card" onClick={() => setActiveAnchorId(null)}>
      <div className="waveform-header">
        <div>
          <p className="waveform-label">Current file</p>
          <h2 className="waveform-name">{fileName}</h2>
        </div>
        <div className="waveform-meta">
          <span>{formatTime(currentTime)}</span>
          <span>/</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      <div className="waveform-stage">
        {isReady && duration > 0 && (
          <div className="anchor-lane" aria-label="Audio anchors">
            {anchors.map((anchor) => (
              <button
                key={anchor.id}
                type="button"
                className="anchor-marker"
                style={{ left: `${(anchor.time / duration) * 100}%` }}
                title={`Anchor at ${formatTime(anchor.time)}`}
                aria-label={`Anchor at ${formatTime(anchor.time)}`}
                aria-expanded={activeAnchorId === anchor.id}
                onClick={(event) => {
                  event.stopPropagation();
                  handleAnchorClick(anchor.id);
                }}
              >
                <span className="anchor-marker-dot" aria-hidden="true" />
              </button>
            ))}
            {activeAnchor && (
              <div
                className="anchor-popover"
                style={{ left: `${(activeAnchor.time / duration) * 100}%` }}
                onClick={(event) => event.stopPropagation()}
              >
                <span className="anchor-popover-time">{formatTime(activeAnchor.time)}</span>
                <button
                  type="button"
                  className="anchor-delete-button"
                  onClick={() => handleDeleteAnchor(activeAnchor.id)}
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        )}
        <div ref={containerRef} className="waveform-canvas" />
        {!isReady && <p className="waveform-loading">Loading waveform...</p>}
      </div>

      <div className="waveform-controls">
        <div className="transport-controls">
          <button
            type="button"
            className="primary-button"
            onClick={handleTogglePlayback}
            disabled={!isReady}
          >
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            className="secondary-button"
            title="Go to nearest anchor, or start if none"
            onClick={handleReturnToAnchor}
            disabled={!isReady}
          >
            Back to Anchor
          </button>
          <button
            type="button"
            className="secondary-button"
            title={addAnchorTitle}
            onClick={handleAddAnchor}
            disabled={addAnchorDisabled}
          >
            Add Anchor
          </button>
        </div>
        <p className="speed-readout">Playback speed: {formatSpeedLabel(playbackRate)}</p>
      </div>
      {statusMessage && (
        <p className="anchor-status" role="status" aria-live="polite">
          {statusMessage}
        </p>
      )}
    </section>
  );
}
