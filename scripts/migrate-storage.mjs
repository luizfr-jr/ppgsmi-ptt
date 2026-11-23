// Baixa os anexos (hoje no Supabase Storage) para o disco, preservando a
// estrutura <destino>/<templateId>/<filename>, para migrar ao volume Docker da
// UFN. Lê a lista do export JSON (scripts/export-data.mjs) e baixa pelas URLs
// públicas (HTTPS/443) — não precisa de conexão SQL com o banco.
//
// Uso:
//   node scripts/migrate-storage.mjs backup/ppgsmi-data-AAAA-MM-DD.json backup/uploads
import { readFileSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const jsonFile = process.argv[2]
const dest = process.argv[3] || 'backup/uploads'
if (!jsonFile) { console.error('Informe o JSON: node scripts/migrate-storage.mjs <arquivo.json> [destino]'); process.exit(1) }

const data = JSON.parse(readFileSync(jsonFile, 'utf8'))
const attachments = data.attachments || []
console.log(`${attachments.length} anexos para baixar → ${dest}`)

let ok = 0, fail = 0
for (const a of attachments) {
  try {
    const res = await fetch(a.url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const buf = Buffer.from(await res.arrayBuffer())
    const dir = path.join(dest, a.templateId)
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, a.filename), buf)
    ok++
  } catch (err) {
    fail++
    console.error(`✗ ${a.templateId}/${a.filename}: ${err.message}`)
  }
}
console.log(`Concluído: ${ok} baixados, ${fail} falhas.`)
