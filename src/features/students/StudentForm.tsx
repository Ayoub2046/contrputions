import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { supabase } from '../../lib/supabase'
import type { Faculty, Department } from '../../lib/types'

interface StudentFormProps {
  initial?: { id: string; student_id: string; name: string; phone?: string; class_id?: string; faculty_id?: string | null; department_id?: string | null }
  onSave: (studentId: string, name: string, password?: string, classId?: string, phone?: string | null, facultyId?: string | null, departmentId?: string | null) => Promise<string | null>
  onCancel: () => void
  classId?: string | null
  classes?: { id: string; name: string }[]
}

export function StudentForm({ initial, onSave, onCancel, classId, classes }: StudentFormProps) {
  const { t } = useTranslation()
  const [studentId, setStudentId] = useState(initial?.student_id ?? '')
  const [name, setName] = useState(initial?.name ?? '')
  const [phone, setPhone] = useState(initial?.phone ?? '')
  const [password, setPassword] = useState('')
  const [selectedClassId, setSelectedClassId] = useState(initial?.class_id ?? classId ?? '')
  const [selectedFacultyId, setSelectedFacultyId] = useState(initial?.faculty_id ?? '')
  const [selectedDeptId, setSelectedDeptId] = useState(initial?.department_id ?? '')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const [faculties, setFaculties] = useState<Faculty[]>([])
  const [departments, setDepartments] = useState<Department[]>([])

  useEffect(() => {
    supabase.from('faculties').select('*').eq('status', 'active').order('name').then(({ data }) => setFaculties(data ?? []))
  }, [])

  useEffect(() => {
    if (!selectedFacultyId) { setDepartments([]); setSelectedDeptId(''); return }
    supabase.from('departments').select('*').eq('faculty_id', selectedFacultyId).eq('status', 'active').order('name')
      .then(({ data }) => setDepartments(data ?? []))
    // Clear dept if faculty changes
    if (initial?.faculty_id !== selectedFacultyId) setSelectedDeptId('')
  }, [selectedFacultyId])

  useEffect(() => {
    if (!selectedClassId) return
    if (initial?.faculty_id || initial?.department_id) return
    supabase
      .from('classes')
      .select('faculty_id, department_id')
      .eq('id', selectedClassId)
      .single()
      .then(({ data }) => {
        if (data?.faculty_id) {
          setSelectedFacultyId(data.faculty_id)
          if (data.department_id) {
            supabase
              .from('departments')
              .select('*')
              .eq('faculty_id', data.faculty_id)
              .eq('status', 'active')
              .order('name')
              .then(({ data: depts }) => {
                if (depts) setDepartments(depts)
                setSelectedDeptId(data.department_id || '')
              })
          }
        }
      })
  }, [selectedClassId, initial])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!studentId.trim() || !name.trim()) { setError(t('students.form.validation.required')); return }
    if (classes && !selectedClassId) { setError(t('students.form.validation.classRequired')); return }
    setLoading(true)
    const finalPassword = password.trim() ? password.trim() : (initial ? undefined : studentId.trim())
    const err = await onSave(
      studentId.trim(),
      name.trim(),
      finalPassword,
      selectedClassId || undefined,
      phone.trim() || null,
      selectedFacultyId || null,
      selectedDeptId || null,
    )
    if (err) setError(err)
    setLoading(false)
  }

  const selectClass = 'block w-full rounded-btn border border-border-hover bg-bg-card px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30'

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input
        id="sid"
        label={t('students.form.studentId')}
        value={studentId}
        onChange={(e) => setStudentId(e.target.value)}
        placeholder={t('students.form.studentIdPlaceholder')}
        error={error}
        required
      />
      <Input
        id="sname"
        label={t('students.form.name')}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={t('students.form.namePlaceholder')}
        required
      />
      <Input
        id="sphone"
        label={t('students.form.phone')}
        type="tel"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder={t('students.form.phonePlaceholder')}
      />

      {/* Faculty selector */}
      {faculties.length > 0 && (
        <div>
          <label htmlFor="sfaculty" className="block text-sm font-medium text-secondary mb-1">Faculty</label>
          <select
            id="sfaculty"
            value={selectedFacultyId}
            onChange={(e) => setSelectedFacultyId(e.target.value)}
            className={selectClass}
          >
            <option value="">— No Faculty —</option>
            {faculties.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        </div>
      )}

      {/* Department selector (only shown when faculty selected) */}
      {selectedFacultyId && departments.length > 0 && (
        <div>
          <label htmlFor="sdept" className="block text-sm font-medium text-secondary mb-1">Department</label>
          <select
            id="sdept"
            value={selectedDeptId}
            onChange={(e) => setSelectedDeptId(e.target.value)}
            className={selectClass}
          >
            <option value="">— No Department —</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
      )}

      {classes && classes.length > 0 && (
        <div>
          <label htmlFor="sclass" className="block text-sm font-medium text-secondary mb-1">{t('students.form.class')}</label>
          <select
            id="sclass"
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className={selectClass}
            required
          >
            <option value="">{t('students.selectClass')}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      )}

      <div>
        <Input
          id="spassword"
          label={initial ? 'Change Password (leave blank to keep current)' : `${t('students.form.password')} (Optional - Default is Student ID)`}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={initial ? 'Enter new password or leave blank' : (studentId.trim() ? `Default: ${studentId.trim()}` : 'Default is Student ID')}
        />
        <p className="mt-1 text-xs text-muted">
          {initial
            ? 'Leave blank to keep password unchanged. Default password is the student ID.'
            : 'If left blank, the student will log in using their Student ID as password.'}
        </p>
      </div>
      <div className="flex justify-end gap-3">
        <Button type="button" variant="secondary" onClick={onCancel}>{t('students.modal.cancel')}</Button>
        <Button type="submit" loading={loading}>{initial ? t('students.modal.update') : t('students.modal.create')}</Button>
      </div>
    </form>
  )
}

