import type { MouseEvent } from 'react';
import { useProtectedFile } from '../../hooks/useProtectedFile';

const AUDIO_EXTENSIONS: Record<string, string> = {
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/mpeg': 'mp3',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
};

/** The object URL has no file name, so name the download after its audio type (recordings are WebM, uploads vary). */
async function saveWithExtension(event: MouseEvent<HTMLAnchorElement>, src: string, name: string) {
  event.preventDefault();
  const blob = await fetch(src).then((r) => r.blob());
  const ext = AUDIO_EXTENSIONS[blob.type.split(';')[0]] ?? 'audio';
  const link = document.createElement('a');
  link.href = src;
  link.download = `${name}.${ext}`;
  link.click();
}

type ProtectedAudioProps = {
  path: string;
  className?: string;
  /** Adds a Download link saving the audio under this file name (admins: CAS audio for AI reports). */
  downloadName?: string;
};

export function ProtectedAudio({ path, className = 'protected-audio', downloadName }: ProtectedAudioProps) {
  const src = useProtectedFile(path);
  if (!src) return <div className={`${className} is-loading`} aria-hidden="true" />;
  const player = <audio className={className} controls preload="metadata" src={src} />;
  if (!downloadName) return player;
  return (
    <div className="protected-audio-wrap">
      {player}
      <a className="protected-audio-download" href={src} download={downloadName} onClick={(e) => void saveWithExtension(e, src, downloadName)}>
        Download audio
      </a>
    </div>
  );
}
