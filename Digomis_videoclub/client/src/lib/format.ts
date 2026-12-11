export function formatRuntime(minutes: number | null | undefined): string | null {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
}

export function formatRemaining(position: number, duration: number): string {
  const left = Math.max(0, Math.round((duration - position) / 60));
  return left >= 60 ? `Reste ${Math.floor(left / 60)} h ${String(left % 60).padStart(2, '0')}` : `Reste ${left} min`;
}

export function formatBytes(bytes: string | number): string {
  const n = Number(bytes);
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} Go`;
  return `${Math.round(n / 1e6)} Mo`;
}

export function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function percent(position: number, duration: number): number {
  return duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
}

export const episodeCode = (s: number, e: number) => `S${String(s).padStart(2, '0')}E${String(e).padStart(2, '0')}`;

export const seasonLabel = (n: number) => (n === 0 ? 'Épisodes spéciaux' : `Saison ${n}`);
