/**
 * One read for everyone who asks while it is under way. For whole-table reads
 * that every country page repeats: pages rendered at the same time share the
 * request. Nothing is kept once it has answered: the next page reads again, so
 * a rebuilt page never shows yesterday's value. A failure reaches everyone who
 * shared the read and is not kept either. Callers must not change the value.
 */
export function sharedRead<T>(read: () => Promise<T>): () => Promise<T> {
  let underWay: Promise<T> | null = null;
  return () => {
    if (!underWay) {
      const started = read().finally(() => {
        if (underWay === started) underWay = null;
      });
      underWay = started;
    }
    return underWay;
  };
}
