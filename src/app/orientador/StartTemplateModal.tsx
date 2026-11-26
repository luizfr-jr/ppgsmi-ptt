'use client'

import { useState, useEffect } from 'react'
import { FilePlus, ChevronDown, X } from 'lucide-react'

interface Advisee {
  id: string
  name: string | null
  email: string
}

interface Props {
  onClose: () => void
  onCreated: (templateId: string) => void
}

/**
 * Modal para o orientador iniciar um template por um dos seus orientandos.
 * Lista os alunos vinculados (GET /api/users?advisees=me) e cria o template
 * em RASCUNHO (POST /api/templates { studentId }). Tanto o orientador quanto
 * o aluno podem preencher o rascunho depois.
 */
export function StartTemplateModal({ onClose, onCreated }: Props) {
  const [advisees, setAdvisees] = useState<Advisee[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const res = await fetch('/api/users?advisees=me')
        const json = await res.json()
        if (active) setAdvisees(json.success ? (json.data || []) : [])
      } catch {
        if (active) setError('Não foi possível carregar seus orientandos.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedId) return
    setCreating(true)
    setError('')
    try {
      const res = await fetch('/api/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: selectedId }),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Erro ao criar template')
      onCreated(json.data.id)
    } catch (err: any) {
      setError(err.message || 'Erro ao criar template')
      setCreating(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm p-8 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
          aria-label="Fechar"
        >
          <X size={20} />
        </button>

        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-16 h-16 rounded-full bg-ninma-teal-light flex items-center justify-center mb-4">
            <FilePlus size={28} className="text-ninma-teal" />
          </div>
          <h2 className="text-xl font-bold text-ninma-dark">Iniciar template</h2>
          <p className="text-gray-500 text-sm mt-2">
            Escolha o orientando. O template é criado em rascunho e vocês dois podem preenchê-lo.
          </p>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="label">Orientando *</label>
            {loading ? (
              <div className="input text-gray-400 flex items-center gap-2">
                <span className="animate-spin inline-block">⏳</span> Carregando...
              </div>
            ) : advisees.length === 0 ? (
              <p className="text-sm text-gray-500 py-2">
                Nenhum aluno vinculado a você ainda. Fale com a coordenação para vincular seus orientandos.
              </p>
            ) : (
              <div className="relative">
                <select
                  className="input appearance-none pr-10"
                  value={selectedId}
                  onChange={e => setSelectedId(e.target.value)}
                  required
                >
                  <option value="">Selecione o aluno...</option>
                  {advisees.map(a => (
                    <option key={a.id} value={a.id}>{a.name || a.email}</option>
                  ))}
                </select>
                <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              </div>
            )}
          </div>

          {error && <p className="text-red-500 text-sm">{error}</p>}

          {advisees.length > 0 && (
            <div className="flex gap-3">
              <button type="button" onClick={onClose} className="btn-outline flex-1">
                Cancelar
              </button>
              <button type="submit" disabled={creating || !selectedId} className="btn-primary flex-1">
                {creating ? 'Criando...' : 'Criar rascunho'}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  )
}
