import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center py-20 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-900 text-zinc-500">
        <Icon size={30} />
      </div>
      <h2 className="mt-5 text-lg font-semibold">{title}</h2>
      {children && <div className="mt-2 max-w-md text-zinc-400">{children}</div>}
    </div>
  );
}
