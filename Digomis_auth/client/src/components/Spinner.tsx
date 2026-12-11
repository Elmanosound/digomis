export function Spinner({ fullscreen }: { fullscreen?: boolean }) {
  const dot = <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-700 border-t-brand-500" />;
  if (!fullscreen) return dot;
  return <div className="flex min-h-screen items-center justify-center">{dot}</div>;
}
