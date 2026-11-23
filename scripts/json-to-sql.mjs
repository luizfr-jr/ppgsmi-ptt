// Converte o export JSON (scripts/export-data.mjs) em SQL de INSERT puro, para
// restaurar no Postgres do Docker da UFN via psql — sem precisar de conexão SQL
// externa nem do pg_dump. Preserva ids e timestamps exatamente (SQL cru não
// dispara o @updatedAt do Prisma).
//
// Uso:
//   node scripts/json-to-sql.mjs backup/ppgsmi-data-AAAA-MM-DD.json > backup/data.sql
import { readFileSync } from 'node:fs'

const file = process.argv[2]
if (!file) { console.error('Informe o JSON: node scripts/json-to-sql.mjs <arquivo.json>'); process.exit(1) }
const data = JSON.parse(readFileSync(file, 'utf8'))

function lit(v) {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'number') return String(v)
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'
  // string (inclui timestamps ISO — o Postgres faz o cast para a coluna)
  return `'${String(v).replace(/'/g, "''")}'`
}

function insertRows(table, rows, { omit = [] } = {}) {
  if (!rows || rows.length === 0) return ''
  const cols = Object.keys(rows[0]).filter(c => !omit.includes(c))
  const colList = cols.map(c => `"${c}"`).join(', ')
  const lines = rows.map(r => `INSERT INTO "${table}" (${colList}) VALUES (${cols.map(c => lit(r[c])).join(', ')});`)
  return lines.join('\n')
}

const out = []
out.push('BEGIN;')
out.push('-- Users (advisorId é preenchido depois, para não quebrar a FK auto-referente)')
out.push(insertRows('User', data.users, { omit: ['advisorId'] }))
for (const u of data.users) {
  if (u.advisorId) out.push(`UPDATE "User" SET "advisorId" = ${lit(u.advisorId)} WHERE id = ${lit(u.id)};`)
}
out.push('-- Templates')
out.push(insertRows('Template', data.templates))
out.push('-- Attachments')
out.push(insertRows('Attachment', data.attachments))
out.push('-- TemplateEvents')
out.push(insertRows('TemplateEvent', data.templateEvents))
out.push('-- Comments')
out.push(insertRows('Comment', data.comments))
out.push('-- OtpCodes')
out.push(insertRows('OtpCode', data.otpCodes))
out.push('COMMIT;')

process.stdout.write(out.filter(Boolean).join('\n') + '\n')
