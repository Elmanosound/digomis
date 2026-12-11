export function Logo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const box = size === 'lg' ? 'h-14 w-14 text-2xl rounded-2xl' : 'h-9 w-9 text-base rounded-xl';
  return (
    <div className="flex items-center gap-3">
      <div className={`brand-gradient flex items-center justify-center font-black text-white shadow-lg shadow-brand-500/20 ${box}`}>
        D
      </div>
      <span className={`font-bold tracking-tight ${size === 'lg' ? 'text-3xl' : 'text-lg'}`}>Digomis</span>
    </div>
  );
}
