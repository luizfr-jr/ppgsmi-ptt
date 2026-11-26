import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, error: 'Não autenticado' }, { status: 401 })

  const { user } = session

  try {
    let templates

    if (user.role === 'ALUNO') {
      templates = await prisma.template.findMany({
        where: { studentId: user.id },
        include: { advisor: { select: { id: true, name: true, email: true } } },
        orderBy: { updatedAt: 'desc' },
      })
    } else if (user.role === 'ORIENTADOR') {
      templates = await prisma.template.findMany({
        where: { advisorId: user.id },
        include: { student: { select: { id: true, name: true, email: true } } },
        orderBy: { updatedAt: 'desc' },
      })
    } else if (user.role === 'COORDENACAO') {
      templates = await prisma.template.findMany({
        include: {
          student: { select: { id: true, name: true, email: true } },
          advisor: { select: { id: true, name: true, email: true } },
        },
        orderBy: { updatedAt: 'desc' },
      })
    }

    return NextResponse.json({ success: true, data: templates })
  } catch (error) {
    console.error('GET templates error:', error)
    return NextResponse.json({ success: false, error: 'Erro ao buscar templates' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, error: 'Não autenticado' }, { status: 401 })

  const role = session.user.role
  const canCreateForOthers = role === 'ORIENTADOR' || role === 'COORDENACAO' || role === 'SUPERADMIN'
  if (role !== 'ALUNO' && !canCreateForOthers) {
    return NextResponse.json({ success: false, error: 'Sem permissão para criar templates' }, { status: 403 })
  }

  try {
    // Quem é o aluno-dono do template? O próprio (ALUNO) ou o informado pelo
    // orientador/coordenação ao iniciar o template por um orientando.
    let studentId = session.user.id
    if (role !== 'ALUNO') {
      const body = await req.json().catch(() => ({} as any))
      if (!body?.studentId) {
        return NextResponse.json({ success: false, error: 'Informe o aluno para quem o template será criado' }, { status: 400 })
      }
      studentId = body.studentId
    }

    // Carrega o aluno para vincular orientador e pré-preencher os nomes
    const student = await prisma.user.findUnique({
      where: { id: studentId },
      select: {
        id: true, name: true, role: true, advisorId: true,
        advisor: { select: { name: true, email: true } },
      },
    })

    if (!student || student.role !== 'ALUNO') {
      return NextResponse.json({ success: false, error: 'Aluno inválido' }, { status: 400 })
    }

    // ORIENTADOR só pode iniciar template para os seus próprios orientandos.
    // COORDENACAO/SUPERADMIN podem para qualquer aluno.
    if (role === 'ORIENTADOR' && student.advisorId !== session.user.id) {
      return NextResponse.json({ success: false, error: 'Este aluno não é seu orientando' }, { status: 403 })
    }

    // Orientador do template: o do aluno; se o aluno não tiver e for um
    // orientador criando, assume o próprio criador.
    let advisorId = student.advisorId
    let advisorName = student.advisor?.name || student.advisor?.email || ''
    if (!advisorId && role === 'ORIENTADOR') {
      advisorId = session.user.id
      advisorName = session.user.name || session.user.email || ''
    }

    const template = await prisma.template.create({
      data: {
        studentId: student.id,
        advisorId: advisorId ?? null,
        status: 'RASCUNHO',
        aluno: student.name || '',
        orientador: advisorName,
      },
    })

    return NextResponse.json({ success: true, data: template }, { status: 201 })
  } catch (error) {
    console.error('POST template error:', error)
    return NextResponse.json({ success: false, error: 'Erro ao criar template' }, { status: 500 })
  }
}
