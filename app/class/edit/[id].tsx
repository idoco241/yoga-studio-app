import { useState, useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { ClassForm, type ClassFormValues } from '@/src/components';
import { colors } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { supabase } from '@/src/lib/supabase';

export default function EditClassScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useLocale();
  const [initial, setInitial] = useState<ClassFormValues | null>(null);

  useEffect(() => {
    supabase
      .from('classes')
      .select('title, category, scheduled_at, duration_minutes, max_capacity, instructor_id')
      .eq('id', id)
      .single()
      .then(({ data: cls }) => {
        if (!cls) return;
        setInitial({
          title: cls.title,
          category: cls.category ?? 'yoga',
          scheduledAt: new Date(cls.scheduled_at),
          durationMinutes: cls.duration_minutes,
          maxCapacity: cls.max_capacity,
          instructorId: cls.instructor_id,
        });
      });
  }, [id]);

  async function save(v: ClassFormValues): Promise<string | null> {
    const { error } = await supabase.from('classes').update({
      title: v.title,
      category: v.category,
      scheduled_at: v.scheduledAt.toISOString(),
      duration_minutes: v.durationMinutes,
      max_capacity: v.maxCapacity,
      instructor_id: v.instructorId,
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

  return <ClassForm pageTitle="Edit Class" submitLabel={t.saveChanges} initial={initial} onSubmit={save} />;
}

const styles = StyleSheet.create({
  loadingCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
});
