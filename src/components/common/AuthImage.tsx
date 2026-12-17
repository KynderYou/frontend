import { useEffect, useState } from 'react';
import { fetchAuthenticatedAsset } from '../../api';

type AuthImageProps = {
  path: string;
  alt: string;
  style?: React.CSSProperties;
};

/** An <img> for a file behind sign-in (fetched with the session, shown as a blob URL). */
export function AuthImage({ path, alt, style }: AuthImageProps) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | null = null;
    fetchAuthenticatedAsset(path, controller.signal)
      .then((next) => {
        objectUrl = next;
        setUrl(next);
      })
      .catch(() => setUrl(null));
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);

  return url ? <img src={url} alt={alt} style={style} /> : null;
}
