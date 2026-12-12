// Ce que CE navigateur sait lire nativement, envoyé au serveur qui choisit
// entre lecture directe et conversion.
import type { ClientCaps } from '@digomis-videoclub/shared';

let cached: ClientCaps | null = null;

export function clientCaps(): ClientCaps {
  if (cached) return cached;
  const v = document.createElement('video');
  const ok = (type: string) => {
    try {
      if (v.canPlayType(type) !== '') return true;
      return typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported(type);
    } catch {
      return false;
    }
  };
  cached = {
    hevc: ok('video/mp4; codecs="hvc1.1.6.L93.B0"') || ok('video/mp4; codecs="hev1.1.6.L93.B0"'),
    av1: ok('video/mp4; codecs="av01.0.05M.08"'),
    ac3: ok('audio/mp4; codecs="ac-3"'),
    eac3: ok('audio/mp4; codecs="ec-3"'),
    mkv: ok('video/x-matroska; codecs="avc1.42E01E, mp4a.40.2"') || ok('video/x-matroska'),
  };
  return cached;
}
