import { and, asc, eq, lte } from 'drizzle-orm';
import { db } from '../db/client';
import { kanji, type KanjiRow } from '../db/schema';
import type { Kanji, KanjiContent, KanjiInput } from '../../domain/entities/Kanji';
import type { KanjiRepository } from '../../domain/repositories/KanjiRepository';
import type { ReviewState } from '../../domain/repositories/WordRepository';

function toDomain(row: KanjiRow): Kanji {
  return {
    id: row.id,
    deckId: row.deckId,
    originDeckId: row.originDeckId,
    character: row.character,
    onReadings: row.onReadings,
    kunReadings: row.kunReadings,
    meanings: row.meanings,
    exampleWords: row.exampleWords,
    boxLevel: row.boxLevel,
    rightStreak: row.rightStreak,
    nextDueAt: row.nextDueAt,
    lastReviewedAt: row.lastReviewedAt,
    createdAt: row.createdAt,
  };
}

export class DrizzleKanjiRepository implements KanjiRepository {
  async create(input: KanjiInput): Promise<Kanji> {
    const [row] = await db
      .insert(kanji)
      .values({
        deckId: input.deckId,
        character: input.character,
        onReadings: input.onReadings,
        kunReadings: input.kunReadings,
        meanings: input.meanings,
        exampleWords: input.exampleWords,
      })
      .returning();
    return toDomain(row);
  }

  async delete(id: number): Promise<void> {
    await db.delete(kanji).where(eq(kanji.id, id));
  }

  async findById(id: number): Promise<Kanji | null> {
    const [row] = await db.select().from(kanji).where(eq(kanji.id, id)).limit(1);
    return row ? toDomain(row) : null;
  }

  async getDue(deckId: number, now: Date): Promise<Kanji[]> {
    const rows = await db
      .select()
      .from(kanji)
      .where(and(eq(kanji.deckId, deckId), lte(kanji.nextDueAt, now)))
      .orderBy(asc(kanji.boxLevel), asc(kanji.nextDueAt));
    return rows.map(toDomain);
  }

  async updateReviewState(id: number, state: ReviewState): Promise<Kanji> {
    const [row] = await db.update(kanji).set(state).where(eq(kanji.id, id)).returning();
    return toDomain(row);
  }

  async update(id: number, content: KanjiContent): Promise<Kanji> {
    const [row] = await db
      .update(kanji)
      .set({
        character: content.character,
        onReadings: content.onReadings,
        kunReadings: content.kunReadings,
        meanings: content.meanings,
        exampleWords: content.exampleWords,
      })
      .where(eq(kanji.id, id))
      .returning();
    return toDomain(row);
  }
}
