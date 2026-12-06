import { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Switch, Alert } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  SubScreen, PillButton, ReceiptAttachment, FieldLabel, RequiredSummary, missingInput, chooseReceipt,
} from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { fetchExpenseOptions, scanReceipt, type ExpenseOptions, type ReceiptImage } from '@/src/lib/expenses';
import { money, parseMonth, recordPayment } from '@/src/lib/instructorPay';

const isInstructorType = (name: string) => /מדריכ|מורה|instructor|teacher/i.test(name);

/** Keeps the chosen type if it still exists, else preselects an "instructors" type. */
function keepOrGuessType(types: { id: number; name: string }[], cur: number | null): number | null {
  if (cur !== null && types.some((ty) => ty.id === cur)) return cur;
  return types.find((ty) => isInstructorType(ty.name))?.id ?? null;
}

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
  // A receipt read by iCount: its file is attached on save (instead of image)
  const [scanned, setScanned] = useState<{ fileId: number; uri: string; kind: string; read: boolean } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);   // Save pressed once: show what is missing

  // Reload on every visit so type changes (here or in iCount) show up
  const loadOptions = useCallback(() => {
    let cancelled = false;
    fetchExpenseOptions()
      .then((o) => {
        if (cancelled) return;
        setOptions(o);
        setTypeId((cur) => keepOrGuessType(o.types, cur));
      })
      .catch(() => { if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, [setTypeId]);
  useFocusEffect(loadOptions);

  function chooseDoctype(d: string) {
    const next = doctype === d ? null : d;
    setDoctype(next);
    // A plain receipt comes from an exempt business: no VAT
    if (next) setNoVat(next === 'receipt');
  }

  // The fields iCount requires to create the expense
  const n = Number(amount.replace(',', '.'));
  const missing = { amount: !(n > 0), doctype: !doctype, docnum: !docnum.trim(), type: typeId === null };
  const missingNames = [
    missing.amount && t.amountPaid,
    missing.doctype && t.instructorDocument,
    missing.docnum && t.documentNumber,
    missing.type && t.expenseType,
  ].filter(Boolean) as string[];
  const show = (k: keyof typeof missing) => tried && missing[k];

  const DOCTYPES = ['invoice', 'invrec', 'receipt'];

  // Reads the instructor's receipt with iCount and fills the form. Saves nothing.
  async function scan() {
    const file = await chooseReceipt(t, t.scanReceipt);
    if (!file) return;
    setScanning(true);
    try {
      const r = await scanReceipt(file);
      if (r.total) setAmount(String(r.total));
      if (r.doctype && DOCTYPES.includes(r.doctype)) chooseDoctype(r.doctype);
      if (r.docnum) setDocnum(r.docnum);
      setImage(null);
      setScanned({ fileId: r.fileId, uri: file.uri, kind: file.kind, read: r.read });
    } catch {
      Alert.alert(t.scanReceipt, t.expenseSaveFailed);
    } finally {
      setScanning(false);
    }
  }

  async function save() {
    setTried(true);
    if (missingNames.length > 0 || !doctype || typeId === null) { setError(null); return; }
    setError(null);
    setSaving(true);
    try {
      await recordPayment({
        instructorId: id, month, amountPaid: n, expenseTypeId: typeId,
        doctype, docnum: docnum.trim(), noVat,
        ...(scanned ? { fileId: scanned.fileId } : { image: image ?? undefined }),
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

      {scanned ? (
        <View style={styles.scanCard}>
          {scanned.kind === 'pdf' ? (
            <View style={[styles.scanThumb, styles.scanPdf]}>
              <Ionicons name="document-text-outline" size={28} color={colors.primary} />
            </View>
          ) : (
            <Image source={{ uri: scanned.uri }} style={styles.scanThumb} contentFit="cover" />
          )}
          <View style={styles.scanBody}>
            <Text style={styles.scanText}>{scanned.read ? t.scanReviewHint : t.scanUnreadHint}</Text>
            <TouchableOpacity onPress={() => setScanned(null)} hitSlop={8}>
              <Text style={styles.remove}>{t.remove}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <PillButton variant="outline" onPress={scan} loading={scanning} fullWidth style={styles.scanBtn}>
          {t.scanReceipt}
        </PillButton>
      )}

      <FieldLabel text={t.amountPaid} required missing={show('amount')} />
      <TextInput
        style={[styles.input, show('amount') && missingInput]}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0.00"
        placeholderTextColor={colors.fgMuted}
      />

      <FieldLabel text={t.instructorDocument} required missing={show('doctype')} />
      <View style={styles.chips}>
        {options.doctypes
          .filter((d) => ['invoice', 'invrec', 'receipt'].includes(d.doctype))
          .map((d) => (
            <Chip key={d.doctype} label={d.title} active={doctype === d.doctype} onPress={() => chooseDoctype(d.doctype)} />
          ))}
      </View>
      <FieldLabel text={t.documentNumber} required missing={show('docnum')} />
      <TextInput
        style={[styles.input, show('docnum') && missingInput]}
        value={docnum}
        onChangeText={setDocnum}
        placeholder={t.documentNumber}
        placeholderTextColor={colors.fgMuted}
      />
      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>{t.noVatOnExpense}</Text>
        <Switch value={noVat} onValueChange={setNoVat} trackColor={{ true: colors.primary }} />
      </View>

      <View style={styles.labelRow}>
        <FieldLabel text={t.expenseType} required missing={show('type')} style={styles.labelInRow} />
        <TouchableOpacity onPress={() => router.push('/expenses/types' as any)} hitSlop={8}>
          <Text style={styles.editLink}>{t.editPresets}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.chips}>
        {options.types.map((ty) => (
          <Chip key={ty.id} label={ty.name} active={typeId === ty.id} onPress={() => setTypeId(ty.id)} />
        ))}
      </View>
      {!options.types.some((ty) => isInstructorType(ty.name)) && (
        <Text style={styles.hint}>{t.addInstructorTypeHint}</Text>
      )}

      {!scanned && (
        <>
          <Text style={styles.label}>{t.receiptPhoto}</Text>
          <ReceiptAttachment value={image} onChange={setImage} t={t} />
        </>
      )}

      <RequiredSummary missing={missingNames} show={tried} t={t} />
      {error && <Text style={styles.errorText}>{error}</Text>}
      <PillButton onPress={save} loading={saving} fullWidth style={styles.save}>{t.recordPayment}</PillButton>
      <Text style={styles.hint}>{t.recordPaymentHint}</Text>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing[4], marginBottom: spacing[2] },
  labelInRow: { marginTop: 0, marginBottom: 0 },
  scanBtn: { marginTop: spacing[4] },
  scanCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[4], padding: spacing[3], marginTop: spacing[4],
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radii.md,
  },
  scanThumb: { width: 60, height: 80, borderRadius: radii.sm, backgroundColor: colors.muted },
  scanPdf: { alignItems: 'center', justifyContent: 'center' },
  scanBody: { flex: 1, gap: spacing[2] },
  scanText: { fontSize: fontSize.sm, color: colors.fg, lineHeight: 20 },
  editLink: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary },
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
