import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { storage } from '@/lib/storage'

type Params = { params: Promise<{ path: string[] }> }

/**
 * Serve anexos gravados no disco local (driver de storage 'local', usado no
 * deploy Docker da UFN). No driver 'supabase' os arquivos são servidos
 * diretamente pela URL pública do Supabase e esta rota não é usada.
 *
 * URL: /api/files/<templateId>/<filename>
 * Acesso: a rede do servidor da UFN já é interna; mantém o mesmo comportamento
 * público dos links atuais do Supabase para não quebrar os links clicáveis do
 * PDF.
 */
export async function GET(_req: NextRequest, { params }: Params) {
  if (storage.driver !== 'local') {
    return NextResponse.json({ success: false, error: 'Indisponível' }, { status: 404 })
  }

  const { path } = await params
  if (!Array.isArray(path) || path.length !== 2) {
    return NextResponse.json({ success: false, error: 'Caminho inválido' }, { status: 400 })
  }
  const [templateId, filename] = path

  // Busca o registro para obter o mimeType e garantir que o arquivo pertence a
  // um anexo real (evita varredura arbitrária do volume).
  const attachment = await prisma.attachment.findFirst({
    where: { templateId, filename },
    select: { mimeType: true, originalName: true },
  })
  if (!attachment) {
    return NextResponse.json({ success: false, error: 'Arquivo não encontrado' }, { status: 404 })
  }

  const bytes = await storage.readLocal(templateId, filename)
  if (!bytes) {
    return NextResponse.json({ success: false, error: 'Arquivo não encontrado' }, { status: 404 })
  }

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'Content-Type': attachment.mimeType || 'application/octet-stream',
      'Content-Disposition': `inline; filename="${encodeURIComponent(attachment.originalName || filename)}"`,
      'Cache-Control': 'private, max-age=3600',
    },
  })
}
