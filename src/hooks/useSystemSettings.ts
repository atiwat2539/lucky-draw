import { useCallback, useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { DEFAULT_SYSTEM_SETTINGS, type AllSystemSettings } from '@/types/database'

export function useSystemSettings() {
  const [settings, setSettings] = useState<AllSystemSettings>(DEFAULT_SYSTEM_SETTINGS)
  const [loading, setLoading] = useState(true)

  const fetchSettings = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }
    try {
      const { data } = await supabase.from('system_settings').select('key, value')
      if (data && data.length > 0) {
        const merged: AllSystemSettings = {
          general: { ...DEFAULT_SYSTEM_SETTINGS.general },
          privacy: { ...DEFAULT_SYSTEM_SETTINGS.privacy },
          draw_defaults: { ...DEFAULT_SYSTEM_SETTINGS.draw_defaults },
        }
        for (const row of data as Array<{ key: string; value: Record<string, unknown> }>) {
          if (row.key === 'general') {
            merged.general = { ...merged.general, ...row.value }
          } else if (row.key === 'privacy') {
            merged.privacy = { ...merged.privacy, ...row.value }
          } else if (row.key === 'draw_defaults') {
            merged.draw_defaults = { ...merged.draw_defaults, ...row.value }
          }
        }
        setSettings(merged)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchSettings()
    if (!isSupabaseConfigured) return

    const channel = supabase
      .channel('system-settings-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'system_settings' },
        () => {
          void fetchSettings()
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [fetchSettings])

  return { settings, loading, refreshSettings: fetchSettings }
}
