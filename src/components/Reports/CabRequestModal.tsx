import { useEffect, useRef, useState } from 'react';

type RecordLike = { scanId: string; details: { name: string } };

type CabRequestModalProps<T extends RecordLike> = {
  record: T | null;
  onClose: () => void;
  onSend: (record: T, audio: Blob, filename: string) => Promise<boolean>;
  title?: string;
  hint?: string;
  sendLabel?: string;
};

/** A recorded or uploaded voice note, ready to send. */
type VoiceNote = { blob: Blob; url: string; filename: string; source: 'recorded' | 'uploaded' };

// Same cap as the API (CAS voice notes have no time limit, only a size limit).
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const AUDIO_ACCEPT = 'audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.webm';
const AUDIO_EXTENSIONS = /\.(mp3|m4a|aac|ogg|opus|wav|webm)$/i;

function pickMimeType(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  return candidates.find((type) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) ?? '';
}

function extensionFor(mime: string): string {
  if (mime.includes('mp4')) return 'm4a';
  if (mime.includes('ogg')) return 'ogg';
  return 'webm';
}

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** A CAS voice note, recorded here or uploaded as a file: the MLA asking their mentor for inputs, or the mentor's reply. */
export function CabRequestModal<T extends RecordLike>({
  record,
  onClose,
  onSend,
  title = 'Request CAS',
  hint = 'Share a voice note to your mentor about the client and specific inputs needed for you.',
  sendLabel = 'Send request',
}: CabRequestModalProps<T>) {
  const [note, setNote] = useState<VoiceNote | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
  };

  useEffect(() => {
    if (!record) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [record, onClose, sending]);

  useEffect(
    () => () => {
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      stopTracks();
    },
    [],
  );

  useEffect(() => () => {
    if (note) URL.revokeObjectURL(note.url);
  }, [note]);

  if (!record) return null;

  const stop = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const start = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('This browser cannot record audio. Upload an audio file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      const startedAt = Date.now();
      recorder.onstop = () => {
        stopTracks();
        setIsRecording(false);
        const type = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type });
        if (blob.size === 0) {
          setError('Nothing was recorded. Check your microphone and try again.');
          return;
        }
        if (blob.size > MAX_AUDIO_BYTES) {
          setError('This recording is larger than 25 MB. Record a shorter note or upload a compressed file.');
          return;
        }
        setNote({ blob, url: URL.createObjectURL(blob), filename: `cab-${record.scanId}.${extensionFor(type)}`, source: 'recorded' });
      };
      recorderRef.current = recorder;
      setNote(null);
      setSeconds(0);
      recorder.start();
      setIsRecording(true);
      timerRef.current = window.setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 500);
    } catch {
      stopTracks();
      setError('Microphone access was blocked. Allow the microphone for this site, or upload an audio file.');
    }
  };

  const pickFile = (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (!file.type.startsWith('audio/') && !AUDIO_EXTENSIONS.test(file.name)) {
      setError('Choose an audio file: MP3, M4A, AAC, OGG, Opus, WAV or WebM.');
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setError('Audio must be 25 MB or smaller.');
      return;
    }
    setNote({ blob: file, url: URL.createObjectURL(file), filename: file.name, source: 'uploaded' });
  };

  const send = async () => {
    if (!note || sending) return;
    setSending(true);
    const ok = await onSend(record, note.blob, note.filename);
    setSending(false);
    if (ok) onClose();
  };

  const busy = sending || isRecording;

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="modal-panel cab-request-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cab-request-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="cab-request-title" className="modal-title">
              {title}
            </h2>
            <p className="modal-subtitle">
              Scan {record.scanId} · {record.details.name || 'Client'}
            </p>
          </div>
          <button type="button" className="btn-icon" aria-label="Close" onClick={onClose} disabled={busy}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="modal-body">
          <p className="cab-recorder-hint">{hint}</p>

          <div className={`cab-recorder${isRecording ? ' is-recording' : ''}`}>
            <button
              type="button"
              className="cab-recorder-btn"
              onClick={() => (isRecording ? stop() : void start())}
              disabled={sending}
              aria-label={isRecording ? 'Stop recording' : 'Start recording'}
            >
              {isRecording ? (
                <span className="cab-recorder-stop" aria-hidden="true" />
              ) : (
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                </svg>
              )}
            </button>
            <div className="cab-recorder-copy">
              <strong>{isRecording ? `Recording… ${clock(seconds)}` : 'Record a voice note'}</strong>
              <span>{isRecording ? 'Tap again to stop.' : 'Tap the mic to start recording.'}</span>
            </div>
          </div>

          <div className="cab-recorder-or" aria-hidden="true">
            <span>or</span>
          </div>

          <label className={`cab-recorder cab-upload${busy ? ' is-disabled' : ''}`}>
            <input
              type="file"
              accept={AUDIO_ACCEPT}
              disabled={busy}
              onChange={(e) => {
                pickFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <span className="cab-recorder-btn" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 16V4M7 9l5-5 5 5" />
                <path d="M5 20h14" />
              </svg>
            </span>
            <span className="cab-recorder-copy">
              <strong>Upload an audio file</strong>
              <span>MP3, M4A, WAV, OGG or WebM, up to 25 MB.</span>
            </span>
          </label>

          {note && !isRecording ? (
            <div className="cab-recorder-ready">
              <span className="cab-recorder-ready-label">
                {note.source === 'recorded' ? 'Recorded voice note' : note.filename} · ready to send
              </span>
              <audio className="cab-recorder-preview" controls src={note.url} />
            </div>
          ) : null}
          {error ? <p className="cab-recorder-error">{error}</p> : null}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-pill-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn-pill-primary" onClick={() => void send()} disabled={!note || busy}>
            {sending ? 'Sending…' : sendLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
