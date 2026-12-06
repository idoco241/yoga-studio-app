import { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Alert, Switch } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { SubScreen, Icon, PillButton } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { fetchExpenseOptions, pickReceipt, type ExpenseOptions, type ReceiptImage } from '@/src/lib/expenses';
import { money, parseMonth, recordPayment } from '@/src/lib/instructorPay';

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Owner records a month's payment to an instructor; saved as an iCount expense. */
export default function RecordPaymentScreen() {
  const { id, month: monthParam, name, due } = useLocalSearchParams<{ id: string; month: string; name: string; due: string }>();
  const router = useRouter();
  const { t } = useLocale();
  const month = parseMonth(monthParam);

  const [options, setOptions] = useState<ExpenseOptions | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [amount, setAmount] = useState(due && Number(due) > 0 ? String(Number(due)) : '');
  const [typeId, setTypeId] = useState<number | null>(null);
  const [doctype, setDoctype] = useState<string | null>(null);
  const [docnum, setDocnum] = useState('');
  const [noVat, setNoVat] = useState(false);
  const [image, setImage] = useState<ReceiptImage | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchExpenseOptions()
      .then((o) => {
        setOptions(o);
        // Preselect an "instructors" expense type if the account has one
        const guess = o.types.find((ty) => /מדריכ|מורה|instructor|teacher/i.test(ty.name));
        if (guess) setTypeId(guess.id);
      })
      .catch(() => setLoadError(true));
  }, []);

  function chooseDoctype(d: string) {
    const next = doctype === d ? null : d;
    setDoctype(next);
    // A plain receipt comes from an exempt business: no VAT
    if (next) setNoVat(next === 'receipt');
  }

  function attach() {
    Alert.alert(t.attachReceipt, undefined, [
      { text: t.takePhoto, onPress: async () => { const img = await pickReceipt('camera'); if (img) setImage(img); } },
      { text: t.chooseFromGallery, onPress: async () => { const img = await pickReceipt('gallery'); if (img) setImage(img); } },
      { text: t.cancel, style: 'cancel' },
    ]);
  }

  async function save() {
    const n = Number(amount.replace(',', '.'));
    if (!(n > 0)) { setError(t.expenseNeedAmount); return; }
    if (typeId === null) { setError(t.expenseNeedType); return; }
    if (!doctype || !docnum.trim()) { setError(t.instructorDocNeeded); return; }
    setError(null);
    setSaving(true);
    try {
      await recordPayment({
        instructorId: id, month, amountPaid: n, expenseTypeId: typeId,
        doctype, docnum: docnum.trim(), noVat, image: image ?? undefined,
      });
      router.back();
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg === 'already_paid' ? t.alreadyPaid : t.expenseSaveFailed);
    } finally {
      setSaving(false);
    }
  }

  const monthLabel = month.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' });

  if (!options) {
    return (
      <SubScreen title={t.recordPayment}>
        {loadError
          ? <Text style={styles.errorText}>{t.expensesLoadFailed}</Text>
          : <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>}
      </SubScreen>
    );
  }

  return (
    <SubScreen title={t.recordPayment}>
      <Text style={styles.sub}>{name} · {monthLabel}</Text>
      {Number(due) > 0 && <Text style={styles.due}>{t.amountDue}: {money(Number(due))}</Text>}

      <Text style={styles.label}>{t.amountPaid}</Text>
      <TextInput
        style={styles.input}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0.00"
        placeholderTextColor={colors.fgMuted}
      />

      <Text style={styles.label}>{t.instructorDocument}</Text>
      <View style={styles.chips}>
        {options.doctypes
          .filter((d) => ['invoice', 'invrec', 'receipt'].includes(d.doctype))
          .map((d) => (
            <Chip key={d.doctype} label={d.title} active={doctype === d.doctype} onPress={() => chooseDoctype(d.doctype)} />
          ))}
      </View>
      <TextInput
        style={[styles.input, styles.gapTop]}
        value={docnum}
        onChangeText={setDocnum}
        placeholder={t.documentNumber}
        placeholderTextColor={colors.fgMuted}
      />
      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>{t.noVatOnExpense}</Text>
        <Switch value={noVat} onValueChange={setNoVat} trackColor={{ true: colors.primary }} />
      </View>

      <Text style={styles.label}>{t.expenseType}</Text>
      <View style={styles.chips}>
        {options.types.map((ty) => (
          <Chip key={ty.id} label={ty.name} active={typeId === ty.id} onPress={() => setTypeId(ty.id)} />
        ))}
      </View>
      {!options.types.some((ty) => /מדריכ|מורה|instructor|teacher/i.test(ty.name)) && (
        <Text style={styles.hint}>{t.addInstructorTypeHint}</Text>
      )}

      <Text style={styles.label}>{t.receiptPhoto}</Text>
      {image ? (
        <View style={styles.photoRow}>
          <Image source={{ uri: image.uri }} style={styles.photo} contentFit="cover" />
          <TouchableOpacity onPress={() => setImage(null)} hitSlop={8}>
            <Text style={styles.remove}>{t.remove}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={styles.attach} onPress={attach}>
          <Icon name="camera-outline" size={18} color={colors.primary} />
          <Text style={styles.attachText}>{t.attachReceipt}</Text>
        </TouchableOpacity>
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}
      <PillButton onPress={save} loading={saving} fullWidth style={styles.save}>{t.recordPayment}</PillButton>
      <Text style={styles.hint}>{t.recordPaymentHint}</Text>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  sub: { fontSize: fontSize.sm, color: colors.fgMuted, marginTop: -spacing[3] },
  due: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.fg, marginTop: spacing[2] },
  label: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.fg, marginBottom: spacing[2], marginTop: spacing[4] },
  input: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radii.md,
    padding: spacing[4], fontSize: fontSize.sm, color: colors.fg, fontFamily: fonts.sans,
  },
  gapTop: { marginTop: spacing[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: {
    paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radii.full,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: fontSize.sm, color: colors.fg, fontFamily: fonts.sans },
  chipTextActive: { color: colors.primaryFg },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing[3] },
  switchLabel: { fontSize: fontSize.sm, color: colors.fg, fontFamily: fonts.sans, flex: 1 },
  hint: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: spacing[2], lineHeight: 18 },
  attach: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2], padding: spacing[4],
    borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, borderRadius: radii.md,
  },
  attachText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[4] },
  photo: { width: 72, height: 96, borderRadius: radii.sm, backgroundColor: colors.muted },
  remove: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.destructive },
  errorText: { fontSize: fontSize.sm, color: colors.destructive, marginTop: spacing[4] },
  save: { marginTop: spacing[6] },
});
