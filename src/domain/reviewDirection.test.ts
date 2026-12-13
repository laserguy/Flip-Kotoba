import { guidanceForEmptyQueue, masteredDirections, otherDirection } from './reviewDirection';
import { MEMORIZE_STREAK_THRESHOLD } from './constants';

function wordWithStreaks(jpToEnStreak: number, enToJpStreak: number) {
  const state = (rightStreak: number) => ({ boxLevel: 1, rightStreak, nextDueAt: new Date(), lastReviewedAt: null });
  return { jpToEn: state(jpToEnStreak), enToJp: state(enToJpStreak) };
}

describe('otherDirection', () => {
  it('flips between the two review directions', () => {
    expect(otherDirection('jpToEn')).toBe('enToJp');
    expect(otherDirection('enToJp')).toBe('jpToEn');
  });
});

describe('guidanceForEmptyQueue', () => {
  it('points JP→EN reviewers at EN→JP when words are still due there', () => {
    expect(guidanceForEmptyQueue('jpToEn', { jpToEn: 0, enToJp: 12 })).toEqual({
      kind: 'switchDirection',
      direction: 'enToJp',
      dueCount: 12,
    });
  });

  it('points EN→JP reviewers at JP→EN when words are still due there', () => {
    expect(guidanceForEmptyQueue('enToJp', { jpToEn: 3, enToJp: 0 })).toEqual({
      kind: 'switchDirection',
      direction: 'jpToEn',
      dueCount: 3,
    });
  });

  it('reports a single remaining word in the other direction', () => {
    expect(guidanceForEmptyQueue('jpToEn', { jpToEn: 0, enToJp: 1 })).toEqual({
      kind: 'switchDirection',
      direction: 'enToJp',
      dueCount: 1,
    });
  });

  it('reports all caught up when neither direction has anything due', () => {
    expect(guidanceForEmptyQueue('jpToEn', { jpToEn: 0, enToJp: 0 })).toEqual({ kind: 'allCaughtUp' });
    expect(guidanceForEmptyQueue('enToJp', { jpToEn: 0, enToJp: 0 })).toEqual({ kind: 'allCaughtUp' });
  });
});

describe('masteredDirections', () => {
  it('returns nothing while both directions are below the threshold', () => {
    expect(masteredDirections(wordWithStreaks(MEMORIZE_STREAK_THRESHOLD - 1, 0))).toEqual([]);
  });

  it('returns the one direction at the threshold', () => {
    expect(masteredDirections(wordWithStreaks(MEMORIZE_STREAK_THRESHOLD, 2))).toEqual(['jpToEn']);
    expect(masteredDirections(wordWithStreaks(1, MEMORIZE_STREAK_THRESHOLD))).toEqual(['enToJp']);
  });

  it('returns both directions when both are at the threshold', () => {
    expect(masteredDirections(wordWithStreaks(MEMORIZE_STREAK_THRESHOLD, MEMORIZE_STREAK_THRESHOLD))).toEqual([
      'jpToEn',
      'enToJp',
    ]);
  });

  // Streaks stored under the old threshold of 10 can sit above the current one.
  it('counts a streak above the threshold as mastered', () => {
    expect(masteredDirections(wordWithStreaks(7, 3))).toEqual(['jpToEn']);
  });
});
