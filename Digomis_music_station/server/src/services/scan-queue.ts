// File d'attente des scans : un seul à la fois, les suivants attendent leur tour
// (au lieu d'être ignorés), et on peut en arrêter un en cours de route.

export class ScanStopped extends Error {
  constructor() {
    super('Scan arrêté');
  }
}

export class ScanQueue<Job extends { libraryId?: string }> {
  private jobs: Job[] = [];
  private current: Job | null = null;
  private stopping = false;
  private removed = new Set<string>();

  constructor(
    private readonly run: (job: Job) => Promise<void>,
    private readonly hooks: { onStart: () => void; onEnd: () => void },
  ) {}

  get waiting() {
    return this.jobs.length;
  }
  get running() {
    return this.current !== null;
  }
  get isStopping() {
    return this.stopping;
  }

  /** Lance le scan ou le met en attente ; false s'il est déjà en cours ou prévu. */
  add(job: Job): boolean {
    const key = JSON.stringify(job);
    if (this.jobs.some((j) => JSON.stringify(j) === key)) return false;
    if (!this.stopping && this.current && JSON.stringify(this.current) === key) return false;
    this.jobs.push(job);
    if (!this.current) void this.loop();
    return true;
  }

  /** À appeler régulièrement pendant un scan : lève ScanStopped s'il faut s'arrêter. */
  check(libraryId: string) {
    if (this.stopping || this.removed.has(libraryId)) throw new ScanStopped();
  }

  stop() {
    this.jobs = [];
    if (this.current) this.stopping = true;
  }

  /** Bibliothèque supprimée : son scan s'arrête, les autres continuent. */
  removeLibrary(libraryId: string) {
    this.jobs = this.jobs.filter((j) => j.libraryId !== libraryId);
    if (this.current) this.removed.add(libraryId);
  }

  private async loop() {
    this.hooks.onStart();
    for (let job = this.jobs.shift(); job; job = this.jobs.shift()) {
      this.current = job;
      await this.run(job);
      this.stopping = false;
    }
    this.current = null;
    this.removed.clear();
    this.hooks.onEnd();
  }
}
