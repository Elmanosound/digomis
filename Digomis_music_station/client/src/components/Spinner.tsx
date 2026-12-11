export function Spinner({ fullscreen }: { fullscreen?: boolean }) {
  const ring = <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-700 border-t-brand-500" />;
  if (fullscreen) return <div className="flex min-h-screen items-center justify-center">{ring}</div>;
  return <div className="flex justify-center py-16">{ring}</div>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="py-16 text-center">
      <p className="text-zinc-300">{message}</p>
      {onRetry && <button className="btn-secondary mt-4" onClick={onRetry}>Réessayer</button>}
    </div>
  );
}
