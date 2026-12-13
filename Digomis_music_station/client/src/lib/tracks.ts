import type { Track } from '@digomis-music/shared';

/** Changement à appliquer aux listes affichées : titre modifié, ou null s'il n'existe plus. */
export type TrackUpdate = (t: Track) => Track | null;

export const applyUpdate = (tracks: Track[], update: TrackUpdate): Track[] => tracks.map(update).filter((t) => t !== null);
