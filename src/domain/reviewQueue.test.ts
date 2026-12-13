import {
  MAX_MISSED_CARD_GAP,
  MIN_MISSED_CARD_GAP,
  requeueMissedCard,
  shuffleWithinBoxes,
  type RandomSource,
} from './reviewQueue';

// A small deterministic pseudo-random generator (mulberry32), so each seed
// gives a repeatable sequence.
function seededRandom(seed: number): RandomSource {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Card = { id: number; box: number };

function cards(count: number, box = 1): Card[] {
  return Array.from({ length: count }, (_, index) => ({ id: index + 1, box }));
}

const ids = (queue: { id: number }[]) => queue.map((card) => card.id);

describe('shuffleWithinBoxes', () => {
  const deck: Card[] = [
    ...cards(6, 3).map((card) => ({ ...card, id: card.id + 100 })),
    ...cards(6, 1),
    ...cards(6, 2).map((card) => ({ ...card, id: card.id + 50 })),
  ];

  it('keeps weaker boxes first', () => {
    const boxes = shuffleWithinBoxes(deck, (card) => card.box, seededRandom(1)).map((card) => card.box);
    expect(boxes).toEqual([...boxes].sort((lower, higher) => lower - higher));
  });

  it('keeps every card exactly once', () => {
    const shuffled = shuffleWithinBoxes(deck, (card) => card.box, seededRandom(2));
    expect(ids(shuffled).sort()).toEqual(ids(deck).sort());
  });

  it('gives a different order within a box for different random seeds', () => {
    const orders = new Set(
      [1, 2, 3, 4, 5].map((seed) => ids(shuffleWithinBoxes(deck, (card) => card.box, seededRandom(seed))).join(',')),
    );
    expect(orders.size).toBeGreaterThan(1);
  });

  it('handles an empty list', () => {
    expect(shuffleWithinBoxes([], (card: Card) => card.box, seededRandom(1))).toEqual([]);
  });
});

describe('requeueMissedCard', () => {
  it('puts the missed card back after 3 to 7 fresh cards', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const [missed, ...remaining] = cards(20);
      const requeued = requeueMissedCard(remaining, missed, new Set([missed.id]), seededRandom(seed));
      const position = requeued.indexOf(missed);
      expect(position).toBeGreaterThanOrEqual(MIN_MISSED_CARD_GAP);
      expect(position).toBeLessThanOrEqual(MAX_MISSED_CARD_GAP);
    }
  });

  it('uses every distance from 3 to 7 across seeds', () => {
    const distances = new Set<number>();
    for (let seed = 1; seed <= 200; seed++) {
      const [missed, ...remaining] = cards(20);
      distances.add(requeueMissedCard(remaining, missed, new Set([missed.id]), seededRandom(seed)).indexOf(missed));
    }
    expect([...distances].sort()).toEqual([3, 4, 5, 6, 7]);
  });

  it('does not count earlier-missed cards towards the distance', () => {
    // Cards 2 and 3 were missed earlier; only 4, 5 and 6 are fresh.
    const remaining = cards(10).slice(1);
    const missed = { id: 1, box: 1 };
    const missedIds = new Set([1, 2, 3]);
    for (let seed = 1; seed <= 100; seed++) {
      const requeued = requeueMissedCard(remaining, missed, missedIds, seededRandom(seed));
      const freshBefore = requeued.slice(0, requeued.indexOf(missed)).filter((card) => !missedIds.has(card.id));
      expect(freshBefore.length).toBeGreaterThanOrEqual(MIN_MISSED_CARD_GAP);
      expect(freshBefore.length).toBeLessThanOrEqual(MAX_MISSED_CARD_GAP);
    }
  });

  it('goes after all remaining fresh cards when fewer than the distance are left', () => {
    // Remaining: fresh 2, missed 5, fresh 3, missed 6, missed 7.
    const remaining = [2, 5, 3, 6, 7].map((id) => ({ id, box: 1 }));
    const missed = { id: 1, box: 1 };
    const missedIds = new Set([1, 5, 6, 7]);
    for (let seed = 1; seed <= 100; seed++) {
      const position = requeueMissedCard(remaining, missed, missedIds, seededRandom(seed)).indexOf(missed);
      expect(position).toBeGreaterThan(2);
    }
  });

  it('never puts a missed card straight back on top while other missed cards are left', () => {
    const remaining = [2, 3].map((id) => ({ id, box: 1 }));
    const missed = { id: 1, box: 1 };
    for (let seed = 1; seed <= 100; seed++) {
      const requeued = requeueMissedCard(remaining, missed, new Set([1, 2, 3]), seededRandom(seed));
      expect(requeued[0]).not.toBe(missed);
      expect(ids(requeued).sort()).toEqual([1, 2, 3]);
    }
  });

  it('returns the card on its own when nothing else is left', () => {
    const missed = { id: 1, box: 1 };
    expect(requeueMissedCard([], missed, new Set([1]), seededRandom(1))).toEqual([missed]);
  });

  // The reported bug: missing 4 cards in a row made those 4 repeat among
  // themselves, with no new card in between, until one was finally known.
  it('keeps new cards coming after 4 misses in a row, even if the same 4 keep being missed', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const random = seededRandom(seed);
      let queue = cards(30);
      const struggling = new Set([1, 2, 3, 4]);
      const missedIds = new Set<number>();
      const shown: number[] = [];

      while (queue.length > 0 && shown.length < 40) {
        const [card, ...rest] = queue;
        shown.push(card.id);
        if (struggling.has(card.id)) {
          queue = requeueMissedCard(rest, card, missedIds, random);
          missedIds.add(card.id);
        } else {
          queue = rest;
        }
      }

      expect(shown.slice(0, 4)).toEqual([1, 2, 3, 4]);
      // After a struggling card is shown again, at least 3 new cards come
      // before it reappears, for as long as new cards remain.
      for (const id of struggling) {
        const appearances = shown.flatMap((shownId, index) => (shownId === id ? [index] : []));
        for (let i = 1; i < appearances.length - 1; i++) {
          const between = shown.slice(appearances[i] + 1, appearances[i + 1]);
          expect(between.filter((shownId) => !struggling.has(shownId)).length).toBeGreaterThanOrEqual(
            MIN_MISSED_CARD_GAP,
          );
        }
      }
      // The 4 can't cycle on their own. The longest possible stretch is the
      // first 4 plus one: card 1 may return right after 2, 3 and 4, because
      // those were still new cards when card 1 was missed. From then on, new
      // cards come in between.
      let longestStruggleRun = 0;
      let currentRun = 0;
      for (const shownId of shown) {
        currentRun = struggling.has(shownId) ? currentRun + 1 : 0;
        longestStruggleRun = Math.max(longestStruggleRun, currentRun);
      }
      expect(longestStruggleRun).toBeLessThanOrEqual(struggling.size + 1);
    }
  });
});
