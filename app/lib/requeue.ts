// A wrong answer comes back a few cards later (min-max others in between, 2-5 by default) instead of in a separate retry round.
export function randomRequeueGap(min = 2, max = 5): number {
  return min + Math.floor(Math.random() * (max - min + 1))
}

export function insertLater<T>(items: T[], afterIndex: number, gap: number, item: T): T[] {
  const insertAt = Math.min(afterIndex + 1 + gap, items.length)
  return [...items.slice(0, insertAt), item, ...items.slice(insertAt)]
}
