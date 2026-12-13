import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';
import { getKanjiById, updateKanji } from '../composition/container';
import type { KanjiExampleWord } from '../domain/entities/Kanji';
import { useTheme } from '../theme/useTheme';
import type { ThemeColors } from '../theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'KanjiForm'>;

const EXAMPLE_WORD_SLOTS = 2;
const EMPTY_EXAMPLE_WORD: KanjiExampleWord = { japanese: '', english: '' };

// Lists are edited as one line of text. Both the Latin comma and the Japanese
// 、 separate items, since readings are usually typed with a Japanese keyboard.
function splitList(text: string): string[] {
  return text.split(/[,、，]/);
}

function joinList(items: string[]): string {
  return items.join(', ');
}

function toExampleWordSlots(exampleWords: KanjiExampleWord[]): KanjiExampleWord[] {
  return Array.from({ length: EXAMPLE_WORD_SLOTS }, (_, index) => exampleWords[index] ?? EMPTY_EXAMPLE_WORD);
}

function isHalfFilled(word: KanjiExampleWord): boolean {
  return (word.japanese.trim().length > 0) !== (word.english.trim().length > 0);
}

export default function KanjiFormScreen({ route, navigation }: Props) {
  const { kanjiId } = route.params;
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [character, setCharacter] = useState('');
  const [onReadings, setOnReadings] = useState('');
  const [kunReadings, setKunReadings] = useState('');
  const [meanings, setMeanings] = useState('');
  const [exampleWords, setExampleWords] = useState<KanjiExampleWord[]>(toExampleWordSlots([]));
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getKanjiById(kanjiId).then((existing) => {
      if (existing) {
        setCharacter(existing.character);
        setOnReadings(joinList(existing.onReadings));
        setKunReadings(joinList(existing.kunReadings));
        setMeanings(joinList(existing.meanings));
        setExampleWords(toExampleWordSlots(existing.exampleWords));
      }
      setLoaded(true);
    });
  }, [kanjiId]);

  const updateExampleWord = (slot: number, field: keyof KanjiExampleWord, value: string) => {
    setExampleWords((previous) => previous.map((word, index) => (index === slot ? { ...word, [field]: value } : word)));
  };

  const examplesComplete = !exampleWords.some(isHalfFilled);
  const canSave = loaded && !saving && character.trim().length > 0 && examplesComplete;

  const onSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await updateKanji(kanjiId, {
        character,
        onReadings: splitList(onReadings),
        kunReadings: splitList(kunReadings),
        meanings: splitList(meanings),
        exampleWords,
      });
      navigation.goBack();
    } catch (error) {
      Alert.alert("Couldn't save", error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAwareScrollView
      style={styles.flex}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      bottomOffset={16}
    >
      <Text style={styles.label}>Kanji *</Text>
      <TextInput
        style={[styles.input, styles.characterInput]}
        value={character}
        onChangeText={setCharacter}
        placeholder="e.g. 水"
        placeholderTextColor={colors.textMuted}
      />

      <Text style={styles.label}>On readings</Text>
      <TextInput
        style={styles.input}
        value={onReadings}
        onChangeText={setOnReadings}
        placeholder="e.g. すい"
        placeholderTextColor={colors.textMuted}
      />

      <Text style={styles.label}>Kun readings</Text>
      <TextInput
        style={styles.input}
        value={kunReadings}
        onChangeText={setKunReadings}
        placeholder="e.g. みず"
        placeholderTextColor={colors.textMuted}
      />

      <Text style={styles.label}>Meanings</Text>
      <TextInput
        style={styles.input}
        value={meanings}
        onChangeText={setMeanings}
        placeholder="e.g. water"
        placeholderTextColor={colors.textMuted}
      />
      <Text style={styles.hint}>Separate several readings or meanings with commas.</Text>

      {exampleWords.map((word, slot) => (
        <View key={slot}>
          <Text style={styles.label}>Example word {slot + 1} (optional)</Text>
          <TextInput
            style={styles.input}
            value={word.japanese}
            onChangeText={(value) => updateExampleWord(slot, 'japanese', value)}
            placeholder="e.g. 水曜日"
            placeholderTextColor={colors.textMuted}
          />
          <TextInput
            style={[styles.input, styles.stackedInput]}
            value={word.english}
            onChangeText={(value) => updateExampleWord(slot, 'english', value)}
            placeholder="e.g. Wednesday"
            placeholderTextColor={colors.textMuted}
          />
          {isHalfFilled(word) && (
            <Text style={styles.errorText}>Fill in both the Japanese and the English, or leave both empty.</Text>
          )}
        </View>
      ))}

      <Pressable style={[styles.saveButton, !canSave && styles.saveButtonDisabled]} onPress={onSave} disabled={!canSave}>
        <Text style={styles.saveButtonText}>{saving ? 'Saving…' : 'Save Changes'}</Text>
      </Pressable>
    </KeyboardAwareScrollView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.background },
    container: { padding: 16, paddingBottom: 40 },
    label: { fontSize: 14, fontWeight: '600', color: colors.textSecondary, marginBottom: 6, marginTop: 12 },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 16,
      color: colors.textPrimary,
      backgroundColor: colors.surface,
    },
    characterInput: { fontSize: 28, textAlign: 'center' },
    stackedInput: { marginTop: 8 },
    hint: { fontSize: 12, color: colors.textMuted, marginTop: 6 },
    errorText: { color: colors.danger, fontSize: 13, marginTop: 6 },
    saveButton: {
      marginTop: 28,
      backgroundColor: colors.accent,
      borderRadius: 8,
      paddingVertical: 14,
      alignItems: 'center',
    },
    saveButtonDisabled: { backgroundColor: colors.accentDisabled },
    saveButtonText: { color: colors.textOnAccent, fontSize: 16, fontWeight: '600' },
  });
}
