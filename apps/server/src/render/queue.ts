export type Queue = <Result>(task: () => Promise<Result>) => Promise<Result>;

/** Runs one task at a time, in order. A failed task doesn't stop the next. */
export function createQueue(): Queue {
  let last: Promise<unknown> = Promise.resolve();
  return (task) => {
    const result = last.then(task, task);
    last = result.catch(() => {});
    return result;
  };
}
