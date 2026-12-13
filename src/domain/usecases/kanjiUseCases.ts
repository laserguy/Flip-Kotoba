import type { KanjiRepository } from '../repositories/KanjiRepository';
import type { KanjiContent, KanjiInput } from '../entities/Kanji';
import { applySwipe } from '../srs';
import { toHiragana } from '../kana';
import { shuffleWithinBoxes, type RandomSource } from '../reviewQueue';

function cleanList(values: string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      cleaned.push(trimmed);
    }
  }
  return cleaned;
}

function normalize(input: KanjiContent): KanjiContent {
  const character = input.character.trim();
  // A kanji entry is exactly one character. Array.from walks code points (not
  // UTF-16 units), so a kanji outside the Basic Multilingual Plane still counts
  // as one — unlike spread, which some transpile targets lower to `split('')`.
  if (Array.from(character).length !== 1) {
    throw new Error('A kanji entry must be a single character.');
  }

  return {
    character,
    // Every reading is stored in hiragana, regardless of source — this is the
    // last checkpoint before persistence, in case a caller other than the scan
    // flow ever creates a kanji directly with katakana readings.
    onReadings: cleanList(input.onReadings.map(toHiragana)),
    kunReadings: cleanList(input.kunReadings.map(toHiragana)),
    meanings: cleanList(input.meanings),
    exampleWords: input.exampleWords
      .map((word) => ({ japanese: word.japanese.trim(), english: word.english.trim() }))
      .filter((word) => word.japanese && word.english),
  };
}

export function createKanjiUseCases(kanjiRepository: KanjiRepository, random: RandomSource = Math.random) {
  return {
    createKanji: async (input: KanjiInput) => kanjiRepository.create({ deckId: input.deckId, ...normalize(input) }),

    // Scans can misread a character, so every field is editable, the character
    // included. Review progress is kept.
    updateKanji: async (id: number, content: KanjiContent) => {
      const normalized = normalize(content);
      if (!(await kanjiRepository.findById(id))) throw new Error(`Kanji ${id} not found`);
      return kanjiRepository.update(id, normalized);
    },

    deleteKanji: (id: number) => kanjiRepository.delete(id),
    getKanjiById: (id: number) => kanjiRepository.findById(id),
    getDueKanji: async (deckId: number, now: Date = new Date()) => {
      const dueKanji = await kanjiRepository.getDue(deckId, now);
      return shuffleWithinBoxes(dueKanji, (kanji) => kanji.boxLevel, random);
    },

    recordKanjiSwipe: async (kanjiId: number, direction: 'right' | 'left', now: Date = new Date()) => {
      const current = await kanjiRepository.findById(kanjiId);
      if (!current) throw new Error(`Kanji ${kanjiId} not found`);

      const outcome = applySwipe(current, direction, now);
      const kanji = await kanjiRepository.updateReviewState(kanjiId, {
        boxLevel: outcome.boxLevel,
        rightStreak: outcome.rightStreak,
        nextDueAt: outcome.nextDueAt,
        lastReviewedAt: now,
      });

      // Kanji never graduate: a learned kanji stays in its deck at box 5.
      return { kanji };
    },
  };
}

export type KanjiUseCases = ReturnType<typeof createKanjiUseCases>;
