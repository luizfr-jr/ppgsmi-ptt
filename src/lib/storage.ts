import { promises as fs } from 'fs'
import path from 'path'
import { getSupabase, BUCKET, getPublicUrl as supabasePublicUrl } from './supabase'

/**
 * Camada de armazenamento de anexos com dois drivers, escolhidos por
 * STORAGE_DRIVER:
 *
 *  - 'supabase' (padrão): Supabase Storage. Usado no deploy da Vercel.
 *  - 'local': disco do servidor (volume Docker). Usado no deploy da UFN, onde
 *    tudo precisa ficar no servidor da universidade.
 *
 * Manter os dois drivers permite migrar para a UFN sem quebrar a Vercel: basta
 * a variável de ambiente. Nenhum caminho novo é assumido — o diretório local
 * vem de UPLOADS_DIR.
 */

export type StorageDriver = 'supabase' | 'local'

export const STORAGE_DRIVER: StorageDriver =
  process.env.STORAGE_DRIVER === 'local' ? 'local' : 'supabase'

// Diretório raiz dos uploads no driver local (dentro do volume Docker).
const LOCAL_ROOT = process.env.UPLOADS_DIR || path.join(process.cwd(), 'uploads')

// Só nome de arquivo / id simples — nunca permite travessia de diretório.
function safeSegment(seg: string): string {
  const base = path.basename(seg)
  if (!base || base === '.' || base === '..' || base.includes('/') || base.includes('\\')) {
    throw new Error('Caminho de arquivo inválido')
  }
  return base
}

export const storage = {
  driver: STORAGE_DRIVER,
  /** O driver suporta upload direto assinado (grandes arquivos sem passar pela função)? */
  supportsSignedUpload: STORAGE_DRIVER === 'supabase',

  /** Grava um arquivo e devolve a URL a ser salva no banco. */
  async put(templateId: string, filename: string, bytes: Buffer, contentType: string): Promise<string> {
    const tpl = safeSegment(templateId)
    const name = safeSegment(filename)

    if (STORAGE_DRIVER === 'local') {
      const dir = path.join(LOCAL_ROOT, tpl)
      await fs.mkdir(dir, { recursive: true })
      await fs.writeFile(path.join(dir, name), bytes)
      return this.publicUrl(tpl, name)
    }

    await getSupabase().storage.createBucket(BUCKET, { public: true }).catch(() => {})
    const { error } = await getSupabase().storage
      .from(BUCKET)
      .upload(`${tpl}/${name}`, bytes, { contentType, upsert: false })
    if (error) throw new Error(error.message)
    return this.publicUrl(tpl, name)
  },

  /** Remove um arquivo (silencioso se não existir). */
  async remove(templateId: string, filename: string): Promise<void> {
    const tpl = safeSegment(templateId)
    const name = safeSegment(filename)

    if (STORAGE_DRIVER === 'local') {
      await fs.unlink(path.join(LOCAL_ROOT, tpl, name)).catch(() => {})
      return
    }
    await getSupabase().storage.from(BUCKET).remove([`${tpl}/${name}`])
  },

  /** URL a ser gravada no banco e usada no front. */
  publicUrl(templateId: string, filename: string): string {
    if (STORAGE_DRIVER === 'local') {
      // Servida pela rota /api/files/[...]; relativa, funciona em qualquer host.
      return `/api/files/${templateId}/${filename}`
    }
    return supabasePublicUrl(templateId, filename)
  },

  /** Lê um arquivo do disco local (apenas driver 'local', usado pela rota de servir). */
  async readLocal(templateId: string, filename: string): Promise<Buffer | null> {
    const tpl = safeSegment(templateId)
    const name = safeSegment(filename)
    try {
      return await fs.readFile(path.join(LOCAL_ROOT, tpl, name))
    } catch {
      return null
    }
  },
}
