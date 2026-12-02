import { useState, useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ClassForm, Icon, type ClassFormValues } from '@/src/components';
import { colors, radii } from '@/src/theme';
import { formatDateTime } from '@/src/lib/format';
import { useLocale } from '@/src/i18n';
import { supabase } from '@/src/lib/supabase';

export default function EditClassScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useLocale();
  const [initial, setInitial] = useState<ClassFormValues | null>(null);
  const [confirmedCount, setConfirmedCount] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    supabase
      .from('classes')
      .select('title, category, scheduled_at, duration_minutes, max_capacity, instructor_id, image_url')
      .eq('id', id)
      .single()
      .then(({ data: cls }) => {
        if (!cls) return;
        setInitial({
          title: cls.title,
          category: cls.category ?? '',
          scheduledAt: new Date(cls.scheduled_at),
          durationMinutes: cls.duration_minutes,
          maxCapacity: cls.max_capacity,
          instructorId: cls.instructor_id,
          imageUrl: cls.image_url ?? null,
        });
      });
    // For the delete confirmation ("N clients will get their lesson back")
    supabase
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('class_id', id)
      .eq('status', 'confirmed')
      .then(({ count }) => setConfirmedCount(count ?? 0));
  }, [id]);

  function confirmDelete() {
    if (!initial) return;
    Alert.alert(
      t.deleteClass,
      t.cancelClassConfirm(initial.title, formatDateTime(initial.scheduledAt), confirmedCount),
      [
        { text: t.cancel, style: 'cancel' },
        { text: t.delete, style: 'destructive', onPress: deleteClass },
      ]
    );
  }

  async function deleteClass() {
    setDeleting(true);
    // cancel_class returns the lesson to every confirmed client before removing the class
    const { error } = await supabase.rpc('cancel_class', { p_class_id: id });
    setDeleting(false);
    if (error) { Alert.alert('Error', error.message); return; }
    router.back();
  }

  async function save(v: ClassFormValues): Promise<string | null> {
    const { error } = await supabase.from('classes').update({
      title: v.title,
      category: v.category,
      scheduled_at: v.scheduledAt.toISOString(),
      duration_minutes: v.durationMinutes,
      max_capacity: v.maxCapacity,
      instructor_id: v.instructorId,
      image_url: v.imageUrl,
    }).eq('id', id);
    if (!error) return null;
    // Raised by the capacity trigger (0012) when capacity < confirmed bookings
    if (error.message.includes('capacity_below_confirmed')) {
      return t.capacityBelowBooked(error.details?.match(/\d+/)?.[0] ?? '');
    }
    return error.message;
  }

  if (!initial) {
    return (
      <View style={styles.loadingCenter}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const deleteButton = (
    <TouchableOpacity
      style={styles.deleteBtn}
      onPress={confirmDelete}
      disabled={deleting}
      hitSlop={8}
      accessibilityLabel={t.deleteClass}
    >
      {deleting
        ? <ActivityIndicator size="small" color={colors.destructive} />
        : <Icon name="trash" size={18} color={colors.destructive} />}
    </TouchableOpacity>
  );

  return (
    <ClassForm
      pageTitle="Edit Class"
      submitLabel={t.saveChanges}
      initial={initial}
      onSubmit={save}
      headerRight={deleteButton}
    />
  );
}

const styles = StyleSheet.create({
  loadingCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  deleteBtn: {
    width: 36, height: 36,
    borderRadius: radii.full,
    backgroundColor: 'rgba(209, 67, 67, 0.10)', // destructive, faint
    alignItems: 'center',
    justifyContent: 'center',
  },
});
