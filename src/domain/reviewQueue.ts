// Ordering rules for a flashcard review session. Pure functions with the
// randomness injected, so tests can pin it down.

export type RandomSource = () => number;

export const MIN_MISSED_CARD_GAP = 3;
export const MAX_MISSED_CARD_GAP = 7;

function randomIntInclusive(min: number, max: number, random: RandomSource): number {
  return min + Math.floor(random() * (max - min + 1));
}

function shuffle<T>(items: T[], random: RandomSource): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

// Weaker boxes still come first, but the order inside each box is random, so a
// session can't be learned by its sequence instead of its content.
export function shuffleWithinBoxes<T>(
  items: T[],
  boxLevelOf: (item: T) => number,
  random: RandomSource = Math.random,
): T[] {
  const itemsByBox = new Map<number, T[]>();
  for (const item of items) {
    const box = boxLevelOf(item);
    itemsByBox.set(box, [...(itemsByBox.get(box) ?? []), item]);
  }
  return [...itemsByBox.keys()]
    .sort((lower, higher) => lower - higher)
    .flatMap((box) => shuffle(itemsByBox.get(box)!, random));
}

// Puts a missed card back into the session. It returns after a random 3–7
// "fresh" cards, i.e. cards not missed earlier in this session. Already-missed
// cards don't count towards that gap, so a group of missed cards can't keep
// cycling among themselves while new cards wait behind them.
export function requeueMissedCard<T extends { id: number }>(
  remaining: T[],
  missedCard: T,
  missedIds: ReadonlySet<number>,
  random: RandomSource = Math.random,
): T[] {
  const insertAt = missedCardPosition(remaining, missedIds, random);
  return [...remaining.slice(0, insertAt), missedCard, ...remaining.slice(insertAt)];
}

function missedCardPosition<T extends { id: number }>(
  remaining: T[],
  missedIds: ReadonlySet<number>,
  random: RandomSource,
): number {
  const freshPositions = remaining
    .map((card, index) => (missedIds.has(card.id) ? -1 : index))
    .filter((index) => index >= 0);
  const gap = randomIntInclusive(MIN_MISSED_CARD_GAP, MAX_MISSED_CARD_GAP, random);

  if (freshPositions.length >= gap) return freshPositions[gap - 1] + 1;

  // Too few fresh cards left: it goes after all of them, somewhere among the
  // missed cards behind them, but never straight back on top while anything
  // else is still waiting.
  const lastFreshPosition = freshPositions.length > 0 ? freshPositions[freshPositions.length - 1] : -1;
  const earliest = Math.min(Math.max(lastFreshPosition + 1, 1), remaining.length);
  return randomIntInclusive(earliest, remaining.length, random);
}
