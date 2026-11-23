// Baixa os anexos do Supabase Storage para o disco, preservando a estrutura
// <destino>/<templateId>/<filename>, para migrar ao volume Docker da UFN.
//
// Uso:
//   DATABASE_URL="<url-do-SUPABASE>" node scripts/migrate-storage.mjs ./uploads
//
// Requer o Prisma Client gerado (npm run build ou npx prisma generate) e Node 18+.
import { PrismaClient } from '@prisma/client'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const dest = process.argv[2] || './uploads'
const prisma = new PrismaClient()

async function main() {
  const attachments = await prisma.attachment.findMany({
    select: { templateId: true, filename: true, url: true, originalName: true },
  })
  console.log(`Encontrados ${attachments.length} anexos.`)

  let ok = 0
  let fail = 0
  for (const a of attachments) {
    try {
      const res = await fetch(a.url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const buf = Buffer.from(await res.arrayBuffer())
      const dir = path.join(dest, a.templateId)
      await mkdir(dir, { recursive: true })
      await writeFile(path.join(dir, a.filename), buf)
      ok++
      console.log(`✓ ${a.templateId}/${a.filename} (${a.originalName})`)
    } catch (err) {
      fail++
      console.error(`✗ ${a.templateId}/${a.filename}: ${err.message}`)
    }
  }
  console.log(`\nConcluído: ${ok} baixados, ${fail} falhas.`)
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
