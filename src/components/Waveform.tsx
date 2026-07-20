import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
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
  const anchorLaneRef = useRef<HTMLDivElement | null>(null);
  const waveSurferRef = useRef<WaveSurfer | null>(null);
  const statusTimeoutRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    anchorId: string;
    pointerId: number;
    startX: number;
    hasMoved: boolean;
  } | null>(null);
  const suppressNextAnchorClickRef = useRef(false);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [anchors, setAnchors] = useState<Anchor[]>([]);
  const [activeAnchorId, setActiveAnchorId] = useState<string | null>(null);
  const [draggingAnchorId, setDraggingAnchorId] = useState<string | null>(null);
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
    setDraggingAnchorId(null);
    setStatusMessage('');
    dragStateRef.current = null;
    suppressNextAnchorClickRef.current = false;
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

  const getAnchorTimeFromClientX = (clientX: number) => {
    if (!anchorLaneRef.current || duration <= 0) {
      return null;
    }

    const laneRect = anchorLaneRef.current.getBoundingClientRect();
    if (laneRect.width <= 0) {
      return null;
    }

    const nextTime = ((clientX - laneRect.left) / laneRect.width) * duration;
    return Math.min(Math.max(nextTime, 0), duration);
  };

  const updateAnchorTime = (anchorId: string, nextTime: number) => {
    const collidesWithAnotherAnchor = anchors.some((anchor) => (
      anchor.id !== anchorId
      && Math.abs(anchor.time - nextTime) < ANCHOR_DUPLICATE_TOLERANCE_SECONDS
    ));

    if (collidesWithAnotherAnchor) {
      showStatusMessage('Anchor already exists here');
      return false;
    }

    setAnchors((currentAnchors) => (
      currentAnchors
        .map((anchor) => (
          anchor.id === anchorId
            ? { ...anchor, time: nextTime }
            : anchor
        ))
        .sort((firstAnchor, secondAnchor) => firstAnchor.time - secondAnchor.time)
    ));

    return true;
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
    if (suppressNextAnchorClickRef.current) {
      suppressNextAnchorClickRef.current = false;
      return;
    }

    setActiveAnchorId((currentAnchorId) => (
      currentAnchorId === anchorId ? null : anchorId
    ));
  };

  const handleAnchorPointerDown = (
    anchorId: string,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    if (!isReady || !anchorLaneRef.current) {
      return;
    }

    const anchor = anchors.find((currentAnchor) => currentAnchor.id === anchorId);
    if (!anchor) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    dragStateRef.current = {
      anchorId,
      pointerId: event.pointerId,
      startX: event.clientX,
      hasMoved: false,
    };
    setDraggingAnchorId(anchorId);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleAnchorPointerMove = (
    anchorId: string,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    const dragState = dragStateRef.current;
    if (
      !dragState
      || dragState.anchorId !== anchorId
      || dragState.pointerId !== event.pointerId
    ) {
      return;
    }

    const nextTime = getAnchorTimeFromClientX(event.clientX);
    if (nextTime == null) {
      return;
    }

    if (!dragState.hasMoved && Math.abs(event.clientX - dragState.startX) < 3) {
      return;
    }

    dragState.hasMoved = true;
    if (updateAnchorTime(anchorId, nextTime)) {
      suppressNextAnchorClickRef.current = true;
    }
  };

  const finishAnchorDrag = (
    anchorId: string,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    const dragState = dragStateRef.current;
    if (
      !dragState
      || dragState.anchorId !== anchorId
      || dragState.pointerId !== event.pointerId
    ) {
      return;
    }

    if (dragState.hasMoved) {
      suppressNextAnchorClickRef.current = true;
    }

    dragStateRef.current = null;
    setDraggingAnchorId(null);

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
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
          <div ref={anchorLaneRef} className="anchor-lane" aria-label="Audio anchors">
            {anchors.map((anchor) => (
              <button
                key={anchor.id}
                type="button"
                className={draggingAnchorId === anchor.id ? 'anchor-marker is-dragging' : 'anchor-marker'}
                style={{ left: `${(anchor.time / duration) * 100}%` }}
                title={`Anchor at ${formatTime(anchor.time)}`}
                aria-label={`Anchor at ${formatTime(anchor.time)}`}
                aria-expanded={activeAnchorId === anchor.id}
                onPointerDown={(event) => handleAnchorPointerDown(anchor.id, event)}
                onPointerMove={(event) => handleAnchorPointerMove(anchor.id, event)}
                onPointerUp={(event) => finishAnchorDrag(anchor.id, event)}
                onPointerCancel={(event) => finishAnchorDrag(anchor.id, event)}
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
