import { View, Text, TouchableOpacity, StyleSheet, Alert, Linking, Platform } from 'react-native';
import { Image } from 'expo-image';
import { Icon } from './Icon';
import { colors, spacing, fontSize, fonts, radii } from '../theme';
import type { Translations } from '../i18n';
import { AttachmentTooLarge, CameraPermissionDenied, pickReceipt, type ReceiptImage } from '../lib/expenses';

/**
 * Asks where the receipt comes from — camera, photo library or a PDF file —
 * and resolves with it (null when cancelled).
 */
export function chooseReceipt(t: Translations, title: string): Promise<ReceiptImage | null> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v: ReceiptImage | null) => { if (!done) { done = true; resolve(v); } };
    const pick = async (source: 'camera' | 'gallery' | 'pdf') => {
      // Open the camera only once the menu has fully closed: launching it while
      // the menu is still animating away can leave the camera screen stuck.
      await new Promise((r) => setTimeout(r, Platform.OS === 'ios' ? 400 : 150));
      try {
        finish(await pickReceipt(source));
      } catch (e) {
        if (e instanceof CameraPermissionDenied) {
          Alert.alert(title, t.cameraPermissionDenied, [
            { text: t.cancel, style: 'cancel' },
            { text: t.openSettings, onPress: () => Linking.openSettings() },
          ]);
        } else {
          Alert.alert(title, e instanceof AttachmentTooLarge ? t.attachmentTooLarge : t.attachmentFailed);
        }
        finish(null);
      }
    };
    Alert.alert(title, undefined, [
      { text: t.takePhoto, onPress: () => pick('camera') },
      { text: t.chooseFromGallery, onPress: () => pick('gallery') },
      { text: t.choosePdf, onPress: () => pick('pdf') },
      { text: t.cancel, style: 'cancel', onPress: () => finish(null) },
    ], { cancelable: true, onDismiss: () => finish(null) });
  });
}

/** Attach button, or a preview of the attached photo / PDF with Remove. */
export function ReceiptAttachment({ value, onChange, t }: {
  value: ReceiptImage | null;
  onChange: (v: ReceiptImage | null) => void;
  t: Translations;
}) {
  async function attach() {
    const file = await chooseReceipt(t, t.attachReceipt);
    if (file) onChange(file);
  }

  if (!value) {
    return (
      <TouchableOpacity style={styles.attach} onPress={attach}>
        <Icon name="attach-outline" size={18} color={colors.primary} />
        <Text style={styles.attachText}>{t.attachReceipt}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.row}>
      {value.kind === 'pdf' ? (
        <View style={[styles.thumb, styles.pdf]}>
          <Icon name="document-text-outline" size={28} color={colors.primary} />
          <Text style={styles.pdfLabel}>PDF</Text>
        </View>
      ) : (
        <Image source={{ uri: value.uri }} style={styles.thumb} contentFit="cover" />
      )}
      <View style={styles.body}>
        {value.name ? <Text style={styles.name} numberOfLines={2}>{value.name}</Text> : null}
        <TouchableOpacity onPress={() => onChange(null)} hitSlop={8}>
          <Text style={styles.remove}>{t.remove}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  attach: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2], padding: spacing[4],
    borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, borderRadius: radii.md,
  },
  attachText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[4] },
  thumb: { width: 72, height: 96, borderRadius: radii.sm, backgroundColor: colors.muted },
  pdf: { alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  pdfLabel: { fontFamily: fonts.sansMd, fontSize: fontSize.xs, color: colors.fgMuted },
  body: { flex: 1, gap: spacing[2] },
  name: { fontSize: fontSize.sm, color: colors.fg },
  remove: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.destructive },
});
