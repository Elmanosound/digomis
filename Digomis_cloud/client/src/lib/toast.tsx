// Petites notifications éphémères (« Ajouté à la file d'attente »…).
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

const Ctx = createContext<(msg: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string }[]>([]);
  const notify = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setItems((l) => [...l, { id, msg }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 2500);
  }, []);
  return (
    <Ctx.Provider value={notify}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] flex md:bottom-28 flex-col items-center gap-2">
        {items.map((t) => (
          <div key={t.id} className="max-w-full break-words rounded-2xl bg-zinc-100 px-4 py-2 text-center text-sm font-medium text-zinc-900 shadow-xl">
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
