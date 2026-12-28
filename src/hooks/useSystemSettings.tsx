import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { DEFAULT_SYSTEM_SETTINGS, type AllSystemSettings } from '@/types/database'

interface SystemSettingsContextValue {
  settings: AllSystemSettings
  loading: boolean
  refreshSettings: () => Promise<void>
}

const SystemSettingsContext = createContext<SystemSettingsContextValue | null>(null)

export function SystemSettingsProvider({ children }: { children: ReactNode }) {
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

    const channelName = `system-settings-${crypto.randomUUID()}`
    const channel = supabase
      .channel(channelName)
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

  const value = useMemo(
    () => ({ settings, loading, refreshSettings: fetchSettings }),
    [settings, loading, fetchSettings]
  )

  return (
    <SystemSettingsContext.Provider value={value}>{children}</SystemSettingsContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSystemSettings(): SystemSettingsContextValue {
  const ctx = useContext(SystemSettingsContext)
  if (!ctx) {
    return {
      settings: DEFAULT_SYSTEM_SETTINGS,
      loading: false,
      refreshSettings: async () => {},
    }
  }
  return ctx
}
