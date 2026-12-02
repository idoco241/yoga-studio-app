import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { supabase } from '../lib/supabase';

export type PresetKind = 'category' | 'title';

export interface ClassPreset {
  id: string;
  kind: PresetKind;
  name: string;
}

/**
 * Editable presets for the class form (class_presets table): category names
 * and lesson names. Anyone signed in can read; staff can add, rename, delete.
 * Reloads whenever the screen regains focus, so edits made on the presets
 * screen show up when you return to the form.
 */
export function useClassPresets() {
  const [presets, setPresets] = useState<ClassPreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('class_presets')
      .select('id, kind, name')
      .order('sort_order')
      .order('created_at');
    if (err) setError(err.message);
    else {
      setError(null);
      setPresets((data ?? []) as ClassPreset[]);
    }
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { refetch(); }, [refetch]));

  const categories = presets.filter((p) => p.kind === 'category');
  const titles = presets.filter((p) => p.kind === 'title');

  /** Each returns an error message, or null on success. */
  async function add(kind: PresetKind, name: string): Promise<string | null> {
    const sortOrder = presets.filter((p) => p.kind === kind).length + 1;
    const { error: err } = await supabase
      .from('class_presets')
      .insert({ kind, name: name.trim(), sort_order: sortOrder });
    await refetch();
    return err ? friendly(err.message) : null;
  }

  async function rename(id: string, name: string): Promise<string | null> {
    const { error: err } = await supabase.from('class_presets').update({ name: name.trim() }).eq('id', id);
    await refetch();
    return err ? friendly(err.message) : null;
  }

  async function remove(id: string): Promise<string | null> {
    const { error: err } = await supabase.from('class_presets').delete().eq('id', id);
    await refetch();
    return err ? err.message : null;
  }

  return { categories, titles, loading, error, refetch, add, rename, remove };
}

function friendly(message: string): string {
  // unique (kind, name)
  if (message.includes('duplicate key')) return 'That name already exists.';
  return message;
}
