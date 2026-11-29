import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import { moveToRecycleBin } from '../recyclebin/recycleBinManager'
import type { Faculty } from '../../lib/types'

export function useFaculties() {
  const [faculties, setFaculties] = useState<Faculty[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error: err } = await supabase
      .from('faculties')
      .select('*')
      .order('name')
    if (err) {
      setError(err.message)
    } else {
      setFaculties(data ?? [])
      setError(null)
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  async function create(name: string, description?: string): Promise<string | null> {
    const { error: err } = await supabase.from('faculties').insert({ name, description: description || null })
    if (err) return err.message
    await load()
    return null
  }

  async function update(id: string, patch: Partial<Pick<Faculty, 'name' | 'description' | 'status'>>): Promise<string | null> {
    const { error: err } = await supabase.from('faculties').update(patch).eq('id', id)
    if (err) return err.message
    await load()
    return null
  }

  async function toggleStatus(id: string, currentStatus: string): Promise<string | null> {
    return update(id, { status: currentStatus === 'active' ? 'inactive' : 'active' })
  }

  async function remove(id: string): Promise<string | null> {
    let target = faculties.find((f) => f.id === id)
    if (!target) {
      const { data } = await supabase.from('faculties').select('*').eq('id', id).single()
      if (data) target = data as Faculty
    }
    if (!target) return 'Faculty not found'

    // 1. If faculty has departments, move them to recycle bin and remove them to avoid FK RESTRICT violation
    const { data: deptRows } = await supabase.from('departments').select('*').eq('faculty_id', id)
    if (deptRows && deptRows.length > 0) {
      for (const dept of deptRows) {
        await moveToRecycleBin('department', dept.id, dept.name, dept, null)
      }
      await supabase.from('departments').delete().eq('faculty_id', id)
    }

    // 2. Move faculty to recycle bin
    const rbErr = await moveToRecycleBin('faculty', target.id, target.name, target, null)
    if (rbErr) console.warn('[useFaculties] Recycle bin warning:', rbErr)

    // 3. Delete faculty from faculties table
    const { error: err } = await supabase.from('faculties').delete().eq('id', id)
    if (err) return err.message

    await load()
    return null
  }

  return { faculties, loading, error, reload: load, create, update, toggleStatus, remove }
}
