import { isYouTubeVideoId } from '@/services/playback';

export interface PlayerProps {
  videoId: string;
  onReady: () => void;
  onError: (code: number) => void;
}

export function playerDocument(videoId: string, origin: string) {
  if (!isYouTubeVideoId(videoId)) throw new Error('Invalid video ID');
  const settings = JSON.stringify({ videoId, origin }).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body,#player{margin:0;width:100%;height:100%;background:#000;overflow:hidden}</style>
</head><body><div id="player"></div><script>
const settings = ${settings};
function notify(event) {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(event));
  else if (window.parent !== window) window.parent.postMessage(event, settings.origin);
}
window.onYouTubeIframeAPIReady = function () {
  new YT.Player('player', { width:'100%', height:'100%', videoId: settings.videoId,
    playerVars: { autoplay:1, playsinline:1, fs:1, origin:settings.origin },
    events: {
      onReady: function () { notify({ type:'ready' }); },
      onError: function (e) { notify({ type:'error', code:e.data }); }
    }
  });
};
</script><script src="https://www.youtube.com/iframe_api" onerror="notify({type:'error',code:0})"></script></body></html>`;
}

export function readPlayerMessage(data: unknown, props: PlayerProps) {
  if (typeof data !== 'object' || data === null || !('type' in data)) return;
  if (data.type === 'ready') props.onReady();
  if (data.type === 'error' && 'code' in data && typeof data.code === 'number') props.onError(data.code);
}
