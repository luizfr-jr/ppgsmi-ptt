import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getSession } from '@/lib/auth'

const VALID_ROLES = ['ALUNO', 'ORIENTADOR', 'COORDENACAO', 'SUPERADMIN']
const ADVISOR_ROLES = ['ORIENTADOR', 'COORDENACAO', 'SUPERADMIN']
const CAN_MANAGE = ['COORDENACAO', 'SUPERADMIN']

type RowInput = {
  email?: string
  name?: string
  role?: string
  advisorEmail?: string
}

type RowResult = {
  line: number
  email: string
  status: 'created' | 'skipped' | 'error'
  message?: string
}

/**
 * POST /api/users/import — pré-cadastro em lote (COORDENACAO+).
 * Corpo: { rows: [{ email, name?, role?, advisorEmail? }] }
 * - role padrão: ALUNO
 * - advisorEmail (só para ALUNO) é resolvido para o id do orientador
 * - e-mails já existentes são pulados (não sobrescreve)
 * Retorna um relatório por linha, sem abortar o lote inteiro por causa de 1 erro.
 */
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !CAN_MANAGE.includes(session.user.role)) {
    return NextResponse.json({ success: false, error: 'Sem permissão' }, { status: 403 })
  }

  let rows: RowInput[]
  try {
    const body = await req.json()
    rows = Array.isArray(body?.rows) ? body.rows : []
  } catch {
    return NextResponse.json({ success: false, error: 'Corpo inválido' }, { status: 400 })
  }

  if (rows.length === 0) {
    return NextResponse.json({ success: false, error: 'Nenhuma linha para importar' }, { status: 400 })
  }
  if (rows.length > 500) {
    return NextResponse.json({ success: false, error: 'Máximo de 500 linhas por importação' }, { status: 400 })
  }

  // Cache de orientadores por e-mail (evita uma consulta por linha)
  const advisors = await prisma.user.findMany({
    where: { role: { in: ADVISOR_ROLES } },
    select: { id: true, email: true },
  })
  const advisorByEmail = new Map(advisors.map(a => [a.email.toLowerCase(), a.id]))

  const isSuperAdmin = session.user.role === 'SUPERADMIN'
  const results: RowResult[] = []
  let created = 0

  for (let i = 0; i < rows.length; i++) {
    const line = i + 1
    const raw = rows[i] || {}
    const email = String(raw.email || '').toLowerCase().trim()
    const role = String(raw.role || 'ALUNO').toUpperCase().trim()
    const name = String(raw.name || '').trim()
    const advisorEmail = String(raw.advisorEmail || '').toLowerCase().trim()

    if (!email || !email.includes('@')) {
      results.push({ line, email, status: 'error', message: 'E-mail inválido' })
      continue
    }
    if (!VALID_ROLES.includes(role)) {
      results.push({ line, email, status: 'error', message: `Papel inválido: ${role}` })
      continue
    }
    if (role === 'SUPERADMIN' && !isSuperAdmin) {
      results.push({ line, email, status: 'error', message: 'Sem permissão para criar SUPERADMIN' })
      continue
    }

    let advisorId: string | null = null
    if (role === 'ALUNO' && advisorEmail) {
      advisorId = advisorByEmail.get(advisorEmail) ?? null
      if (!advisorId) {
        results.push({ line, email, status: 'error', message: `Orientador não encontrado: ${advisorEmail}` })
        continue
      }
    }

    try {
      const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } })
      if (existing) {
        results.push({ line, email, status: 'skipped', message: 'Já cadastrado' })
        continue
      }
      await prisma.user.create({
        data: {
          email,
          name: name || email.split('@')[0],
          role,
          advisorId,
        },
      })
      created++
      results.push({ line, email, status: 'created' })
    } catch {
      results.push({ line, email, status: 'error', message: 'Falha ao criar' })
    }
  }

  const skipped = results.filter(r => r.status === 'skipped').length
  const errors = results.filter(r => r.status === 'error').length

  return NextResponse.json({
    success: true,
    data: { created, skipped, errors, total: rows.length, results },
  })
}
