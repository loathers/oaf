type Deps = {
  alert: (
    content: string,
    interaction: undefined,
    error: unknown,
  ) => Promise<unknown>;
  isRollover: () => boolean;
};

type JobOptions = {
  runImmediately?: boolean;
  skipDuringRollover?: boolean;
};

type Job = {
  timer: ReturnType<typeof setTimeout> | null;
  run: Promise<number | undefined> | null;
  failing: boolean;
};

/**
 * Runs background jobs one at a time each, so a slow run is never overlapped
 * by the next, and alerts on the first failure of each failing streak rather
 * than on every tick.
 */
export class Scheduler {
  #deps: Deps;
  #jobs = new Set<Job>();
  #stopped = false;

  constructor(deps: Deps) {
    this.#deps = deps;
  }

  /**
   * Runs fn every interval milliseconds, timed from the end of the previous
   * run. If fn returns a number, that is the delay before its next run instead.
   */
  every(
    name: string,
    interval: number | (() => number),
    fn: () => Promise<number | undefined | void>,
    { runImmediately = false, skipDuringRollover = false }: JobOptions = {},
  ) {
    const job: Job = { timer: null, run: null, failing: false };
    this.#jobs.add(job);

    const nextInterval = () =>
      typeof interval === "number" ? interval : interval();

    const tick = async () => {
      job.timer = null;
      let delay: number | undefined;
      if (!skipDuringRollover || !this.#deps.isRollover()) {
        job.run = this.#run(name, job, fn);
        delay = await job.run;
        job.run = null;
      }
      if (this.#stopped) return;
      job.timer = setTimeout(() => void tick(), delay ?? nextInterval());
    };

    if (runImmediately) {
      void tick();
    } else {
      job.timer = setTimeout(() => void tick(), nextInterval());
    }
  }

  async #run(
    name: string,
    job: Job,
    fn: () => Promise<number | undefined | void>,
  ): Promise<number | undefined> {
    try {
      const delay = await fn();
      job.failing = false;
      return delay ?? undefined;
    } catch (error) {
      if (job.failing) {
        console.error(`Scheduled job ${name} failed again:`, error);
        return undefined;
      }
      job.failing = true;
      try {
        await this.#deps.alert(
          `Scheduled job ${name} failed`,
          undefined,
          error,
        );
      } catch (alertError) {
        console.error(`Could not alert that ${name} failed:`, alertError);
      }
      return undefined;
    }
  }

  async stop() {
    this.#stopped = true;
    for (const job of this.#jobs) {
      if (job.timer) clearTimeout(job.timer);
    }
    await Promise.allSettled([...this.#jobs].map((job) => job.run));
  }
}
