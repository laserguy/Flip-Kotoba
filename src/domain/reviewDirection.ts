import type { ReviewDirection, Word } from './entities/Word';
import { MEMORIZE_STREAK_THRESHOLD } from './constants';

export type DueCounts = Record<ReviewDirection, number>;

export function otherDirection(direction: ReviewDirection): ReviewDirection {
  return direction === 'jpToEn' ? 'enToJp' : 'jpToEn';
}

const REVIEW_DIRECTIONS: ReviewDirection[] = ['jpToEn', 'enToJp'];

// The directions in which a word has reached the memorize threshold. A word
// mastered in only one direction is paused there (see getDue), so the word list
// shows this to explain why the word no longer comes up in that direction.
export function masteredDirections(word: Pick<Word, ReviewDirection>): ReviewDirection[] {
  return REVIEW_DIRECTIONS.filter((direction) => word[direction].rightStreak >= MEMORIZE_STREAK_THRESHOLD);
}

export type EmptyQueueGuidance =
  | { kind: 'switchDirection'; direction: ReviewDirection; dueCount: number }
  | { kind: 'allCaughtUp' };

// What to tell the user once the current direction's review queue runs dry.
// The two directions are scheduled independently, so finishing one says
// nothing about the other — without this, "All caught up" reads as "done for
// the day" even while the other direction still has words waiting.
export function guidanceForEmptyQueue(current: ReviewDirection, dueCounts: DueCounts): EmptyQueueGuidance {
  const other = otherDirection(current);
  const dueCount = dueCounts[other];
  return dueCount > 0 ? { kind: 'switchDirection', direction: other, dueCount } : { kind: 'allCaughtUp' };
}
