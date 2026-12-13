import { createKanjiUseCases } from './kanjiUseCases';
import { createFakeKanjiRepository } from '../testing/fakes';
import { MEMORIZE_STREAK_THRESHOLD } from '../constants';
import type { RandomSource } from '../reviewQueue';

// A fixed random source keeps the shuffled due order the same on every run.
function setup(random: RandomSource = () => 0.5) {
  const kanjiRepository = createFakeKanjiRepository();
  return { ...createKanjiUseCases(kanjiRepository, random), kanjiRepository };
}

const baseInput = {
  deckId: 1,
  character: '水',
  onReadings: ['スイ'],
  kunReadings: ['みず'],
  meanings: ['water'],
  exampleWords: [{ japanese: '水曜日', english: 'Wednesday' }],
};

describe('kanjiUseCases.createKanji', () => {
  it('trims and de-duplicates readings, meanings and example words', async () => {
    const { createKanji } = setup();
    const kanji = await createKanji({
      ...baseInput,
      onReadings: ['  スイ  ', 'スイ', ''],
      kunReadings: ['みず', '  '],
      meanings: ['  water  ', 'water', 'flood'],
      exampleWords: [
        { japanese: '  水曜日  ', english: '  Wednesday  ' },
        { japanese: '海水', english: '' },
      ],
    });

    expect(kanji.onReadings).toEqual(['すい']);
    expect(kanji.kunReadings).toEqual(['みず']);
    expect(kanji.meanings).toEqual(['water', 'flood']);
    expect(kanji.exampleWords).toEqual([{ japanese: '水曜日', english: 'Wednesday' }]);
  });

  it('converts katakana readings to hiragana', async () => {
    const { createKanji } = setup();
    const kanji = await createKanji({ ...baseInput, onReadings: ['スイ'], kunReadings: ['ミズ'] });

    expect(kanji.onReadings).toEqual(['すい']);
    expect(kanji.kunReadings).toEqual(['みず']);
  });

  it('rejects an entry that is not exactly one character', async () => {
    const { createKanji } = setup();
    await expect(createKanji({ ...baseInput, character: '水曜' })).rejects.toThrow('single character');
    await expect(createKanji({ ...baseInput, character: '  ' })).rejects.toThrow('single character');
  });

  it('accepts a kanji outside the Basic Multilingual Plane as one character', async () => {
    const { createKanji } = setup();
    const kanji = await createKanji({ ...baseInput, character: '𠮟' }); // U+20B9F, a surrogate pair
    expect(kanji.character).toBe('𠮟');
  });
});

describe('kanjiUseCases.recordKanjiSwipe', () => {
  it('advances the box and streak on a right swipe', async () => {
    const { createKanji, recordKanjiSwipe } = setup();
    const kanji = await createKanji(baseInput);

    const { kanji: updated } = await recordKanjiSwipe(kanji.id, 'right', new Date('2026-01-01'));

    expect(updated.boxLevel).toBe(2);
    expect(updated.rightStreak).toBe(1);
  });

  it('never reports graduation, however long the streak', async () => {
    const { createKanji, recordKanjiSwipe } = setup();
    const kanji = await createKanji(baseInput);

    for (let i = 0; i < MEMORIZE_STREAK_THRESHOLD * 2; i++) {
      const result = await recordKanjiSwipe(kanji.id, 'right', new Date('2026-01-01'));
      expect(result).not.toHaveProperty('readyToMemorize');
    }
  });

  it('resets the box and streak on a left swipe', async () => {
    const { createKanji, recordKanjiSwipe } = setup();
    const kanji = await createKanji(baseInput);
    await recordKanjiSwipe(kanji.id, 'right', new Date('2026-01-01'));

    const { kanji: updated } = await recordKanjiSwipe(kanji.id, 'left', new Date('2026-01-01'));

    expect(updated.boxLevel).toBe(1);
    expect(updated.rightStreak).toBe(0);
  });

  it('throws when the kanji does not exist', async () => {
    const { recordKanjiSwipe } = setup();
    await expect(recordKanjiSwipe(999, 'right')).rejects.toThrow('Kanji 999 not found');
  });
});

describe('kanjiUseCases.getDueKanji', () => {
  async function createKanjiInBoxes(useCases: ReturnType<typeof setup>, boxLevels: number[]) {
    const characters = ['一', '二', '三', '四', '五', '六'];
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    for (const [index, boxLevel] of boxLevels.entries()) {
      const kanji = await useCases.createKanji({ ...baseInput, character: characters[index] });
      await useCases.kanjiRepository.updateReviewState(kanji.id, {
        boxLevel,
        rightStreak: 0,
        nextDueAt: yesterday,
        lastReviewedAt: yesterday,
      });
    }
  }

  it('orders due kanji by box, weakest first', async () => {
    const useCases = setup();
    await createKanjiInBoxes(useCases, [2, 1, 3, 1, 2]);

    const due = await useCases.getDueKanji(1, new Date());

    expect(due.map((kanji) => kanji.boxLevel)).toEqual([1, 1, 2, 2, 3]);
  });

  it('shuffles the order within a box', async () => {
    const orders = new Set<string>();
    for (const fixedValue of [0, 0.3, 0.6, 0.99]) {
      const useCases = setup(() => fixedValue);
      await createKanjiInBoxes(useCases, [1, 1, 1, 1, 1]);
      const due = await useCases.getDueKanji(1, new Date());
      orders.add(due.map((kanji) => kanji.character).join(''));
    }
    expect(orders.size).toBeGreaterThan(1);
  });
});

describe('kanjiUseCases.updateKanji', () => {
  async function createReviewedKanji(useCases: ReturnType<typeof setup>) {
    const kanji = await useCases.createKanji(baseInput);
    const reviewedAt = new Date('2026-01-01');
    await useCases.kanjiRepository.updateReviewState(kanji.id, {
      boxLevel: 4,
      rightStreak: 3,
      nextDueAt: new Date('2026-01-08'),
      lastReviewedAt: reviewedAt,
    });
    return kanji;
  }

  it('replaces every field, the character included', async () => {
    const useCases = setup();
    const kanji = await createReviewedKanji(useCases);

    const updated = await useCases.updateKanji(kanji.id, {
      character: '氷',
      onReadings: ['ヒョウ'],
      kunReadings: ['こおり'],
      meanings: ['ice'],
      exampleWords: [{ japanese: '氷山', english: 'iceberg' }],
    });

    expect(updated.character).toBe('氷');
    expect(updated.onReadings).toEqual(['ひょう']);
    expect(updated.kunReadings).toEqual(['こおり']);
    expect(updated.meanings).toEqual(['ice']);
    expect(updated.exampleWords).toEqual([{ japanese: '氷山', english: 'iceberg' }]);
  });

  it('normalizes the edit the same way as creating', async () => {
    const useCases = setup();
    const kanji = await createReviewedKanji(useCases);

    const updated = await useCases.updateKanji(kanji.id, {
      character: '  水  ',
      onReadings: ['スイ', ' スイ '],
      kunReadings: ['', 'みず'],
      meanings: [' water ', 'water'],
      exampleWords: [{ japanese: ' 水曜日 ', english: ' Wednesday ' }, { japanese: '', english: 'nothing' }],
    });

    expect(updated.character).toBe('水');
    expect(updated.onReadings).toEqual(['すい']);
    expect(updated.kunReadings).toEqual(['みず']);
    expect(updated.meanings).toEqual(['water']);
    expect(updated.exampleWords).toEqual([{ japanese: '水曜日', english: 'Wednesday' }]);
  });

  it('keeps the deck and review progress', async () => {
    const useCases = setup();
    const kanji = await createReviewedKanji(useCases);

    const updated = await useCases.updateKanji(kanji.id, { ...baseInput, character: '氷' });

    expect(updated.deckId).toBe(baseInput.deckId);
    expect(updated.boxLevel).toBe(4);
    expect(updated.rightStreak).toBe(3);
    expect(updated.nextDueAt).toEqual(new Date('2026-01-08'));
    expect(updated.lastReviewedAt).toEqual(new Date('2026-01-01'));
  });

  it('rejects more than one character and leaves the kanji unchanged', async () => {
    const useCases = setup();
    const kanji = await createReviewedKanji(useCases);

    await expect(useCases.updateKanji(kanji.id, { ...baseInput, character: '水曜' })).rejects.toThrow(
      'A kanji entry must be a single character.',
    );
    expect((await useCases.getKanjiById(kanji.id))?.character).toBe('水');
  });

  it('throws when the kanji does not exist', async () => {
    const { updateKanji } = setup();
    await expect(updateKanji(999, baseInput)).rejects.toThrow('Kanji 999 not found');
  });
});
