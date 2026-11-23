import { createClient, SupabaseClient } from '@supabase/supabase-js'

export const BUCKET = 'attachments'

// Lazy singleton: o cliente só é criado quando realmente usado. Isso permite
// rodar o sistema SEM Supabase (driver de storage 'local', usado no deploy
// Docker da UFN) sem quebrar na ausência de SUPABASE_URL/KEY.
let _client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient {
  if (_client) return _client
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('Supabase não configurado (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY ausentes)')
  }
  _client = createClient(url, key)
  return _client
}

export function getPublicUrl(templateId: string, filename: string) {
  const { data } = getSupabase().storage
    .from(BUCKET)
    .getPublicUrl(`${templateId}/${filename}`)
  return data.publicUrl
}
