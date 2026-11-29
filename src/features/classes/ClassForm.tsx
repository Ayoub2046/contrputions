import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { supabase } from '../../lib/supabase'
import type { Faculty, Department } from '../../lib/types'

interface ClassFormProps {
  initial?: {
    id: string
    name: string
    contribution_target?: number
    faculty_id?: string | null
    department_id?: string | null
    batch?: string | null
  }
  onSave: (
    name: string,
    contribution_target: number,
    faculty_id?: string | null,
    batch?: string | null,
    department_id?: string | null,
  ) => Promise<string | null>
  onCancel: () => void
}

export function ClassForm({ initial, onSave, onCancel }: ClassFormProps) {
  const { t } = useTranslation()
  const [name, setName] = useState(initial?.name ?? '')
  const [target, setTarget] = useState(String(initial?.contribution_target ?? ''))
  const [batch, setBatch] = useState(initial?.batch ?? '')
  const [facultyId, setFacultyId] = useState(initial?.faculty_id ?? '')
  const [departmentId, setDepartmentId] = useState(initial?.department_id ?? '')
  const [faculties, setFaculties] = useState<Faculty[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    supabase
      .from('faculties')
      .select('*')
      .eq('status', 'active')
      .order('name')
      .then(({ data }) => {
        if (data) setFaculties(data)
      })
  }, [])

  // Load departments when faculty changes
  useEffect(() => {
    if (!facultyId) {
      setDepartments([])
      setDepartmentId('')
      return
    }
    supabase
      .from('departments')
      .select('*')
      .eq('faculty_id', facultyId)
      .eq('status', 'active')
      .order('name')
      .then(({ data }) => {
        setDepartments(data ?? [])
      })
    // Clear dept if faculty changes
    if (initial?.faculty_id !== facultyId) setDepartmentId('')
  }, [facultyId])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError(t('classes.form.validation.nameRequired'))
      return
    }
    setLoading(true)
    const err = await onSave(
      name.trim(),
      target ? parseFloat(target) : 0,
      facultyId || null,
      batch.trim() || null,
      departmentId || null,
    )
    if (err) setError(err)
    setLoading(false)
  }

  const selectClass =
    'block w-full rounded-btn border border-border-hover bg-bg-card px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30'

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input
        id="className"
        label={t('classes.form.className')}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={t('classes.form.classNamePlaceholder')}
        error={error}
        required
      />

      {/* Faculty selector */}
      <div>
        <label className="block text-sm font-medium text-secondary mb-1">
          Faculty <span className="text-muted text-xs font-normal">(Optional)</span>
        </label>
        <select
          value={facultyId}
          onChange={(e) => setFacultyId(e.target.value)}
          className={selectClass}
        >
          <option value="">— No Faculty Assigned —</option>
          {faculties.map((f) => (
            <option key={f.id} value={f.id}>
              🏛️ {f.name}
            </option>
          ))}
        </select>
      </div>

      {/* Department selector — only shown when faculty selected */}
      {facultyId && (
        <div>
          <label className="block text-sm font-medium text-secondary mb-1">
            Department
            <span className="text-muted text-xs font-normal ml-1">
              (Optional — assigning a department also updates all students in this class)
            </span>
          </label>
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className={selectClass}
          >
            <option value="">— No Department —</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                📖 {d.name}
              </option>
            ))}
          </select>
          {departments.length === 0 && (
            <p className="mt-1 text-xs text-muted">
              No active departments found for this faculty. Create departments first.
            </p>
          )}
        </div>
      )}

      <Input
        id="classBatch"
        label="Batch / Cohort (Optional)"
        value={batch}
        onChange={(e) => setBatch(e.target.value)}
        placeholder="e.g. Batch 6, 2024-2025"
      />

      <Input
        id="target"
        label={t('classes.form.target')}
        type="number"
        step="0.01"
        min="0"
        value={target}
        onChange={(e) => setTarget(e.target.value)}
        placeholder={t('classes.form.targetPlaceholder')}
      />

      {departmentId && (
        <div className="p-3 rounded-xl bg-brand-500/5 border border-brand-500/20 text-xs text-brand-700 dark:text-brand-300">
          ✅ All students currently enrolled in this class will automatically be assigned to this department and faculty when you save.
        </div>
      )}

      <div className="flex justify-end gap-3">
        <Button type="button" variant="secondary" onClick={onCancel}>
          {t('classes.form.cancel')}
        </Button>
        <Button type="submit" loading={loading}>
          {initial ? t('classes.form.update') : t('classes.form.create')}
        </Button>
      </div>
    </form>
  )
}
