import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

export interface ContributionRow {
  id: string
  amount: number
  date: string
}

export interface StudentDashboardData {
  personalTotal: number
  classTotal: number
  expenseTotal: number
  remainingBalance: number
  target: number
  status: 'paid' | 'partial' | 'unpaid'
  contributions: ContributionRow[]
  className: string
  totalStudents: number
  totalPaidStudents: number
  facultyId?: string | null
  departmentId?: string | null
  facultyName: string | null
  departmentName: string | null
  batch: string | null
  classFinanceManager: { id?: string; name: string; phone?: string | null; student_id?: string; role?: string } | null
  facultyFinanceManager: { id?: string; name: string; phone?: string | null; student_id?: string; role?: string } | null
  facultyDetails?: { office_location?: string | null; contact_email?: string | null; contact_phone?: string | null; dean_name?: string | null } | null
  facultyUtilities?: any[]
}

export function useStudentDashboard(userId?: string | null, classId?: string | null) {
  const [data, setData] = useState<StudentDashboardData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!classId || !userId) {
      setData(null)
      setLoading(false)
      return
    }

    setLoading(true)
    let active = true

    // Maximum 5-second wait before clearing the loading spinner on mobile
    const timeout = setTimeout(() => {
      if (active) setLoading(false)
    }, 5000)

    Promise.all([
      supabase
        .from('contributions')
        .select('id, amount, date')
        .eq('student_id', userId)
        .eq('class_id', classId)
        .is('deleted_at', null)
        .order('date', { ascending: false }),
      supabase
        .rpc('get_student_payment_status', { p_class_id: classId })
        .then((res) => res, () => ({ data: [] })),
      supabase
        .from('expenses')
        .select('amount')
        .eq('class_id', classId),
      supabase
        .from('classes')
        .select('name, contribution_target, batch, faculty_id, department_id')
        .eq('id', classId)
        .single(),
      supabase
        .from('student_contribution_targets')
        .select('target_amount')
        .eq('student_id', userId)
        .eq('class_id', classId)
        .maybeSingle(),
      supabase
        .from('profiles')
        .select('faculty_id, department_id')
        .eq('id', userId)
        .single(),
    ])
      .then(async ([myContribRes, statusRes, expenseRes, classRes, customTargetRes, profileRes]) => {
        if (!active) return

        const contributions = (myContribRes?.data ?? []) as ContributionRow[]
        const studentStatuses = (statusRes?.data ?? []) as { student_id: string; total: number }[]
        const expenses = (expenseRes?.data ?? []) as { amount: number }[]
        const classData = classRes?.data as { name: string; contribution_target: number; batch?: string | null; faculty_id?: string | null; department_id?: string | null } | null
        const customTarget = (customTargetRes?.data as any)?.target_amount
        const studentProfile = profileRes?.data as { faculty_id?: string | null; department_id?: string | null } | null

        // Resolve faculty ID and department ID (from profile with fallback to class)
        const facultyId = studentProfile?.faculty_id || classData?.faculty_id || null
        const departmentId = studentProfile?.department_id || classData?.department_id || null

        // Fetch Faculty Name, Department Name, Class Finance Manager, Faculty Finance Manager
        let facultyName: string | null = null
        let departmentName: string | null = null
        let classFinanceManager: { id?: string; name: string; phone?: string | null; student_id?: string; role?: string } | null = null
        let facultyFinanceManager: { id?: string; name: string; phone?: string | null; student_id?: string; role?: string } | null = null
        let facultyDetails: { office_location?: string | null; contact_email?: string | null; contact_phone?: string | null; dean_name?: string | null } | null = null
        let facultyUtilities: any[] = []

        try {
          if (facultyId) {
            const { data: fac } = await supabase
              .from('faculties')
              .select('id, name, office_location, contact_email, contact_phone, dean_name')
              .eq('id', facultyId)
              .single()
            if (fac) {
              facultyName = fac.name
              facultyDetails = {
                office_location: fac.office_location,
                contact_email: fac.contact_email,
                contact_phone: fac.contact_phone,
                dean_name: fac.dean_name,
              }
            }
          }
        } catch {}

        try {
          if (departmentId) {
            const { data: dept } = await supabase.from('departments').select('name').eq('id', departmentId).single()
            if (dept) departmentName = dept.name
          }
        } catch {}

        try {
          const { data: cfm } = await supabase.from('class_finance_managers').select('profile_id').eq('class_id', classId).maybeSingle()
          if (cfm?.profile_id) {
            const { data: cfmProfile } = await supabase.from('profiles').select('id, name, phone, student_id, role').eq('id', cfm.profile_id).single()
            if (cfmProfile) classFinanceManager = cfmProfile
          }
        } catch {}

        try {
          if (facultyId) {
            const { data: ffm } = await supabase.from('faculty_finance_managers').select('profile_id').eq('faculty_id', facultyId).maybeSingle()
            if (ffm?.profile_id) {
              const { data: ffmProfile } = await supabase.from('profiles').select('id, name, phone, student_id, role').eq('id', ffm.profile_id).single()
              if (ffmProfile) facultyFinanceManager = ffmProfile
            }
          }
        } catch {}

        try {
          if (facultyId) {
            const { data: utils } = await supabase
              .from('faculty_utilities')
              .select('*')
              .eq('faculty_id', facultyId)
              .order('name')
            if (utils) facultyUtilities = utils
          }
        } catch {}

        // Use custom per-student target if assigned, otherwise fallback to class default
        const target = customTarget != null ? Number(customTarget) : (classData?.contribution_target ?? 0)
        const personalTotal = contributions.reduce((s: number, c) => s + Number(c.amount), 0)
        const classTotal = studentStatuses.reduce((s: number, st) => s + Number(st.total), 0)
        const expenseTotal = expenses.reduce((s: number, e: { amount: number }) => s + Number(e.amount), 0)
        const status = target > 0 && personalTotal >= target ? 'paid' : personalTotal > 0 ? 'partial' : 'unpaid'
        const totalStudents = studentStatuses.length
        const totalPaidStudents = studentStatuses.filter((st) => target > 0 && Number(st.total) >= target).length

        clearTimeout(timeout)
        setData({
          personalTotal,
          classTotal,
          expenseTotal,
          remainingBalance: classTotal - expenseTotal,
          target,
          status,
          contributions,
          className: classData?.name || 'Class',
          totalStudents,
          totalPaidStudents,
          facultyId,
          departmentId,
          facultyName,
          departmentName,
          batch: classData?.batch || null,
          classFinanceManager,
          facultyFinanceManager,
          facultyDetails,
          facultyUtilities,
        })
        setLoading(false)
      })
      .catch((err) => {
        console.error('Error in useStudentDashboard:', err)
        if (active) {
          clearTimeout(timeout)
          setLoading(false)
        }
      })

    return () => {
      active = false
      clearTimeout(timeout)
    }
  }, [userId, classId])

  return { data, loading }
}
