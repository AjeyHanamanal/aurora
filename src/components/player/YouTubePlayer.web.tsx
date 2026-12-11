import { useEffect, useRef } from 'react';

import { useClientReady } from '@/hooks/useClientReady';

import { playerDocument, readPlayerMessage, type PlayerProps } from './playerDocument';

export function YouTubePlayer(props: PlayerProps) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const ready = useClientReady();
  const { videoId, onReady, onError } = props;

  useEffect(() => {
    const frame = iframe.current;
    if (!ready || !frame) return;
    const origin = window.location.origin;
    const receive = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.contentWindow) return;
      readPlayerMessage(event.data, { videoId, onReady, onError });
    };
    window.addEventListener('message', receive);
    frame.srcdoc = playerDocument(videoId, origin);
    return () => window.removeEventListener('message', receive);
  }, [ready, videoId, onReady, onError]);

  if (!ready) return null;
  return <iframe ref={iframe} title="YouTube player"
    allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen
    referrerPolicy="strict-origin-when-cross-origin"
    onError={() => onError(0)}
    style={{ width: '100%', height: '100%', border: 0 }} />;
}
