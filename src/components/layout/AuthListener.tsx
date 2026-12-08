'use client'
import { useEffect, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'

/** Listener global: cierra todas las pestañas cuando el evento es SIGNED_OUT. */
export default function AuthListener() {
  const supabase = useMemo(() => createClient(), [])

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        window.location.href = '/login'
      }
    })
    return () => subscription.unsubscribe()
  }, [supabase])

  return null
}
