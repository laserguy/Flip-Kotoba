import { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { Kanji } from '../domain/entities/Kanji';
import { recordKanjiSwipe } from '../composition/container';
import { useTheme } from '../theme/useTheme';
import type { ThemeColors } from '../theme/tokens';
import SwipeDeck from './SwipeDeck';
import KanjiDetailBody from './KanjiDetailBody';

interface KanjiFlashcardsProps {
  initialKanji: Kanji[];
  onEdit: (kanji: Kanji) => void;
}

// Kanji never graduate, so unlike word flashcards there is no memorize prompt.
export default function KanjiFlashcards({ initialKanji, onEdit }: KanjiFlashcardsProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <SwipeDeck<Kanji>
      cards={initialKanji}
      emptyText="All caught up! No kanji due right now."
      remainingText={(count) => `${count} kanji left today`}
      onSwipe={async (kanji, direction) => {
        await recordKanjiSwipe(kanji.id, direction);
        return {};
      }}
      onEdit={onEdit}
      renderFront={(kanji) => <Text style={styles.character}>{kanji.character}</Text>}
      renderBack={(kanji) => <KanjiDetailBody kanji={kanji} />}
    />
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    character: { fontSize: 96, fontWeight: '700', color: colors.textPrimary },
  });
}
