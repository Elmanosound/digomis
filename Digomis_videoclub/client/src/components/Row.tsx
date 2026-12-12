import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** Rangée horizontale défilante (style plateforme de streaming). */
export function Row({ title, seeAll, children }: { title: string; seeAll?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' });

  return (
    <section className="group/row relative">
      <div className="mb-3 flex items-end justify-between px-4 sm:px-8">
        <h2 className="text-lg font-semibold sm:text-xl">{title}</h2>
        {seeAll && <Link to={seeAll} className="-my-2 py-2 text-sm text-zinc-400 hover:text-white">Tout voir</Link>}
      </div>
      <div className="relative">
        <button
          aria-label="Précédent"
          onClick={() => scroll(-1)}
          className="absolute left-0 top-0 z-10 hidden h-full w-10 items-center justify-center bg-gradient-to-r from-zinc-950 to-transparent opacity-0 transition group-hover/row:opacity-100 sm:flex"
        >
          <ChevronLeft />
        </button>
        <div ref={ref} className="scrollbar-none flex gap-3 overflow-x-auto overscroll-x-contain sm:gap-4 scroll-smooth px-4 pb-2 sm:px-8">
          {children}
        </div>
        <button
          aria-label="Suivant"
          onClick={() => scroll(1)}
          className="absolute right-0 top-0 z-10 hidden h-full w-10 items-center justify-center bg-gradient-to-l from-zinc-950 to-transparent opacity-0 transition group-hover/row:opacity-100 sm:flex"
        >
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}
