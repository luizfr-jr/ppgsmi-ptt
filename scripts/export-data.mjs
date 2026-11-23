// Export lógico COMPLETO do banco (todas as tabelas) para um único JSON, via
// API REST do Supabase (porta 443). Útil quando as portas de banco (5432/6543)
// estão bloqueadas pela rede — serve como backup e como fonte para importar no
// Postgres do Docker da UFN.
//
// Uso (lê SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY do .env sem expor valores):
//   node --env-file=.env scripts/export-data.mjs
//
// Gera: backup/ppgsmi-data-AAAA-MM-DD.json
import { writeFile, mkdir } from 'node:fs/promises'

const BASE = process.env.SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!BASE || !KEY) {
  console.error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY ausentes no ambiente (.env).')
  process.exit(1)
}

// chave no JSON  ->  nome da tabela no Postgres
const TABLES = {
  users:          'User',
  templates:      'Template',
  attachments:    'Attachment',
  templateEvents: 'TemplateEvent',
  comments:       'Comment',
  otpCodes:       'OtpCode',
}

async function fetchTable(table) {
  const url = `${BASE}/rest/v1/${table}?select=*&limit=100000`
  const res = await fetch(url, {
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      Accept: 'application/json',
    },
  })
  if (!res.ok) {
    throw new Error(`${table}: HTTP ${res.status} ${await res.text()}`)
  }
  return res.json()
}

async function main() {
  const data = { exportedAt: new Date().toISOString(), counts: {} }
  for (const [key, table] of Object.entries(TABLES)) {
    const rows = await fetchTable(table)
    data[key] = rows
    data.counts[key] = rows.length
  }

  await mkdir('backup', { recursive: true })
  const file = `backup/ppgsmi-data-${new Date().toISOString().slice(0, 10)}.json`
  await writeFile(file, JSON.stringify(data, null, 2))
  console.log('Export concluído:', file)
  console.table(data.counts)
}

main().catch(e => { console.error(e); process.exit(1) })
