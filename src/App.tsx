import {ChangeEvent, useEffect, useMemo, useRef, useState} from 'react';
import Waveform from './components/Waveform';

const PLAYBACK_SPEEDS = [0.1, 0.5, 0.75, 1, 1.25, 1.5, 2] as const;

const DEFAULT_TEXT = `Paste your notes here.

Use the eye button to hide or show the full text on screen.`;

function formatSpeedLabel(speed: number) {
  if (Number.isInteger(speed)) {
    return `${speed.toFixed(1)}x`;
  }

  return `${speed.toString().replace(/0$/, '')}x`;
}

export default function App() {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState('');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [noteText, setNoteText] = useState(DEFAULT_TEXT);
  const [isTextVisible, setIsTextVisible] = useState(true);
  const [fontSize, setFontSize] = useState(36);
  const objectUrlRef = useRef<string | null>(null);

  const characterCount = noteText.length;
  const lineCount = useMemo(() => noteText.split(/\r\n|\r|\n/).length, [noteText]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) {
      return;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }

    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;

    setAudioUrl(nextUrl);
    setAudioName(file.name);
    setPlaybackRate(1);
  };

  const handleTextChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setNoteText(event.target.value);
  };

  const handleFontSizeChange = (event: ChangeEvent<HTMLInputElement>) => {
    setFontSize(Number(event.target.value));
  };

  return (
    <main className="app-shell">
      <section className="panel audio-panel">
        <div className="panel-copy">
          <p className="eyebrow">EchoShadow</p>
          <h1>Minimal Audio Wave Player</h1>
          <p className="panel-description">
            Upload one audio file, inspect the waveform, play or pause it, and switch playback speed.
          </p>
        </div>

        <label className="upload-card" htmlFor="audio-upload">
          <span className="upload-title">Upload audio</span>
          <span className="upload-hint">Supports the browser&apos;s native audio formats.</span>
          <input
            id="audio-upload"
            className="sr-only"
            type="file"
            accept="audio/*"
            onChange={handleFileChange}
          />
          <span className="upload-action">Choose file</span>
        </label>

        <div className="speed-group" aria-label="Playback speed">
          {PLAYBACK_SPEEDS.map((speed) => (
            <button
              key={speed}
              type="button"
              className={speed === playbackRate ? 'speed-pill is-active' : 'speed-pill'}
              onClick={() => setPlaybackRate(speed)}
              disabled={!audioUrl}
            >
              {formatSpeedLabel(speed)}
            </button>
          ))}
        </div>

        {audioUrl ? (
          <Waveform
            url={audioUrl}
            fileName={audioName}
            playbackRate={playbackRate}
          />
        ) : (
          <div className="empty-state">
            <p>No audio loaded yet.</p>
            <p>Select a file above to render its waveform.</p>
          </div>
        )}
      </section>

      <section className="panel notes-panel" aria-label="Large text display tool">
        <header className="notes-header">
          <div>
            <p className="eyebrow">Notes Display</p>
            <h2>Big Screen Text</h2>
          </div>

          <button
            className={isTextVisible ? 'visibility-button is-active' : 'visibility-button'}
            type="button"
            aria-pressed={isTextVisible}
            aria-label={isTextVisible ? 'Hide displayed text' : 'Show displayed text'}
            title={isTextVisible ? 'Hide text' : 'Show text'}
            onClick={() => setIsTextVisible((currentValue) => !currentValue)}
          >
            <span className="eye-icon" aria-hidden="true">
              <span className="eye-shape" />
              {!isTextVisible && <span className="eye-slash" />}
            </span>
          </button>
        </header>

        <div className="note-toolbar">
          <span>{lineCount} lines / {characterCount} chars</span>
          <div className="size-control">
            <label htmlFor="font-size">Display size</label>
            <input
              id="font-size"
              type="range"
              min="18"
              max="72"
              step="2"
              value={fontSize}
              onChange={handleFontSizeChange}
            />
            <output htmlFor="font-size">{fontSize}px</output>
          </div>
        </div>

        <section
          className={isTextVisible ? 'display-stage' : 'display-stage is-hidden'}
          aria-label="Editable displayed text"
        >
          <textarea
            id="note-input"
            className="display-editor"
            value={noteText}
            onChange={handleTextChange}
            spellCheck="false"
            placeholder="Paste text here..."
            style={{fontSize: `${fontSize}px`}}
          />
          {!isTextVisible && (
            <div className="hidden-state" aria-live="polite">
              Text hidden
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
