import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import { moveToRecycleBin } from '../recyclebin/recycleBinManager'
import type { Department } from '../../lib/types'

export function useDepartments(facultyId?: string) {
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    let query = supabase
      .from('departments')
      .select('*, faculties(name)')
      .order('name')
    if (facultyId) query = query.eq('faculty_id', facultyId)
    const { data, error: err } = await query
    if (err) {
      setError(err.message)
    } else {
      setDepartments(
        (data ?? []).map((d: any) => ({
          ...d,
          faculty_name: d.faculties?.name ?? '',
        }))
      )
      setError(null)
    }
    setLoading(false)
  }, [facultyId])

  useEffect(() => { load() }, [load])

  async function create(name: string, faculty_id: string): Promise<string | null> {
    const { error: err } = await supabase.from('departments').insert({ name, faculty_id })
    if (err) return err.message
    await load()
    return null
  }

  async function update(id: string, patch: Partial<Pick<Department, 'name' | 'faculty_id' | 'status'>>): Promise<string | null> {
    const { error: err } = await supabase.from('departments').update(patch).eq('id', id)
    if (err) return err.message
    await load()
    return null
  }

  async function toggleStatus(id: string, currentStatus: string): Promise<string | null> {
    return update(id, { status: currentStatus === 'active' ? 'inactive' : 'active' })
  }

  async function remove(id: string): Promise<string | null> {
    let target = departments.find((d) => d.id === id)
    if (!target) {
      const { data } = await supabase.from('departments').select('*').eq('id', id).single()
      if (data) target = data as Department
    }
    if (!target) return 'Department not found'

    // 1. Move to recycle bin
    const rbErr = await moveToRecycleBin('department', target.id, target.name, target, null)
    if (rbErr) console.warn('[useDepartments] Recycle bin warning:', rbErr)

    // 2. Delete department
    const { error: err } = await supabase.from('departments').delete().eq('id', id)
    if (err) return err.message

    await load()
    return null
  }

  return { departments, loading, error, reload: load, create, update, toggleStatus, remove }
}
