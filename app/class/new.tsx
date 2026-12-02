import { ClassForm, type ClassFormValues } from '@/src/components';
import { useLocale } from '@/src/i18n';
import { supabase } from '@/src/lib/supabase';

export default function NewClassScreen() {
  const { t } = useLocale();

  async function create(v: ClassFormValues): Promise<string | null> {
    const { error } = await supabase.from('classes').insert({
      title: v.title,
      category: v.category,
      scheduled_at: v.scheduledAt.toISOString(),
      duration_minutes: v.durationMinutes,
      max_capacity: v.maxCapacity,
      instructor_id: v.instructorId,
      image_url: v.imageUrl,
    });
    return error ? error.message : null;
  }

  return <ClassForm pageTitle="New Class" submitLabel={t.saveClass} onSubmit={create} />;
}
