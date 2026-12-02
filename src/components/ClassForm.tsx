import { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ActivityIndicator, StyleSheet, Platform, Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { KEYBOARD_OFFSET } from '../lib/keyboard';
import { PillButton } from './PillButton';
import { Icon } from './Icon';
import { colors, spacing, fontSize, fonts, radii } from '../theme';
import { useLocale } from '../i18n';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { useClassPresets } from '../hooks/useClassPresets';
import { PRESET_IMAGES, DEFAULT_CLASS_IMAGE, classImageSource, isPresetImage, uploadClassImage } from '../lib/classImages';

/** Defaults for a new class */
const DEFAULT_DURATION_MIN = 90;
const DEFAULT_CAPACITY = 10;
const DEFAULT_TITLE = 'Yoga';
const DEFAULT_CATEGORY = 'Group Yoga';
/** Private lessons are shorter: picking a category with "private" in its name sets 60 minutes. */
const PRIVATE_DURATION_MIN = 60;
const isPrivate = (category: string) => /private/i.test(category);

/**
 * iOS draws the picker inside the form. Put it on a dark panel with white
 * numbers so it stays readable whatever the phone's light/dark setting.
 * Android opens a system dialog instead, so it needs no panel.
 */
const IOS_PICKER_THEME = Platform.OS === 'ios'
  ? { themeVariant: 'dark' as const, textColor: '#FFFFFF', accentColor: colors.gold }
  : {};

function PickerPanel({ children }: { children: React.ReactNode }) {
  if (Platform.OS !== 'ios') return <>{children}</>;
  return <View style={styles.pickerPanel}>{children}</View>;
}

/** Field label with a small link on the other side (e.g. "Edit lists"). */
function LabelRow({ label, action, onAction }: { label: string; action: string; onAction: () => void }) {
  return (
    <View style={styles.labelRow}>
      <Text style={[styles.label, styles.labelInRow]}>{label}</Text>
      <TouchableOpacity onPress={onAction} hitSlop={8}>
        <Text style={styles.labelAction}>{action}</Text>
      </TouchableOpacity>
    </View>
  );
}

interface StaffProfile {
  id: string;
  displayName: string;
}

export interface ClassFormValues {
  title: string;
  category: string;
  scheduledAt: Date;
  durationMinutes: number;
  maxCapacity: number;
  instructorId: string;
  /** 'preset:N', an uploaded photo's URL, or null */
  imageUrl: string | null;
}

/**
 * Shared by Add Class and Edit Class. `onSubmit` returns an error message or null.
 * `headerRight` sits opposite the Back button (Edit Class puts its delete button there).
 */
export function ClassForm({ pageTitle, submitLabel, initial, onSubmit, headerRight }: {
  pageTitle: string;
  submitLabel: string;
  initial?: Partial<ClassFormValues>;
  onSubmit: (values: ClassFormValues) => Promise<string | null>;
  headerRight?: React.ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useLocale();
  const { profile } = useAuth();

  const [title, setTitle] = useState(initial?.title ?? DEFAULT_TITLE);
  const [category, setCategory] = useState<string>(initial?.category ?? '');
  const { categories, titles } = useClassPresets();

  // A new class starts in Group Yoga (or the first category if it was renamed) once the presets load
  const defaultCategory = categories.find((c) => c.name === DEFAULT_CATEGORY)?.name ?? categories[0]?.name ?? '';
  const effectiveCategory = category || defaultCategory;
  // Keep an edited class's category selectable even if its preset was deleted
  const categoryOptions = categories.map((c) => c.name);
  if (effectiveCategory && !categoryOptions.includes(effectiveCategory)) categoryOptions.push(effectiveCategory);
  // The custom-name box shows the title only when it isn't one of the presets
  const titleIsPreset = titles.some((p) => p.name === title);
  const [scheduledAt, setScheduledAt] = useState(() => {
    if (initial?.scheduledAt) return initial.scheduledAt;
    const d = new Date();
    d.setHours(d.getHours() + 1, 0, 0, 0);
    return d;
  });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [duration, setDuration] = useState(String(initial?.durationMinutes ?? DEFAULT_DURATION_MIN));
  const [capacity, setCapacity] = useState(String(initial?.maxCapacity ?? DEFAULT_CAPACITY));
  const [saving, setSaving] = useState(false);

  // Picture: a preset, an already-uploaded URL, or a photo just picked from the phone
  // (uploaded when the class is saved)
  const [image, setImage] = useState<string | null>(
    initial ? (initial.imageUrl ?? null) : DEFAULT_CLASS_IMAGE
  );
  const [picked, setPicked] = useState<{ uri: string; mimeType?: string | null } | null>(null);
  // The photo tile shown next to the presets: the one just picked, or the class's uploaded one
  const ownPhotoUri = picked?.uri ?? (image && !isPresetImage(image) ? image : null);
  const previewSource = picked ? { uri: picked.uri } : classImageSource(image);

  async function pickFromGallery() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 10],
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setPicked({ uri: asset.uri, mimeType: asset.mimeType });
  }

  function choosePreset(key: string) {
    setPicked(null);
    setImage(key);
  }

  const [staffList, setStaffList] = useState<StaffProfile[]>([]);
  const [instructorId, setInstructorId] = useState<string | null>(initial?.instructorId ?? null);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('id, display_name')
      .in('role', ['owner', 'instructor'])
      .then(({ data }) => {
        if (!data) return;
        const list: StaffProfile[] = data.map((r: any) => ({
          id: r.id,
          displayName: r.display_name || 'Unnamed',
        }));
        setStaffList(list);
        // New class: default to the logged-in staff member
        setInstructorId((current) => {
          if (current) return current;
          if (profile && list.some((s) => s.id === profile.id)) return profile.id;
          return list[0]?.id ?? null;
        });
      });
  }, [profile]);

  // Tapping a date/time field opens its picker; tapping it again closes it.
  // Only one picker is open at a time.
  function toggleDatePicker() {
    setShowTimePicker(false);
    setShowDatePicker((open) => !open);
  }
  function toggleTimePicker() {
    setShowDatePicker(false);
    setShowTimePicker((open) => !open);
  }

  function chooseCategory(name: string) {
    setCategory(name);
    // Private lesson → 60 min; back to another category → the normal 90 min,
    // unless the duration was changed by hand in the meantime
    if (isPrivate(name)) {
      setDuration(String(PRIVATE_DURATION_MIN));
    } else if (duration === String(PRIVATE_DURATION_MIN) && isPrivate(effectiveCategory)) {
      setDuration(String(DEFAULT_DURATION_MIN));
    }
  }

  const openPresets = () => router.push('/presets' as any);

  const topPad = insets.top + spacing[4];
  const bottomPad = (Platform.OS === 'android' ? insets.bottom : 0) + spacing[6];

  async function handleSave() {
    if (!title.trim()) { Alert.alert('Missing field', 'Please enter a class title.'); return; }
    if (!effectiveCategory) { Alert.alert('Missing field', 'Please choose a category.'); return; }
    if (!instructorId) { Alert.alert('Missing field', 'Please select an instructor.'); return; }
    setSaving(true);
    let imageUrl = image;
    if (picked) {
      try {
        imageUrl = await uploadClassImage(picked.uri, picked.mimeType);
      } catch (e: any) {
        setSaving(false);
        Alert.alert('Error', `${t.imageUploadFailed}
${e?.message ?? ''}`);
        return;
      }
      // Saved now: keep the uploaded URL so a failed save doesn't upload it again
      setPicked(null);
      setImage(imageUrl);
    }
    const error = await onSubmit({
      title: title.trim(),
      category: effectiveCategory,
      scheduledAt,
      durationMinutes: parseInt(duration, 10) || DEFAULT_DURATION_MIN,
      maxCapacity: parseInt(capacity, 10) || DEFAULT_CAPACITY,
      instructorId,
      imageUrl,
    });
    setSaving(false);
    if (error) { Alert.alert('Error', error); return; }
    router.back();
  }

  return (
    <KeyboardAwareScrollView
      style={styles.scroll}
      contentContainerStyle={{ paddingBottom: bottomPad }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      bottomOffset={KEYBOARD_OFFSET}
    >
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity style={styles.back} onPress={() => router.back()}>
          <Icon name="chevron-left" size={22} color={colors.fg} />
          <Text style={styles.backLabel}>Back</Text>
        </TouchableOpacity>
        {headerRight}
      </View>

      <View style={styles.body}>
        <Text style={styles.pageTitle}>{pageTitle}</Text>

        {/* Instructor */}
        <Text style={styles.label}>Instructor</Text>
        {staffList.length === 0 ? (
          <ActivityIndicator color={colors.primary} style={{ alignSelf: 'flex-start' }} />
        ) : (
          <View style={styles.pillRow}>
            {staffList.map((s) => {
              const active = instructorId === s.id;
              return (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.pill, active && styles.pillActive]}
                  onPress={() => setInstructorId(s.id)}
                >
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>
                    {s.displayName}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Lesson name: pick a preset or type a custom one */}
        <LabelRow label={t.classTitleLabel} action={t.editPresets} onAction={openPresets} />
        {titles.length > 0 && (
          <View style={[styles.pillRow, styles.pillRowSpaced]}>
            {titles.map((p) => {
              const active = title === p.name;
              return (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.pill, active && styles.pillActive]}
                  onPress={() => setTitle(p.name)}
                >
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>{p.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        <TextInput
          style={styles.input}
          value={titleIsPreset ? '' : title}
          onChangeText={setTitle}
          placeholder={t.customName}
          placeholderTextColor={colors.fgMuted}
          returnKeyType="done"
        />

        {/* Category */}
        <LabelRow label={t.categoryLabel} action={t.editPresets} onAction={openPresets} />
        <View style={styles.pillRow}>
          {categoryOptions.map((name) => {
            const active = effectiveCategory === name;
            return (
              <TouchableOpacity
                key={name}
                style={[styles.pill, active && styles.pillActive]}
                onPress={() => chooseCategory(name)}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>{name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Picture shown to clients on the class page and in the Classes list */}
        <Text style={styles.label}>{t.imageLabel}</Text>
        <View style={styles.preview}>
          {previewSource
            ? <Image source={previewSource} style={styles.previewImage} contentFit="cover" transition={150} />
            : <Icon name="image-outline" size={28} color={colors.fgMuted} />}
        </View>
        <View style={styles.imageRow}>
          {PRESET_IMAGES.map((p) => {
            const active = !picked && image === p.key;
            return (
              <TouchableOpacity
                key={p.key}
                style={[styles.imageTile, active && styles.imageTileActive]}
                onPress={() => choosePreset(p.key)}
              >
                <Image source={p.source} style={styles.imageTileImg} contentFit="cover" />
              </TouchableOpacity>
            );
          })}
          {ownPhotoUri && (
            <TouchableOpacity
              style={[styles.imageTile, styles.imageTileActive]}
              onPress={pickFromGallery}
            >
              <Image source={{ uri: ownPhotoUri }} style={styles.imageTileImg} contentFit="cover" />
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[styles.imageTile, styles.galleryTile]} onPress={pickFromGallery}>
            <Icon name="images-outline" size={18} color={colors.primary} />
            <Text style={styles.galleryText}>{t.fromGallery}</Text>
          </TouchableOpacity>
        </View>

        {/* Date */}
        <Text style={styles.label}>Date</Text>
        <TouchableOpacity style={[styles.input, showDatePicker && styles.inputOpen]} onPress={toggleDatePicker}>
          <Text style={styles.inputText}>
            {scheduledAt.toLocaleDateString('he-IL', { weekday: 'long', month: 'long', day: 'numeric' })}
          </Text>
        </TouchableOpacity>
        {showDatePicker && (
          <PickerPanel>
            <DateTimePicker
              value={scheduledAt}
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              minimumDate={new Date()}
              {...IOS_PICKER_THEME}
              onChange={(_, date) => {
                // Android shows a dialog that closes itself; iOS stays open until the field is tapped again
                if (Platform.OS !== 'ios') setShowDatePicker(false);
                if (date) {
                  const next = new Date(scheduledAt);
                  next.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
                  setScheduledAt(next);
                }
              }}
            />
          </PickerPanel>
        )}

        {/* Time */}
        <Text style={styles.label}>Time</Text>
        <TouchableOpacity style={[styles.input, showTimePicker && styles.inputOpen]} onPress={toggleTimePicker}>
          <Text style={styles.inputText}>
            {scheduledAt.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', hour12: false })}
          </Text>
        </TouchableOpacity>
        {showTimePicker && (
          <PickerPanel>
            <DateTimePicker
              value={scheduledAt}
              mode="time"
              is24Hour
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              {...IOS_PICKER_THEME}
              onChange={(_, date) => {
                if (Platform.OS !== 'ios') setShowTimePicker(false);
                if (date) {
                  const next = new Date(scheduledAt);
                  next.setHours(date.getHours(), date.getMinutes());
                  setScheduledAt(next);
                }
              }}
            />
          </PickerPanel>
        )}

        {/* Duration */}
        <Text style={styles.label}>{t.durationLabel}</Text>
        <TextInput
          style={styles.input}
          value={duration}
          onChangeText={setDuration}
          keyboardType="number-pad"
          placeholderTextColor={colors.fgMuted}
        />

        {/* Capacity */}
        <Text style={styles.label}>{t.capacityLabel}</Text>
        <TextInput
          style={styles.input}
          value={capacity}
          onChangeText={setCapacity}
          keyboardType="number-pad"
          placeholderTextColor={colors.fgMuted}
        />

        <PillButton
          size="lg"
          fullWidth
          onPress={handleSave}
          disabled={!instructorId}
          loading={saving}
          style={{ marginTop: spacing[4] }}
        >
          {submitLabel}
        </PillButton>
      </View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[3],
  },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  backLabel: { fontFamily: fonts.sans, fontSize: fontSize.sm, color: colors.fg },
  body: { padding: spacing[6] },
  pageTitle: {
    fontFamily: fonts.serif,
    fontSize: fontSize['3xl'],
    color: colors.fg,
    lineHeight: 40,
    marginBottom: spacing[5],
  },
  label: {
    fontFamily: fonts.sansMd,
    fontSize: fontSize.sm,
    color: colors.fg,
    marginBottom: spacing[2],
    marginTop: spacing[4],
  },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing[4],
    fontSize: fontSize.sm,
    color: colors.fg,
    fontFamily: fonts.sans,
    justifyContent: 'center',
  },
  inputOpen: { borderColor: colors.primary, borderWidth: 1.5 },
  pickerPanel: {
    backgroundColor: colors.fg,
    borderRadius: radii.md,
    marginTop: spacing[2],
    paddingVertical: spacing[2],
    overflow: 'hidden',
  },
  inputText: { fontSize: fontSize.sm, color: colors.fg, fontFamily: fonts.sans },
  preview: {
    height: 150,
    borderRadius: radii.md,
    backgroundColor: colors.muted,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing[2],
  },
  previewImage: { width: '100%', height: '100%' },
  imageRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  imageTile: {
    width: 64, height: 48,
    borderRadius: radii.sm,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  imageTileActive: { borderColor: colors.primary },
  imageTileImg: { width: '100%', height: '100%' },
  galleryTile: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  galleryText: { fontSize: 9, fontFamily: fonts.sansMd, color: colors.primary },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: spacing[4],
    marginBottom: spacing[2],
  },
  labelInRow: { marginTop: 0, marginBottom: 0 },
  labelAction: { fontFamily: fonts.sansMd, fontSize: fontSize.xs, color: colors.primary },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  pillRowSpaced: { marginBottom: spacing[2] },
  pill: {
    paddingHorizontal: spacing[3],
    paddingVertical: 8,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  pillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pillText: { fontSize: fontSize.sm, color: colors.fgMuted, fontFamily: fonts.sans },
  pillTextActive: { color: '#fff', fontFamily: fonts.sansMd },
});
