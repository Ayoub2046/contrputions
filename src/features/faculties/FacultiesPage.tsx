import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import { adminCreateUser } from '../../lib/admin-api'
import { useAuth } from '../auth/AuthContext'
import { ROLES } from '../../lib/constants'
import { Card, CardContent } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { FacultyForm } from './FacultyForm'
import { useFaculties } from './useFaculties'
import { useDepartments } from '../departments/useDepartments'
import { DepartmentForm } from '../departments/DepartmentForm'
import { SkeletonTable } from '../../components/ui/Skeleton'
import { formatCurrency, formatDate } from '../../lib/utils'
import {
  Plus,
  Pencil,
  Power,
  Building2,
  BookOpen,
  Users,
  ChevronDown,
  ChevronRight,
  UserCheck,
  Search,
  AlertTriangle,
  School,
  CheckCircle2,
  Wrench,
  ClipboardList,
  MapPin,
  Clock,
  Phone,
  Trash2,
} from 'lucide-react'
import type { Faculty, Department, FacultyUtility, FacultyNeed } from '../../lib/types'

interface FacultySummaryData {
  total_students: number
  total_classes: number
  total_collected: number
  total_expenses: number
  balance: number
}

interface AssignedManager {
  faculty_id: string
  profile_id: string
  name: string
  phone?: string | null
  student_id: string
}

interface FacultyStudent {
  id: string
  student_id: string
  name: string
  phone?: string | null
  department_name?: string | null
  class_name?: string | null
}

export function FacultiesPage() {
  const { user } = useAuth()
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN
  const { faculties, loading, create, update, toggleStatus, remove: removeFaculty } = useFaculties()
  const { departments, create: createDept, update: updateDept, remove: removeDept } = useDepartments()

  const [confirmDeleteFaculty, setConfirmDeleteFaculty] = useState<Faculty | null>(null)
  const [confirmDeleteDept, setConfirmDeleteDept] = useState<Department | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const [showFacultyForm, setShowFacultyForm] = useState(false)
  const [editFaculty, setEditFaculty] = useState<Faculty | null>(null)
  const [expandedFaculty, setExpandedFaculty] = useState<string | null>(null)

  const [showDeptForm, setShowDeptForm] = useState(false)
  const [deptFacultyId, setDeptFacultyId] = useState<string>('')
  const [editDept, setEditDept] = useState<any>(null)

  // Finance managers per faculty
  const [managers, setManagers] = useState<Record<string, AssignedManager>>({})
  const [availableCandidates, setAvailableCandidates] = useState<{ id: string; name: string; student_id: string; role: string }[]>([])
  const [assigningFaculty, setAssigningFaculty] = useState<Faculty | null>(null)
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('')
  const [assignLoading, setAssignLoading] = useState(false)
  const [managerMode, setManagerMode] = useState<'existing' | 'new'>('existing')
  const [newManagerName, setNewManagerName] = useState('')
  const [newManagerId, setNewManagerId] = useState('')
  const [newManagerPhone, setNewManagerPhone] = useState('')
  const [newManagerPassword, setNewManagerPassword] = useState('')

  // Summaries per faculty
  const [summaries, setSummaries] = useState<Record<string, FacultySummaryData>>({})

  // View students modal
  const [viewStudentsFaculty, setViewStudentsFaculty] = useState<Faculty | null>(null)
  const [viewStudentsDept, setViewStudentsDept] = useState<Department | null>(null)
  const [modalStudents, setModalStudents] = useState<FacultyStudent[]>([])
  const [studentsLoading, setStudentsLoading] = useState(false)
  const [studentSearch, setStudentSearch] = useState('')

  // Utilities & Needs tracking for Super Admin & Finance Manager
  const [facultyUtilitiesMap, setFacultyUtilitiesMap] = useState<Record<string, FacultyUtility[]>>({})
  const [facultyNeedsMap, setFacultyNeedsMap] = useState<Record<string, FacultyNeed[]>>({})
  const [viewUtilitiesFaculty, setViewUtilitiesFaculty] = useState<Faculty | null>(null)
  const [viewNeedsFaculty, setViewNeedsFaculty] = useState<Faculty | null>(null)

  const [err, setErr] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Assign-Class-to-Department modal
  const [assignClassFaculty, setAssignClassFaculty] = useState<Faculty | null>(null)
  const [assignClassDept, setAssignClassDept] = useState<Department | null>(null)
  const [assignClassDeptId, setAssignClassDeptId] = useState<string>('')
  const [availableClasses, setAvailableClasses] = useState<{ id: string; name: string; department_id?: string | null; faculty_id?: string | null; student_count?: number }[]>([])
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([])
  const [assignClassLoading, setAssignClassLoading] = useState(false)
  const [assignClassResult, setAssignClassResult] = useState<{ studentsUpdated: number; classesUpdated: number } | null>(null)

  // Load managers and summaries
  const loadExtraData = useCallback(async () => {
    if (faculties.length === 0) return

    // 1. Load assigned finance managers
    const { data: ffmData } = await supabase
      .from('faculty_finance_managers')
      .select('faculty_id, profile_id, profiles(id, name, phone, student_id)')

    if (ffmData) {
      const mgrMap: Record<string, AssignedManager> = {}
      for (const row of ffmData as any[]) {
        if (row.profiles) {
          mgrMap[row.faculty_id] = {
            faculty_id: row.faculty_id,
            profile_id: row.profile_id,
            name: row.profiles.name,
            phone: row.profiles.phone,
            student_id: row.profiles.student_id,
          }
        }
      }
      setManagers(mgrMap)
    }

    // 2. Load summaries per faculty
    const sumMap: Record<string, FacultySummaryData> = {}
    for (const f of faculties) {
      const { data: sumData } = await supabase.rpc('get_faculty_financial_summary', { p_faculty_id: f.id })
      if (sumData && sumData.length > 0) {
        sumMap[f.id] = sumData[0]
      }
    }
    setSummaries(sumMap)

    // 3. Load potential candidates for Finance Manager (admins, finance managers, super admins)
    const { data: candData } = await supabase
      .from('profiles')
      .select('id, name, student_id, role')
      .in('role', ['admin', 'super_admin', 'finance_manager', 'faculty_finance_manager'])
      .order('name')
    if (candData) setAvailableCandidates(candData)

    // 4. Load utilities per faculty
    try {
      const { data: uData } = await supabase.from('faculty_utilities').select('*').order('name')
      if (uData) {
        const uMap: Record<string, FacultyUtility[]> = {}
        for (const u of uData as FacultyUtility[]) {
          if (!uMap[u.faculty_id]) uMap[u.faculty_id] = []
          uMap[u.faculty_id].push(u)
        }
        setFacultyUtilitiesMap(uMap)
      }
    } catch {}

    // 5. Load needs per faculty
    try {
      const { data: nData } = await supabase.from('faculty_needs').select('*').order('created_at', { ascending: false })
      if (nData) {
        const nMap: Record<string, FacultyNeed[]> = {}
        for (const n of nData as FacultyNeed[]) {
          if (!nMap[n.faculty_id]) nMap[n.faculty_id] = []
          nMap[n.faculty_id].push(n)
        }
        setFacultyNeedsMap(nMap)
      }
    } catch {}
  }, [faculties])

  useEffect(() => {
    loadExtraData()
  }, [loadExtraData])

  async function openAssignClassModal(dept: Department | null, faculty: Faculty) {
    setAssignClassFaculty(faculty)
    setAssignClassDept(dept)
    setAssignClassDeptId(dept?.id || '')
    setAssignClassResult(null)
    setSelectedClassIds([])
    const [classesRes, studentsRes] = await Promise.all([
      supabase.from('classes').select('id, name, department_id, faculty_id').order('name'),
      supabase.from('profiles').select('class_id').eq('role', 'student'),
    ])
    const countMap: Record<string, number> = {}
    for (const s of studentsRes.data ?? []) {
      if (s.class_id) countMap[s.class_id] = (countMap[s.class_id] || 0) + 1
    }
    const enriched = (classesRes.data ?? []).map((c: any) => ({
      ...c,
      student_count: countMap[c.id] || 0,
    }))
    setAvailableClasses(enriched)
  }

  async function handleAssignClasses() {
    if (!assignClassFaculty || selectedClassIds.length === 0) return
    setAssignClassLoading(true)
    setErr(null)
    let totalStudents = 0
    let totalClasses = 0
    let assignErr: string | null = null

    for (const classId of selectedClassIds) {
      const { error: clsErr } = await supabase
        .from('classes')
        .update({
          faculty_id: assignClassFaculty.id,
          department_id: assignClassDeptId || null,
        } as never)
        .eq('id', classId)

      if (clsErr) { assignErr = clsErr.message; break }

      const { data: stuData, error: stuErr } = await supabase
        .from('profiles')
        .update({
          faculty_id: assignClassFaculty.id,
          department_id: assignClassDeptId || null,
        } as never)
        .eq('class_id', classId)
        .eq('role', 'student')
        .select('id')

      if (!stuErr && stuData) totalStudents += stuData.length
      totalClasses++
    }

    setAssignClassLoading(false)

    if (assignErr) {
      setErr(assignErr)
    } else {
      setAssignClassResult({ studentsUpdated: totalStudents, classesUpdated: totalClasses })
      const [classesRes, studentsRes] = await Promise.all([
        supabase.from('classes').select('id, name, department_id, faculty_id').order('name'),
        supabase.from('profiles').select('class_id').eq('role', 'student'),
      ])
      const countMap: Record<string, number> = {}
      for (const s of studentsRes.data ?? []) {
        if (s.class_id) countMap[s.class_id] = (countMap[s.class_id] || 0) + 1
      }
      setAvailableClasses((classesRes.data ?? []).map((c: any) => ({
        ...c,
        student_count: countMap[c.id] || 0,
      })))
      setSelectedClassIds([])
      await loadExtraData()
    }
  }

  async function handleSaveFaculty(name: string, description: string) {
    const e = editFaculty
      ? await update(editFaculty.id, { name, description })
      : await create(name, description)
    if (!e) {
      setShowFacultyForm(false)
      setEditFaculty(null)
      setSuccess(`Faculty "${name}" saved successfully.`)
      setTimeout(() => setSuccess(null), 3000)
    }
    return e
  }

  async function handleSaveDept(name: string, faculty_id: string) {
    const e = editDept
      ? await updateDept(editDept.id, { name, faculty_id })
      : await createDept(name, faculty_id)
    if (!e) {
      setShowDeptForm(false)
      setEditDept(null)
      setSuccess(`Department "${name}" saved successfully.`)
      setTimeout(() => setSuccess(null), 3000)
    }
    return e
  }

  async function handleDeleteFaculty() {
    if (!confirmDeleteFaculty) return
    setDeleteLoading(true)
    setErr(null)
    const err = await removeFaculty(confirmDeleteFaculty.id)
    setDeleteLoading(false)
    if (err) {
      setErr(err)
    } else {
      setSuccess(`Faculty "${confirmDeleteFaculty.name}" moved to Recycle Bin.`)
      setConfirmDeleteFaculty(null)
      loadExtraData()
      setTimeout(() => setSuccess(null), 3000)
    }
  }

  async function handleDeleteDept() {
    if (!confirmDeleteDept) return
    setDeleteLoading(true)
    setErr(null)
    const err = await removeDept(confirmDeleteDept.id)
    setDeleteLoading(false)
    if (err) {
      setErr(err)
    } else {
      setSuccess(`Department "${confirmDeleteDept.name}" moved to Recycle Bin.`)
      setConfirmDeleteDept(null)
      loadExtraData()
      setTimeout(() => setSuccess(null), 3000)
    }
  }

  async function handleAssignManager() {
    if (!assigningFaculty || !selectedCandidateId) return
    setAssignLoading(true)
    setErr(null)

    try {
      // 1. Delete existing assignment for this faculty if any
      await supabase.from('faculty_finance_managers').delete().eq('faculty_id', assigningFaculty.id)

      // 2. Insert new assignment
      const { error: insErr } = await supabase.from('faculty_finance_managers').insert({
        faculty_id: assigningFaculty.id,
        profile_id: selectedCandidateId,
      })

      if (insErr) throw insErr

      // 3. Promote candidate role to faculty_finance_manager if not super_admin
      const cand = availableCandidates.find((c) => c.id === selectedCandidateId)
      if (cand && cand.role !== 'super_admin') {
        await supabase.from('profiles').update({ role: 'faculty_finance_manager', faculty_id: assigningFaculty.id }).eq('id', selectedCandidateId)
      }

      setSuccess(`Assigned ${cand?.name || 'Manager'} as Faculty Finance Manager!`)
      setAssigningFaculty(null)
      setSelectedCandidateId('')
      await loadExtraData()
      setTimeout(() => setSuccess(null), 3000)
    } catch (e: any) {
      setErr(e.message || 'Failed to assign finance manager')
    } finally {
      setAssignLoading(false)
    }
  }

  async function handleUpdateNeedStatus(needId: string, newStatus: string) {
    const { error } = await supabase
      .from('faculty_needs')
      .update({ status: newStatus, updated_at: new Date().toISOString() } as never)
      .eq('id', needId)

    if (!error) {
      loadExtraData()
      setSuccess('Need requisition status updated!')
      setTimeout(() => setSuccess(null), 3000)
    }
  }

  async function handleCreateAndAssignManager() {
    if (!assigningFaculty || !newManagerName.trim() || !newManagerId.trim() || !newManagerPassword.trim()) {
      setErr('Please fill in Manager Name, Staff ID, and Password.')
      return
    }
    setAssignLoading(true)
    setErr(null)

    try {
      const res = await adminCreateUser(
        newManagerId.trim(),
        newManagerName.trim(),
        newManagerPassword.trim(),
        null,
        'faculty_finance_manager',
        newManagerPhone.trim() || null,
        undefined,
        assigningFaculty.id,
        null
      )

      if (res.error) throw new Error(res.error)
      if (!res.id) throw new Error('Failed to create manager profile.')

      // Delete existing assignment for this faculty if any
      await supabase.from('faculty_finance_managers').delete().eq('faculty_id', assigningFaculty.id)

      // Insert new assignment
      const { error: insErr } = await supabase.from('faculty_finance_managers').insert({
        faculty_id: assigningFaculty.id,
        profile_id: res.id,
      })
      if (insErr) throw insErr

      setSuccess(`Faculty Manager "${newManagerName}" created and appointed successfully!`)
      setAssigningFaculty(null)
      setNewManagerName('')
      setNewManagerId('')
      setNewManagerPhone('')
      setNewManagerPassword('')
      await loadExtraData()
      setTimeout(() => setSuccess(null), 3000)
    } catch (e: any) {
      setErr(e.message || 'Failed to create faculty manager')
    } finally {
      setAssignLoading(false)
    }
  }

  async function openStudentsModal(faculty: Faculty, dept?: Department) {
    setViewStudentsFaculty(faculty)
    setViewStudentsDept(dept || null)
    setStudentsLoading(true)
    setStudentSearch('')

    let query = supabase
      .from('profiles')
      .select('id, student_id, name, phone, department_id, class_id, departments(name), classes(name)')
      .eq('role', 'student')

    if (dept) {
      query = query.eq('department_id', dept.id)
    } else {
      query = query.eq('faculty_id', faculty.id)
    }

    const { data: stuData } = await query.order('name')
    if (stuData) {
      setModalStudents(
        stuData.map((s: any) => ({
          id: s.id,
          student_id: s.student_id,
          name: s.name,
          phone: s.phone,
          department_name: s.departments?.name || null,
          class_name: s.classes?.name || null,
        }))
      )
    } else {
      setModalStudents([])
    }
    setStudentsLoading(false)
  }

  const deptsByFaculty = departments.reduce<Record<string, typeof departments>>((acc, d) => {
    if (!acc[d.faculty_id]) acc[d.faculty_id] = []
    acc[d.faculty_id].push(d)
    return acc
  }, {})

  const filteredModalStudents = modalStudents.filter(
    (s) =>
      s.name.toLowerCase().includes(studentSearch.toLowerCase()) ||
      s.student_id.toLowerCase().includes(studentSearch.toLowerCase()) ||
      (s.department_name && s.department_name.toLowerCase().includes(studentSearch.toLowerCase()))
  )

  return (
    <div className="space-y-6 w-full max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#ECECEC] dark:border-[#1e3550] pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text flex items-center gap-2">
            <Building2 size={22} className="text-brand-600" />
            Faculty &amp; Department Management
          </h1>
          <p className="text-xs text-[#9FBBDE]">
            Manage university faculties, academic departments, and assign Faculty Finance Managers
          </p>
        </div>
        {isSuperAdmin && (
          <div className="flex gap-2 flex-wrap">
            <Button
              variant="secondary"
              onClick={() => { setDeptFacultyId(''); setEditDept(null); setShowDeptForm(true) }}
            >
              <BookOpen size={15} /> Add Department
            </Button>
            <button
              onClick={() => { setEditFaculty(null); setShowFacultyForm(true) }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#1176BC] to-[#25A8E0] text-white text-xs font-semibold shadow-sm hover:shadow-md hover:opacity-95 transition-all cursor-pointer"
            >
              <Plus size={14} /> New Faculty
            </button>
          </div>
        )}
      </div>

      {err && (
        <div className="p-3 rounded-btn bg-error/10 border border-error/20 text-xs text-error font-medium">{err}</div>
      )}
      {success && (
        <div className="p-3 rounded-btn bg-success/10 border border-success/20 text-xs text-success font-medium">{success}</div>
      )}

      {loading ? (
        <Card><CardContent className="py-8"><SkeletonTable rows={4} cols={4} /></CardContent></Card>
      ) : faculties.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center space-y-3">
            <Building2 size={40} className="mx-auto text-muted" />
            <p className="text-sm font-semibold text-text">No faculties created yet</p>
            <p className="text-xs text-muted">Click "New Faculty" to establish the university academic structure</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {faculties.map((faculty) => {
            const depts = deptsByFaculty[faculty.id] ?? []
            const isExpanded = expandedFaculty === faculty.id
            const mgr = managers[faculty.id]
            const sum = summaries[faculty.id]

            return (
              <Card key={faculty.id} className="overflow-hidden border-[#ECECEC] dark:border-[#1e3550] shadow-sm">
                {/* Faculty Main Row */}
                <div
                  className="flex flex-col lg:flex-row lg:items-center justify-between p-4 gap-4 hover:bg-bg-elevated/40 transition-colors cursor-pointer select-none"
                  onClick={() => setExpandedFaculty(isExpanded ? null : faculty.id)}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <span className="text-muted mt-1.5">
                      {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                    </span>
                    <div className="size-11 rounded-2xl bg-gradient-to-br from-[#1176BC] to-[#25A8E0] flex items-center justify-center shrink-0 shadow-sm text-white">
                      <Building2 size={22} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-base text-text">{faculty.name}</span>
                        <Badge variant={faculty.status === 'active' ? 'success' : 'default'} className="text-[10px]">
                          {faculty.status}
                        </Badge>
                        <span className="text-[11px] font-mono text-muted">
                          ID: {faculty.id.slice(0, 8)}
                        </span>
                        <span className="text-[11px] text-muted">
                          Created: {formatDate(faculty.created_at)}
                        </span>
                      </div>
                      {faculty.description && (
                        <p className="text-xs text-muted line-clamp-1">{faculty.description}</p>
                      )}

                      {/* Assigned Finance Manager pill */}
                      <div className="flex items-center gap-2 pt-1 flex-wrap">
                        <span className="text-[11px] text-muted font-semibold">Finance Manager:</span>
                        {mgr ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-500/20">
                            <UserCheck size={12} />
                            {mgr.name} {mgr.phone ? `(${mgr.phone})` : ''}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-500/20">
                            <AlertTriangle size={11} /> Unassigned
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right side summary & action buttons */}
                  <div className="flex items-center gap-2 self-end lg:self-center shrink-0 flex-wrap" onClick={(e) => e.stopPropagation()}>
                    {/* View Students button */}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openStudentsModal(faculty)}
                      className="text-xs h-8"
                    >
                      <Users size={13} /> View Students ({sum?.total_students ?? 0})
                    </Button>

                    {/* Utilities & Facilities button */}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setViewUtilitiesFaculty(faculty)}
                      className="text-xs h-8 text-sky-700 bg-sky-50 hover:bg-sky-100 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800"
                      title="View campus utilities and facilities registered for this faculty"
                    >
                      <Wrench size={13} /> Utilities &amp; Facilities ({(facultyUtilitiesMap[faculty.id] ?? []).length})
                    </Button>

                    {/* Faculty Needs button */}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setViewNeedsFaculty(faculty)}
                      className="text-xs h-8 text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                      title="View requisitions and departmental needs requested for this faculty"
                    >
                      <ClipboardList size={13} /> Faculty Needs ({(facultyNeedsMap[faculty.id] ?? []).length})
                    </Button>

                    {isSuperAdmin && (
                      <>
                        {/* Assign Finance Manager button */}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setAssigningFaculty(faculty)
                            setSelectedCandidateId(mgr?.profile_id || '')
                          }}
                          className="text-xs h-8"
                        >
                          <UserCheck size={13} /> {mgr ? 'Change Manager' : 'Assign Manager'}
                        </Button>

                        {/* Assign Classes to Faculty */}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openAssignClassModal(null, faculty)}
                          className="text-xs h-8 bg-brand-500/10 text-brand-600 hover:bg-brand-600 hover:text-white"
                          title="Assign classes to this faculty"
                        >
                          <School size={13} /> Assign Classes
                        </Button>

                        {/* Edit faculty */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => { setEditFaculty(faculty); setShowFacultyForm(true) }}
                          title="Edit faculty"
                        >
                          <Pencil size={15} />
                        </Button>

                        {/* Toggle status */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleStatus(faculty.id, faculty.status)}
                          title={faculty.status === 'active' ? 'Deactivate faculty' : 'Activate faculty'}
                        >
                          <Power size={15} className={faculty.status === 'active' ? 'text-success' : 'text-muted'} />
                        </Button>

                        {/* Delete faculty */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setConfirmDeleteFaculty(faculty)}
                          title="Delete faculty (Move to Recycle Bin)"
                          className="text-error hover:bg-error/10 hover:text-error"
                        >
                          <Trash2 size={15} />
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {/* Financial Summary Strip */}
                {sum && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 px-4 py-2.5 bg-bg-elevated/30 border-t border-border/40 text-xs">
                    <div>
                      <span className="text-muted block text-[10px] uppercase font-bold">Students</span>
                      <span className="font-semibold text-text tabular-nums">{sum.total_students}</span>
                    </div>
                    <div>
                      <span className="text-muted block text-[10px] uppercase font-bold">Classes</span>
                      <span className="font-semibold text-text tabular-nums">{sum.total_classes}</span>
                    </div>
                    <div>
                      <span className="text-muted block text-[10px] uppercase font-bold">Collected</span>
                      <span className="font-semibold text-green-700 dark:text-green-400 tabular-nums">{formatCurrency(sum.total_collected)}</span>
                    </div>
                    <div>
                      <span className="text-muted block text-[10px] uppercase font-bold">Expenses</span>
                      <span className="font-semibold text-orange-700 dark:text-orange-400 tabular-nums">{formatCurrency(sum.total_expenses)}</span>
                    </div>
                    <div>
                      <span className="text-muted block text-[10px] uppercase font-bold">Net Balance</span>
                      <span className={`font-semibold tabular-nums ${sum.balance >= 0 ? 'text-green-700 dark:text-green-400' : 'text-red-600'}`}>
                        {formatCurrency(sum.balance)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Expanded: Departments List */}
                {isExpanded && (
                  <div className="border-t border-border/40 bg-bg-elevated/10 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <BookOpen size={15} className="text-brand-600" />
                        <span className="text-xs font-bold text-text uppercase tracking-wider">
                          Departments in {faculty.name} ({depts.length})
                        </span>
                      </div>
                      {isSuperAdmin && (
                        <button
                          onClick={() => { setDeptFacultyId(faculty.id); setEditDept(null); setShowDeptForm(true) }}
                          className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={13} /> Add Department
                        </button>
                      )}
                    </div>

                    {depts.length === 0 ? (
                      <p className="text-xs text-muted italic py-2">No departments assigned to this faculty yet.</p>
                    ) : (
                      <div className="divide-y divide-border/30 rounded-xl border border-border/50 bg-bg-card overflow-hidden">
                        {depts.map((dept) => (
                          <div key={dept.id} className="flex items-center justify-between p-3 hover:bg-bg-elevated/30 transition-colors">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <BookOpen size={14} className="text-brand-600 shrink-0" />
                              <span className="text-sm font-semibold text-text truncate">{dept.name}</span>
                              <Badge variant={dept.status === 'active' ? 'success' : 'default'} className="text-[10px]">
                                {dept.status}
                              </Badge>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => openStudentsModal(faculty, dept)}
                                className="text-xs h-7 px-2"
                              >
                                <Users size={12} /> Students
                              </Button>
                              {isSuperAdmin && (
                                <>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => openAssignClassModal(dept, faculty)}
                                    className="text-xs h-7 px-2 bg-brand-500/10 text-brand-600 hover:bg-brand-600 hover:text-white border-brand-500/20"
                                    title="Assign one or more classes to this department — all students in those classes will be updated automatically"
                                  >
                                    <School size={12} /> Assign Classes
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => { setEditDept(dept); setDeptFacultyId(dept.faculty_id); setShowDeptForm(true) }}
                                    title="Edit department"
                                  >
                                    <Pencil size={13} />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => updateDept(dept.id, { status: dept.status === 'active' ? 'inactive' : 'active' })}
                                    title={dept.status === 'active' ? 'Deactivate department' : 'Activate department'}
                                  >
                                    <Power size={13} className={dept.status === 'active' ? 'text-success' : 'text-muted'} />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setConfirmDeleteDept(dept)}
                                    title="Delete department (Move to Recycle Bin)"
                                    className="text-error hover:bg-error/10 hover:text-error"
                                  >
                                    <Trash2 size={13} />
                                  </Button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {/* Assign Finance Manager Modal (Module 1 & 4) */}
      <Modal
        open={!!assigningFaculty}
        onClose={() => setAssigningFaculty(null)}
        title={`Appoint Faculty Manager — "${assigningFaculty?.name}"`}
      >
        <div className="space-y-4">
          <p className="text-xs text-muted">
            The Faculty Manager can edit faculty profile information, register campus utilities, submit needs &amp; requisitions, and review class finances (without deletion rights).
          </p>

          {/* Mode Tabs */}
          <div className="flex rounded-xl bg-bg-elevated p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setManagerMode('existing')}
              className={`flex-1 py-1.5 rounded-lg transition-all cursor-pointer ${
                managerMode === 'existing'
                  ? 'bg-brand-600 text-white shadow-xs'
                  : 'text-muted hover:text-text'
              }`}
            >
              Choose Existing Staff
            </button>
            <button
              type="button"
              onClick={() => {
                setManagerMode('new')
                if (!newManagerId) setNewManagerId(`FM-${Math.floor(1000 + Math.random() * 9000)}`)
              }}
              className={`flex-1 py-1.5 rounded-lg transition-all cursor-pointer ${
                managerMode === 'new'
                  ? 'bg-brand-600 text-white shadow-xs'
                  : 'text-muted hover:text-text'
              }`}
            >
              + Create New Manager
            </button>
          </div>

          {managerMode === 'existing' ? (
            <div>
              <label className="text-xs font-semibold text-text uppercase tracking-wide block mb-1.5">
                Select Existing Officer / Candidate *
              </label>
              <select
                value={selectedCandidateId}
                onChange={(e) => setSelectedCandidateId(e.target.value)}
                className="w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
              >
                <option value="">-- Choose Staff Member --</option>
                {availableCandidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.student_id}) — Role: {c.role}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3 p-3.5 rounded-xl bg-bg-elevated/40 border border-border/50">
              <div>
                <label className="block text-xs font-semibold text-text mb-1">
                  Manager Full Name *
                </label>
                <input
                  type="text"
                  value={newManagerName}
                  onChange={(e) => setNewManagerName(e.target.value)}
                  placeholder="e.g. Dr. Hassan Ali"
                  className="w-full px-3 py-2 text-xs rounded-btn border border-border bg-bg-card text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-text mb-1">
                    Staff / Manager ID *
                  </label>
                  <input
                    type="text"
                    value={newManagerId}
                    onChange={(e) => setNewManagerId(e.target.value)}
                    placeholder="e.g. FM-1042"
                    className="w-full px-3 py-2 text-xs font-mono rounded-btn border border-border bg-bg-card text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text mb-1">
                    Phone Number (Optional)
                  </label>
                  <input
                    type="tel"
                    value={newManagerPhone}
                    onChange={(e) => setNewManagerPhone(e.target.value)}
                    placeholder="e.g. +252 61 ..."
                    className="w-full px-3 py-2 text-xs rounded-btn border border-border bg-bg-card text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-text mb-1">
                  Login Password *
                </label>
                <input
                  type="password"
                  value={newManagerPassword}
                  onChange={(e) => setNewManagerPassword(e.target.value)}
                  placeholder="Create secure password for manager"
                  className="w-full px-3 py-2 text-xs rounded-btn border border-border bg-bg-card text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
                  required
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t border-border">
            <Button variant="secondary" onClick={() => setAssigningFaculty(null)}>Cancel</Button>
            {managerMode === 'existing' ? (
              <Button
                variant="primary"
                onClick={handleAssignManager}
                disabled={!selectedCandidateId || assignLoading}
              >
                {assignLoading ? 'Assigning…' : 'Confirm Assignment'}
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={handleCreateAndAssignManager}
                disabled={!newManagerName.trim() || !newManagerId.trim() || !newManagerPassword.trim() || assignLoading}
              >
                {assignLoading ? 'Creating…' : 'Create & Appoint Manager'}
              </Button>
            )}
          </div>
        </div>
      </Modal>

      {/* View Enrolled Students Modal (Module 1 & 2) */}
      <Modal
        open={!!viewStudentsFaculty}
        onClose={() => { setViewStudentsFaculty(null); setViewStudentsDept(null) }}
        title={`Enrolled Students — ${viewStudentsDept ? viewStudentsDept.name : viewStudentsFaculty?.name || 'Faculty'}`}
      >
        <div className="space-y-4 max-h-[75vh] flex flex-col">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Search students by name, ID or department..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-btn border border-border bg-bg-card text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
            />
          </div>

          <div className="flex-1 overflow-y-auto">
            {studentsLoading ? (
              <p className="text-xs text-muted text-center py-8">Loading students…</p>
            ) : filteredModalStudents.length === 0 ? (
              <p className="text-xs text-muted text-center py-8">No students found matching your search.</p>
            ) : (
              <div className="divide-y divide-border/40 border border-border/50 rounded-xl overflow-hidden">
                {filteredModalStudents.map((s, i) => (
                  <div key={s.id} className="p-3 flex items-center justify-between text-xs hover:bg-bg-elevated/40">
                    <div>
                      <p className="font-semibold text-text">{i + 1}. {s.name}</p>
                      <p className="font-mono text-muted text-[11px]">{s.student_id} {s.phone ? `· ${s.phone}` : ''}</p>
                    </div>
                    <div className="text-right">
                      {s.department_name && (
                        <span className="px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-600 font-semibold text-[10px] block">
                          {s.department_name}
                        </span>
                      )}
                      {s.class_name && (
                        <span className="text-muted text-[10px] mt-0.5 block">{s.class_name}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-between items-center pt-2 border-t border-border text-xs text-muted">
            <span>Total: {filteredModalStudents.length} student{filteredModalStudents.length !== 1 ? 's' : ''}</span>
            <Button variant="secondary" size="sm" onClick={() => { setViewStudentsFaculty(null); setViewStudentsDept(null) }}>
              Close
            </Button>
          </div>
        </div>
      </Modal>

      {/* Faculty Modal */}
      <Modal
        open={showFacultyForm}
        onClose={() => { setShowFacultyForm(false); setEditFaculty(null) }}
        title={editFaculty ? 'Edit Faculty' : 'New Faculty'}
      >
        <FacultyForm
          initial={editFaculty}
          onSave={handleSaveFaculty}
          onCancel={() => { setShowFacultyForm(false); setEditFaculty(null) }}
        />
      </Modal>

      {/* Department Modal */}
      <Modal
        open={showDeptForm}
        onClose={() => { setShowDeptForm(false); setEditDept(null) }}
        title={editDept ? 'Edit Department' : 'New Department'}
      >
        <DepartmentForm
          initial={editDept}
          faculties={faculties}
          defaultFacultyId={deptFacultyId}
          onSave={handleSaveDept}
          onCancel={() => { setShowDeptForm(false); setEditDept(null) }}
        />
      </Modal>

      {/* Assign Classes to Faculty & Department Modal */}
      <Modal
        open={!!assignClassFaculty}
        onClose={() => { setAssignClassFaculty(null); setAssignClassDept(null); setAssignClassResult(null); setSelectedClassIds([]) }}
        title={assignClassDept ? `🏫 Assign Classes → "${assignClassDept.name}"` : `🏛️ Assign Classes → "${assignClassFaculty?.name}"`}
      >
        <div className="space-y-4">
          <p className="text-xs text-muted">
            Select one or more classes to assign to this {assignClassDept ? 'department' : 'faculty'}. All students currently enrolled in those classes will automatically inherit this academic affiliation.
          </p>

          {assignClassResult && (
            <div className="p-3 rounded-xl bg-success/10 border border-success/20 flex items-start gap-2 text-xs text-success font-medium">
              <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
              <span>
                Done! <strong>{assignClassResult.classesUpdated}</strong> class{assignClassResult.classesUpdated !== 1 ? 'es' : ''} assigned and{' '}
                <strong>{assignClassResult.studentsUpdated}</strong> student{assignClassResult.studentsUpdated !== 1 ? 's' : ''} updated.
              </span>
            </div>
          )}

          {err && (
            <div className="p-3 rounded-xl bg-error/10 border border-error/20 text-xs text-error font-medium flex items-center gap-2">
              <AlertTriangle size={14} /> {err}
            </div>
          )}

          {/* Department selector under this faculty */}
          {assignClassFaculty && (
            <div className="p-3 rounded-xl bg-bg-elevated/40 border border-border/50">
              <label className="block text-xs font-semibold text-text mb-1">
                Target Department <span className="text-muted font-normal">(Optional)</span>
              </label>
              <select
                value={assignClassDeptId}
                onChange={(e) => {
                  setAssignClassDeptId(e.target.value)
                  const found = departments.find((d) => d.id === e.target.value)
                  setAssignClassDept(found || null)
                }}
                className="block w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-xs text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
              >
                <option value="">-- Faculty Only ({assignClassFaculty.name}) --</option>
                {departments
                  .filter((d) => d.faculty_id === assignClassFaculty.id && d.status === 'active')
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      📖 {d.name}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {/* Quick toggle header */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-bold text-text uppercase tracking-wider">
              Classes ({selectedClassIds.length} of {availableClasses.length} selected)
            </span>
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSelectedClassIds(availableClasses.map((c) => c.id))}
                className="text-brand-600 hover:underline font-semibold cursor-pointer"
              >
                Select All
              </button>
              <span className="text-muted">|</span>
              <button
                type="button"
                onClick={() => setSelectedClassIds([])}
                className="text-muted hover:underline font-semibold cursor-pointer"
              >
                Deselect All
              </button>
            </div>
          </div>

          <div className="border border-border/50 rounded-xl overflow-hidden divide-y divide-border/30 max-h-64 overflow-y-auto">
            {availableClasses.length === 0 ? (
              <p className="text-xs text-muted text-center py-6">Loading classes…</p>
            ) : (
              availableClasses.map((cls) => {
                const isAssignedHere = assignClassDeptId
                  ? cls.department_id === assignClassDeptId
                  : cls.faculty_id === assignClassFaculty?.id
                const isChecked = selectedClassIds.includes(cls.id)
                return (
                  <label
                    key={cls.id}
                    className={`flex items-center gap-3 p-3 cursor-pointer transition-colors hover:bg-bg-elevated/40 ${isChecked ? 'bg-brand-500/5' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedClassIds((prev) => [...prev, cls.id])
                        } else {
                          setSelectedClassIds((prev) => prev.filter((id) => id !== cls.id))
                        }
                      }}
                      className="rounded border-border text-brand-600 focus:ring-brand-600/30"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-text truncate">{cls.name}</span>
                        <span className="text-[11px] text-[#9FBBDE] font-medium shrink-0">
                          ({cls.student_count || 0} students)
                        </span>
                      </div>
                      {isAssignedHere && (
                        <span className="text-[10px] font-bold text-success bg-success/10 px-1.5 py-0.5 rounded-full inline-block mt-0.5">
                          Current Unit
                        </span>
                      )}
                    </div>
                    <School size={14} className="text-muted shrink-0" />
                  </label>
                )
              })
            )}
          </div>

          <div className="flex justify-between items-center pt-2 border-t border-border">
            <span className="text-xs text-muted">
              {selectedClassIds.length} class{selectedClassIds.length !== 1 ? 'es' : ''} selected
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => { setAssignClassFaculty(null); setAssignClassDept(null); setAssignClassResult(null); setSelectedClassIds([]) }}
              >
                Close
              </Button>
              <Button
                size="sm"
                loading={assignClassLoading}
                disabled={selectedClassIds.length === 0}
                onClick={handleAssignClasses}
              >
                <School size={13} /> Assign {selectedClassIds.length > 0 ? `${selectedClassIds.length} ` : ''}Class{selectedClassIds.length !== 1 ? 'es' : ''}
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* View Faculty Utilities & Facilities Modal (Super Admin & Finance Manager) */}
      <Modal
        open={!!viewUtilitiesFaculty}
        onClose={() => setViewUtilitiesFaculty(null)}
        title={`🔧 Utilities & Facilities — "${viewUtilitiesFaculty?.name}"`}
      >
        <div className="space-y-4">
          <p className="text-xs text-muted">
            Campus infrastructure, specialized labs, study spaces, and amenities registered by the Faculty Manager.
          </p>

          {(facultyUtilitiesMap[viewUtilitiesFaculty?.id ?? ''] ?? []).length === 0 ? (
            <div className="py-12 text-center space-y-2 rounded-xl bg-bg-elevated/30 border border-dashed border-border/60">
              <Wrench size={32} className="mx-auto text-muted/60" />
              <p className="text-sm font-semibold text-text">No utilities or facilities recorded yet</p>
              <p className="text-xs text-muted">The assigned Faculty Manager has not registered any campus facilities for this faculty.</p>
            </div>
          ) : (
            <div className="divide-y divide-border/40 max-h-[60vh] overflow-y-auto space-y-1 pr-1">
              {(facultyUtilitiesMap[viewUtilitiesFaculty?.id ?? ''] ?? []).map((u) => (
                <div key={u.id} className="py-3.5 space-y-2 first:pt-1">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-text">{u.name}</span>
                        <span className="text-[11px] font-medium text-muted bg-bg-elevated px-2 py-0.5 rounded-md">
                          {u.category}
                        </span>
                      </div>
                    </div>
                    {u.status === 'operational' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        Operational
                      </span>
                    ) : u.status === 'maintenance' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        Maintenance
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                        Closed
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    {u.location && (
                      <span className="flex items-center gap-1">
                        <MapPin size={12} className="text-brand-600 shrink-0" />
                        {u.location}
                      </span>
                    )}
                    {u.operating_hours && (
                      <span className="flex items-center gap-1">
                        <Clock size={12} className="text-brand-600 shrink-0" />
                        {u.operating_hours}
                      </span>
                    )}
                    {u.contact_phone && (
                      <span className="flex items-center gap-1">
                        <Phone size={12} className="text-brand-600 shrink-0" />
                        {u.contact_phone}
                      </span>
                    )}
                  </div>

                  {u.description && (
                    <p className="text-xs text-text/80 bg-bg-elevated/40 p-2.5 rounded-lg border border-border/40">
                      {u.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-between items-center pt-3 border-t border-border text-xs text-muted">
            <span>
              Total: {(facultyUtilitiesMap[viewUtilitiesFaculty?.id ?? ''] ?? []).length} recorded facilit{(facultyUtilitiesMap[viewUtilitiesFaculty?.id ?? ''] ?? []).length !== 1 ? 'ies' : 'y'}
            </span>
            <Button variant="secondary" size="sm" onClick={() => setViewUtilitiesFaculty(null)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>

      {/* View Faculty Needs & Requisitions Modal (Super Admin & Finance Manager) */}
      <Modal
        open={!!viewNeedsFaculty}
        onClose={() => setViewNeedsFaculty(null)}
        title={`📋 Faculty Needs & Requisitions — "${viewNeedsFaculty?.name}"`}
      >
        <div className="space-y-4">
          <p className="text-xs text-muted">
            Equipment requests, academic supplies, repairs, and infrastructure requisitions submitted by the Faculty Manager.
          </p>

          {(facultyNeedsMap[viewNeedsFaculty?.id ?? ''] ?? []).length === 0 ? (
            <div className="py-12 text-center space-y-2 rounded-xl bg-bg-elevated/30 border border-dashed border-border/60">
              <ClipboardList size={32} className="mx-auto text-muted/60" />
              <p className="text-sm font-semibold text-text">No faculty needs recorded yet</p>
              <p className="text-xs text-muted">The assigned Faculty Manager has not submitted any requisitions or departmental needs.</p>
            </div>
          ) : (
            <div className="divide-y divide-border/40 max-h-[60vh] overflow-y-auto space-y-2 pr-1">
              {(facultyNeedsMap[viewNeedsFaculty?.id ?? ''] ?? []).map((n) => (
                <div key={n.id} className="py-3.5 space-y-2 first:pt-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-text">{n.title}</span>
                        <span className="text-[11px] font-medium text-muted bg-bg-elevated px-2 py-0.5 rounded-md">
                          {n.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted flex-wrap">
                        {n.estimated_cost > 0 && (
                          <span className="font-semibold text-text">
                            Est. Cost: <strong className="text-brand-600 dark:text-brand-400">{formatCurrency(n.estimated_cost)}</strong>
                          </span>
                        )}
                        {n.requested_by && (
                          <span>
                            · Requested by: <strong className="text-text">{n.requested_by}</strong>
                          </span>
                        )}
                        <span>· {formatDate(n.created_at)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Priority Badge */}
                      {n.priority === 'urgent' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                          Urgent
                        </span>
                      ) : n.priority === 'high' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          High
                        </span>
                      ) : n.priority === 'medium' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          Medium
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Low
                        </span>
                      )}

                      {/* Status Badge */}
                      {n.status === 'open' ? (
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          Open
                        </span>
                      ) : n.status === 'in_progress' ? (
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                          In Progress
                        </span>
                      ) : n.status === 'fulfilled' ? (
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          Fulfilled
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400">
                          Cancelled
                        </span>
                      )}
                    </div>
                  </div>

                  {n.description && (
                    <p className="text-xs text-text/80 bg-bg-elevated/40 p-2.5 rounded-lg border border-border/40">
                      {n.description}
                    </p>
                  )}

                  {/* Status update controls for Super Admin or Finance Manager */}
                  {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.FINANCE_MANAGER) && (
                    <div className="flex items-center gap-1.5 pt-1.5 flex-wrap">
                      <span className="text-[10px] text-muted font-semibold uppercase tracking-wide">
                        Change Status:
                      </span>
                      {(['open', 'in_progress', 'fulfilled', 'cancelled'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleUpdateNeedStatus(n.id, s)}
                          disabled={n.status === s}
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-lg cursor-pointer transition-all ${
                            n.status === s
                              ? 'bg-brand-500/20 text-brand-600 dark:text-brand-400 font-bold border border-brand-500/30'
                              : 'bg-bg-elevated hover:bg-brand-500/10 text-muted hover:text-brand-600'
                          }`}
                        >
                          {s.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-between items-center pt-3 border-t border-border text-xs text-muted">
            <span>
              Total: {(facultyNeedsMap[viewNeedsFaculty?.id ?? ''] ?? []).length} requisition{(facultyNeedsMap[viewNeedsFaculty?.id ?? ''] ?? []).length !== 1 ? 's' : ''}
            </span>
            <Button variant="secondary" size="sm" onClick={() => setViewNeedsFaculty(null)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>

      {/* Confirm Delete Faculty Modal */}
      <Modal
        open={!!confirmDeleteFaculty}
        onClose={() => setConfirmDeleteFaculty(null)}
        title="Move Faculty to Recycle Bin"
      >
        <div className="space-y-4">
          <p className="text-sm text-text">
            Are you sure you want to delete <strong className="text-brand-600 dark:text-brand-400">"{confirmDeleteFaculty?.name}"</strong>?
          </p>
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <AlertTriangle size={14} className="shrink-0" /> It will be moved to the Recycle Bin
            </p>
            <p className="text-[11px] text-muted">
              You can restore it anytime from the Recycle Bin. Any academic departments belonging to this faculty will also be moved to the Recycle Bin.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button variant="secondary" onClick={() => setConfirmDeleteFaculty(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteLoading}
              onClick={handleDeleteFaculty}
            >
              <Trash2 size={14} /> Move to Recycle Bin
            </Button>
          </div>
        </div>
      </Modal>

      {/* Confirm Delete Department Modal */}
      <Modal
        open={!!confirmDeleteDept}
        onClose={() => setConfirmDeleteDept(null)}
        title="Move Department to Recycle Bin"
      >
        <div className="space-y-4">
          <p className="text-sm text-text">
            Are you sure you want to delete <strong className="text-brand-600 dark:text-brand-400">"{confirmDeleteDept?.name}"</strong>?
          </p>
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <AlertTriangle size={14} className="shrink-0" /> It will be moved to the Recycle Bin
            </p>
            <p className="text-[11px] text-muted">
              You can restore this department anytime from the Recycle Bin.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button variant="secondary" onClick={() => setConfirmDeleteDept(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteLoading}
              onClick={handleDeleteDept}
            >
              <Trash2 size={14} /> Move to Recycle Bin
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
