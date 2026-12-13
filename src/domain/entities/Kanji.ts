export interface KanjiExampleWord {
  japanese: string;
  english: string;
}

export interface Kanji {
  id: number;
  deckId: number;
  // Only set on kanji graduated before graduation was removed. Kept for now
  // because backups still carry it.
  originDeckId: number | null;
  character: string; // a single kanji, shown on its own on the flashcard front
  onReadings: string[]; // 音読み
  kunReadings: string[]; // 訓読み
  meanings: string[];
  exampleWords: KanjiExampleWord[]; // compound words containing the kanji, 0–2

  // --- SRS review state (same Leitner model as words) ---
  boxLevel: number;
  rightStreak: number;
  nextDueAt: Date;
  lastReviewedAt: Date | null;
  createdAt: Date;
}

// Everything about a kanji that the user can edit, without its deck or review progress.
export interface KanjiContent {
  character: string;
  onReadings: string[];
  kunReadings: string[];
  meanings: string[];
  exampleWords: KanjiExampleWord[];
}

export interface KanjiInput extends KanjiContent {
  deckId: number;
}
