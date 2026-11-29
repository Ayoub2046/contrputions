import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import type { Faculty } from '../../lib/types'

interface FacultyFormProps {
  initial?: Faculty | null
  onSave: (name: string, description: string) => Promise<string | null>
  onCancel: () => void
}

export function FacultyForm({ initial, onSave, onCancel }: FacultyFormProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setErr('Faculty name is required'); return }
    setSaving(true)
    setErr(null)
    const error = await onSave(name.trim(), description.trim())
    setSaving(false)
    if (error) setErr(error)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="text-xs font-semibold text-text uppercase tracking-wide block mb-1.5">
          Faculty Name <span className="text-error">*</span>
        </label>
        <Input id="faculty-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Faculty of Public Health & Science" />
      </div>
      <div>
        <label className="text-xs font-semibold text-text uppercase tracking-wide block mb-1.5">
          Description
        </label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder="Optional description of the faculty..."
          className="w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30 resize-none"
        />
      </div>
      {err && <p className="text-xs text-error font-medium">{err}</p>}
      <div className="flex justify-end gap-3 pt-2">
        <Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" type="submit" disabled={saving}>
          {saving ? 'Saving…' : initial ? 'Update Faculty' : 'Create Faculty'}
        </Button>
      </div>
    </form>
  )
}
