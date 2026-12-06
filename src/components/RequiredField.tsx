import { View, Text, StyleSheet, type TextStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import type { Translations } from '@/src/i18n';

/** Form label; required fields get a red asterisk and turn red while missing. */
export function FieldLabel({ text, required, missing, style }: {
  text: string; required?: boolean; missing?: boolean; style?: TextStyle;
}) {
  return (
    <Text style={[styles.label, style, missing && styles.missing]}>
      {text}{required && <Text style={styles.star}> *</Text>}
    </Text>
  );
}

/** Red box naming the required fields still empty, plus the "* required" note. */
export function RequiredSummary({ missing, show, t }: { missing: string[]; show: boolean; t: Translations }) {
  return (
    <>
      {show && missing.length > 0 && (
        <View style={styles.box}>
          <Ionicons name="alert-circle" size={18} color={colors.destructive} />
          <Text style={styles.boxText}>{t.fillRequired(missing.join(', '))}</Text>
        </View>
      )}
      <Text style={styles.note}><Text style={styles.star}>*</Text> {t.requiredField}</Text>
    </>
  );
}

/** Red border for an input that is required and still empty. */
export const missingInput = { borderColor: colors.destructive };

const styles = StyleSheet.create({
  label: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.fg, marginBottom: spacing[2], marginTop: spacing[4] },
  missing: { color: colors.destructive },
  star: { color: colors.destructive },
  box: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2], marginTop: spacing[5],
    padding: spacing[3], borderRadius: radii.md, borderWidth: 1, borderColor: colors.destructive,
  },
  boxText: { flex: 1, fontSize: fontSize.sm, color: colors.destructive, lineHeight: 20 },
  note: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: spacing[4] },
});
