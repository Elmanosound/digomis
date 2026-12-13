import { describe, expect, it } from 'vitest';
import { ScanQueue, ScanStopped } from './scan-queue.js';

type Job = { libraryId?: string };
const tick = () => new Promise((r) => setTimeout(r, 5));

function setup() {
  const log: string[] = [];
  const queue: ScanQueue<Job> = new ScanQueue<Job>(
    async (job) => {
      const id = job.libraryId ?? 'tout';
      log.push(`début ${id}`);
      try {
        for (let i = 0; i < 4; i++) {
          await tick();
          queue.check(id);
        }
        log.push(`fin ${id}`);
      } catch (err) {
        if (!(err instanceof ScanStopped)) throw err;
        log.push(`arrêt ${id}`);
      }
    },
    { onStart: () => log.push('start'), onEnd: () => log.push('end') },
  );
  const idle = async () => { while (queue.running) await tick(); };
  return { queue, log, idle };
}

describe('ScanQueue', () => {
  it('met en attente au lieu d’ignorer', async () => {
    const { queue, log, idle } = setup();
    expect(queue.add({ libraryId: 'a' })).toBe(true);
    expect(queue.add({ libraryId: 'b' })).toBe(true);
    expect(queue.add({ libraryId: 'a' })).toBe(false);
    expect(queue.add({ libraryId: 'b' })).toBe(false);
    expect(queue.waiting).toBe(1);
    await idle();
    expect(log).toEqual(['start', 'début a', 'fin a', 'début b', 'fin b', 'end']);
  });

  it('arrête le scan d’une bibliothèque supprimée et passe à la suivante', async () => {
    const { queue, log, idle } = setup();
    queue.add({ libraryId: 'a' });
    queue.add({ libraryId: 'b' });
    queue.add({ libraryId: 'c' });
    queue.removeLibrary('a');
    queue.removeLibrary('c');
    await idle();
    expect(log).toEqual(['start', 'début a', 'arrêt a', 'début b', 'fin b', 'end']);
  });

  it('arrête tout, puis accepte un nouveau scan', async () => {
    const { queue, log, idle } = setup();
    queue.add({ libraryId: 'a' });
    queue.add({ libraryId: 'b' });
    queue.stop();
    expect(queue.add({ libraryId: 'a' })).toBe(true);
    await idle();
    expect(log).toEqual(['start', 'début a', 'arrêt a', 'début a', 'fin a', 'end']);
  });
});
