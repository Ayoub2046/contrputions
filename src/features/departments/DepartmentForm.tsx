import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import type { Department, Faculty } from '../../lib/types'

interface DepartmentFormProps {
  initial?: Department | null
  faculties: Faculty[]
  defaultFacultyId?: string
  onSave: (name: string, faculty_id: string) => Promise<string | null>
  onCancel: () => void
}

export function DepartmentForm({ initial, faculties, defaultFacultyId, onSave, onCancel }: DepartmentFormProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [facultyId, setFacultyId] = useState(initial?.faculty_id ?? defaultFacultyId ?? '')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setErr('Department name is required'); return }
    if (!facultyId) { setErr('Please select a faculty'); return }
    setSaving(true)
    setErr(null)
    const error = await onSave(name.trim(), facultyId)
    setSaving(false)
    if (error) setErr(error)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="text-xs font-semibold text-text uppercase tracking-wide block mb-1.5">
          Faculty <span className="text-error">*</span>
        </label>
        <select
          value={facultyId}
          onChange={(e) => setFacultyId(e.target.value)}
          className="w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
        >
          <option value="">-- Select Faculty --</option>
          {faculties.filter(f => f.status === 'active').map((f) => (
            <option key={f.id} value={f.id}>{f.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="text-xs font-semibold text-text uppercase tracking-wide block mb-1.5">
          Department Name <span className="text-error">*</span>
        </label>
        <Input id="dept-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Department of Nursing" />
      </div>
      {err && <p className="text-xs text-error font-medium">{err}</p>}
      <div className="flex justify-end gap-3 pt-2">
        <Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" type="submit" disabled={saving}>
          {saving ? 'Saving…' : initial ? 'Update Department' : 'Create Department'}
        </Button>
      </div>
    </form>
  )
}
