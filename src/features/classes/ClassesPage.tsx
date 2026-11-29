import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { ClassForm } from './ClassForm'
import { AssignAdminsModal } from './AssignAdminsModal'
import { useClasses, type ClassWithMetrics } from './useClasses'
import { useStudents } from '../students/useStudents'
import { StudentImport } from '../students/StudentImport'
import { StudentForm } from '../students/StudentForm'
import { ROLES } from '../../lib/constants'
import { formatCurrency } from '../../lib/utils'
import { supabase } from '../../lib/supabase'
import type { Faculty, Department } from '../../lib/types'
import {
  Plus, Pencil, Trash2, UserPlus, School, Calendar,
  TrendingUp, Users, Target, ChevronRight, GraduationCap,
  Upload, DollarSign, Layers, CheckCircle2, AlertTriangle
} from 'lucide-react'

function formatDate(date: string) {
  return new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

/** Card shown for each class — used by both super_admin and regular admin */
function ClassCard({
  c,
  canEdit,
  onEdit,
  onAssign,
  onDelete,
  onImportStudents,
  onAddStudent,
  onSelectClass,
}: {
  c: ClassWithMetrics
  canEdit: boolean
  onEdit?: () => void
  onAssign?: () => void
  onDelete?: () => void
  onImportStudents?: () => void
  onAddStudent?: () => void
  onSelectClass: () => void
}) {
  const target = c.contribution_target || 0

  return (
    <div className="group relative flex flex-col rounded-2xl border border-[#ECECEC] dark:border-[#1e3550] bg-white dark:bg-[#132033] shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden">
      {/* Top accent bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#1176BC] to-[#25A8E0]" />

      <div className="flex flex-col flex-1 p-5 gap-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div
            onClick={onSelectClass}
            className="flex items-center gap-3 cursor-pointer min-w-0"
            title="Click to select this class"
          >
            <div className="size-11 rounded-xl bg-gradient-to-br from-[#1176BC] to-[#25A8E0] flex items-center justify-center shadow-sm shrink-0 group-hover:scale-105 transition-transform">
              <GraduationCap size={22} className="text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base text-[#1a2332] dark:text-[#e8f0f8] truncate hover:text-[#1176BC] transition-colors">
                {c.name}
              </h3>
              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                <span className="flex items-center gap-1 text-[11px] text-[#9FBBDE]">
                  <Calendar size={11} />
                  <span>{formatDate(c.created_at)}</span>
                </span>
                {c.batch && (
                  <span className="text-[10px] font-semibold text-brand-600 dark:text-brand-400 bg-brand-500/10 px-1.5 py-0.5 rounded-md">
                    {c.batch}
                  </span>
                )}
                {c.faculty_name && (
                  <span className="text-[10px] font-semibold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 px-1.5 py-0.5 rounded-md flex items-center gap-1">
                    🏛️ {c.faculty_name}
                  </span>
                )}
                {c.department_name && (
                  <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 px-1.5 py-0.5 rounded-md flex items-center gap-1">
                    📖 {c.department_name}
                  </span>
                )}
              </div>
            </div>
          </div>

          {canEdit && (
            <div className="flex items-center gap-1 shrink-0">
              {onAssign && (
                <button
                  onClick={onAssign}
                  title="Assign Admins"
                  className="p-1.5 rounded-lg hover:bg-[#EAF4FB] dark:hover:bg-[#1176BC]/20 text-[#9FBBDE] hover:text-[#1176BC] transition-colors cursor-pointer"
                >
                  <UserPlus size={15} />
                </button>
              )}
              {onEdit && (
                <button
                  onClick={onEdit}
                  title="Edit Class"
                  className="p-1.5 rounded-lg hover:bg-[#EAF4FB] dark:hover:bg-[#1176BC]/20 text-[#9FBBDE] hover:text-[#1176BC] transition-colors cursor-pointer"
                >
                  <Pencil size={15} />
                </button>
              )}
              {onDelete && (
                <button
                  onClick={onDelete}
                  title="Delete Class"
                  className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-[#9FBBDE] hover:text-red-500 transition-colors cursor-pointer"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          {/* Total Enrolled Students */}
          <div className="rounded-xl bg-[#EAF4FB] dark:bg-[#0d2a40] p-3">
            <div className="flex items-center gap-1.5 mb-1">
              <Users size={12} className="text-[#1176BC]" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9FBBDE]">Enrolled</span>
            </div>
            <p className="text-base font-bold text-[#1176BC] tabular-nums">
              {c.student_count} <span className="text-xs font-normal text-[#9FBBDE]">students</span>
            </p>
          </div>

          {/* Total Income */}
          <div className="rounded-xl bg-[#f0fdf4] dark:bg-[#064e3b]/30 p-3">
            <div className="flex items-center gap-1.5 mb-1">
              <DollarSign size={12} className="text-[#0C9B5E]" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9FBBDE]">Total Income</span>
            </div>
            <p className="text-base font-bold text-[#0C9B5E] tabular-nums">
              {formatCurrency(c.total_income || 0)}
            </p>
          </div>

          {/* Target Amount */}
          <div className="rounded-xl bg-[#ECECEC]/60 dark:bg-[#1a2d42] p-3">
            <div className="flex items-center gap-1.5 mb-1">
              <Target size={12} className="text-[#1176BC]" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9FBBDE]">Target / Student</span>
            </div>
            <p className="text-sm font-bold text-[#1176BC] tabular-nums">
              {formatCurrency(target)}
            </p>
          </div>

          {/* Target Pool */}
          <div className="rounded-xl bg-[#ECECEC]/60 dark:bg-[#1a2d42] p-3">
            <div className="flex items-center gap-1.5 mb-1">
              <TrendingUp size={12} className="text-[#25A8E0]" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9FBBDE]">Target Pool</span>
            </div>
            <p className="text-sm font-bold text-[#25A8E0] tabular-nums">
              {formatCurrency(target * (c.student_count || 1))}
            </p>
          </div>
        </div>

        {/* Direct Action Buttons on Card */}
        <div className="pt-2 border-t border-[#ECECEC] dark:border-[#1e3550] flex items-center justify-between gap-2 mt-auto">
          {onImportStudents && onAddStudent ? (
            <div className="flex items-center gap-1.5">
              <button
                onClick={onImportStudents}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAF4FB] dark:bg-[#0d2a40] hover:bg-[#1176BC] hover:text-white text-xs font-semibold text-[#1176BC] transition-all cursor-pointer shadow-2xs"
                title="Import CSV students directly into this class (Super Admin only)"
              >
                <Upload size={12} />
                <span>Import CSV</span>
              </button>
              <button
                onClick={onAddStudent}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#132033] hover:bg-[#EAF4FB] dark:hover:bg-[#0d2a40] border border-[#ECECEC] dark:border-[#1e3550] text-xs font-semibold text-[#1a2332] dark:text-[#e8f0f8] transition-all cursor-pointer shadow-2xs"
                title="Add individual student to this class (Super Admin only)"
              >
                <Plus size={12} />
                <span>Add Student</span>
              </button>
            </div>
          ) : (
            <span className="text-xs text-[#9FBBDE] font-medium">Assigned Class View</span>
          )}

          <button
            onClick={onSelectClass}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1176BC] hover:underline transition-colors cursor-pointer ml-auto"
            title="View students in this class"
          >
            <span>View Students</span>
            <ChevronRight size={13} />
          </button>
        </div>
      </div>
    </div>
  )
}

function AdminClassesView({
  classes,
  loading,
  onSelectClass,
}: {
  classes: ClassWithMetrics[]
  loading: boolean
  onSelectClass: (cls: ClassWithMetrics) => void
}) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl border border-[#ECECEC] dark:border-[#1e3550] bg-white dark:bg-[#132033] p-5 animate-pulse">
            <div className="h-11 w-11 rounded-xl bg-[#ECECEC] dark:bg-[#1e3550] mb-4" />
            <div className="h-5 w-32 bg-[#ECECEC] dark:bg-[#1e3550] rounded mb-2" />
            <div className="h-3 w-24 bg-[#ECECEC] dark:bg-[#1e3550] rounded" />
          </div>
        ))}
      </div>
    )
  }

  if (classes.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#9FBBDE]/40 bg-white dark:bg-[#132033] py-16 flex flex-col items-center gap-3 text-[#9FBBDE]">
        <School size={44} className="opacity-40" />
        <p className="text-sm font-medium">No classes assigned yet</p>
        <p className="text-xs text-[#C6CACB]">Contact your super admin to assign you to a class.</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
      {classes.map((c) => (
        <ClassCard
          key={c.id}
          c={c}
          canEdit={false}
          onSelectClass={() => onSelectClass(c)}
        />
      ))}
    </div>
  )
}

export function ClassesPage() {
  const { t } = useTranslation()
  const { user, setActiveClassId } = useAuth()
  const navigate = useNavigate()
  const { classes, loading, create, update, remove, assignClassToDepartment, refetch } = useClasses()
  const { create: createStudent, importCSV } = useStudents(null)

  const [showForm, setShowForm] = useState(false)
  const [editClass, setEditClass] = useState<{ id: string; name: string; contribution_target?: number; faculty_id?: string | null; department_id?: string | null; batch?: string | null } | null>(null)
  const [assignTo, setAssignTo] = useState<{ id: string; name: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Direct Student Import & Add Modals in Classes Page
  const [targetClassForImport, setTargetClassForImport] = useState<ClassWithMetrics | null>(null)
  const [targetClassForAdd, setTargetClassForAdd] = useState<ClassWithMetrics | null>(null)

  // Bulk Assign Faculty + Department
  const [showBulkAssign, setShowBulkAssign] = useState(false)
  const [bulkSelectedIds, setBulkSelectedIds] = useState<string[]>([])
  const [bulkFacultyId, setBulkFacultyId] = useState('')
  const [bulkDeptId, setBulkDeptId] = useState('')
  const [bulkFaculties, setBulkFaculties] = useState<Faculty[]>([])
  const [bulkDepts, setBulkDepts] = useState<Department[]>([])
  const [bulkLoading, setBulkLoading] = useState(false)
  const [bulkResult, setBulkResult] = useState<{ classesUpdated: number; studentsUpdated: number } | null>(null)
  const [bulkError, setBulkError] = useState<string | null>(null)

  async function openBulkAssign() {
    setShowBulkAssign(true)
    setBulkSelectedIds([])
    setBulkFacultyId('')
    setBulkDeptId('')
    setBulkDepts([])
    setBulkResult(null)
    setBulkError(null)
    const { data } = await supabase.from('faculties').select('*').eq('status', 'active').order('name')
    setBulkFaculties(data ?? [])
  }

  useEffect(() => {
    if (!bulkFacultyId) { setBulkDepts([]); setBulkDeptId(''); return }
    supabase.from('departments').select('*').eq('faculty_id', bulkFacultyId).eq('status', 'active').order('name')
      .then(({ data }) => setBulkDepts(data ?? []))
    setBulkDeptId('')
  }, [bulkFacultyId])

  async function handleBulkAssign() {
    if (bulkSelectedIds.length === 0 || !bulkFacultyId) return
    setBulkLoading(true)
    setBulkError(null)
    let totalStudents = 0
    let totalClasses = 0
    let assignErr: string | null = null

    for (const classId of bulkSelectedIds) {
      const { error: clsErr } = await supabase
        .from('classes')
        .update({
          faculty_id: bulkFacultyId,
          department_id: bulkDeptId || null,
        } as never)
        .eq('id', classId)

      if (clsErr) { assignErr = clsErr.message; break }

      const { data: stuData, error: stuErr } = await supabase
        .from('profiles')
        .update({
          faculty_id: bulkFacultyId,
          department_id: bulkDeptId || null,
        } as never)
        .eq('class_id', classId)
        .eq('role', 'student')
        .select('id')

      if (!stuErr && stuData) totalStudents += stuData.length
      totalClasses++
    }

    setBulkLoading(false)

    if (assignErr) {
      setBulkError(assignErr)
    } else {
      setBulkResult({ classesUpdated: totalClasses, studentsUpdated: totalStudents })
      setBulkSelectedIds([])
      refetch()
    }
  }

  function handleSelectClass(c: ClassWithMetrics) {
    setActiveClassId(c.id)
    navigate('/students')
  }

  const availableClassesForImport = classes.map((c) => ({ id: c.id, name: c.name }))

  if (user?.role !== ROLES.SUPER_ADMIN) {
    const isFinanceManager = user?.role === ROLES.FINANCE_MANAGER
    return (
      <div className="space-y-6 w-full max-w-7xl mx-auto">
        {/* Page header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-gradient-to-br from-[#1176BC] to-[#25A8E0] flex items-center justify-center shadow-sm">
              <School size={20} className="text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#1a2332] dark:text-[#e8f0f8]">
                {isFinanceManager ? 'All Classes Financial Overview' : 'My Classes'}
              </h1>
              <p className="text-xs text-[#9FBBDE]">
                {isFinanceManager
                  ? 'Select any class to inspect students who paid and pending dues'
                  : 'Classes assigned to your admin account'}
              </p>
            </div>
          </div>
        </div>
        <AdminClassesView
          classes={classes}
          loading={loading}
          onSelectClass={handleSelectClass}
        />

        {/* Import Students Modal */}
        {targetClassForImport && (
          <Modal
            open={!!targetClassForImport}
            onClose={() => { setTargetClassForImport(null); refetch() }}
            title={`📥 Import Students into "${targetClassForImport.name}"`}
          >
            <StudentImport
              availableClasses={availableClassesForImport}
              selectedClassId={targetClassForImport.id}
              onSelectClassId={(id) => {
                const found = classes.find((c) => c.id === id)
                if (found) setTargetClassForImport(found)
              }}
              onImport={async (rows, targetClassId) => {
                const res = await importCSV(rows, targetClassId)
                refetch()
                return res
              }}
            />
          </Modal>
        )}

        {/* Add Individual Student Modal */}
        {targetClassForAdd && (
          <Modal
            open={!!targetClassForAdd}
            onClose={() => { setTargetClassForAdd(null); refetch() }}
            title={`👤 Add Student to "${targetClassForAdd.name}"`}
          >
            <StudentForm
              classId={targetClassForAdd.id}
              classes={availableClassesForImport}
              initial={{
                id: '',
                student_id: '',
                name: '',
                class_id: targetClassForAdd.id,
                faculty_id: targetClassForAdd.faculty_id,
                department_id: targetClassForAdd.department_id,
              }}
              onSave={async (studentId, name, password, classId, phone, facultyId, departmentId) => {
                const err = await createStudent(
                  studentId,
                  name,
                  password || studentId,
                  classId || targetClassForAdd.id,
                  phone,
                  facultyId || targetClassForAdd.faculty_id || null,
                  departmentId || targetClassForAdd.department_id || null
                )
                if (!err) {
                  setTargetClassForAdd(null)
                  refetch()
                }
                return err
              }}
              onCancel={() => setTargetClassForAdd(null)}
            />
          </Modal>
        )}
      </div>
    )
  }

  async function handleDelete() {
    if (!confirmDelete) return
    setDeleting(true)
    await remove(confirmDelete)
    setConfirmDelete(null)
    setDeleting(false)
  }

  const confirmClass = classes.find((c) => c.id === confirmDelete)
  const totalStudentsEnrolled = classes.reduce((s, c) => s + (c.student_count || 0), 0)
  const totalIncomeAll = classes.reduce((s, c) => s + (c.total_income || 0), 0)
  const totalTargetPool = classes.reduce((s, c) => s + (c.contribution_target || 0) * (c.student_count || 1), 0)

  return (
    <div className="space-y-6 w-full max-w-7xl mx-auto">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="size-11 rounded-2xl bg-gradient-to-br from-[#1176BC] to-[#25A8E0] flex items-center justify-center shadow-md">
            <School size={22} className="text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#1a2332] dark:text-[#e8f0f8]">
              {t('classes.superAdmin.title')}
            </h1>
            <p className="text-xs text-[#9FBBDE]">{classes.length} registered class{classes.length !== 1 ? 'es' : ''}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={openBulkAssign}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#1176BC] text-[#1176BC] dark:text-[#25A8E0] bg-white dark:bg-[#132033] text-sm font-semibold hover:bg-[#EAF4FB] dark:hover:bg-[#1176BC]/10 transition-all cursor-pointer active:scale-95"
          >
            <Layers size={15} />
            Bulk Assign Faculty &amp; Dept
          </button>
          <button
            onClick={() => { setEditClass(null); setShowForm(true) }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#1176BC] to-[#25A8E0] text-white text-sm font-semibold shadow-sm hover:shadow-md hover:opacity-95 transition-all cursor-pointer active:scale-95"
          >
            <Plus size={16} />
            {t('classes.superAdmin.new')}
          </button>
        </div>
      </div>

      {/* Stats strip */}
      {!loading && classes.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Total Classes', value: classes.length, icon: School, color: '#1176BC', bg: '#EAF4FB' },
            {
              label: 'Total Students',
              value: `${totalStudentsEnrolled} enrolled`,
              icon: Users,
              color: '#25A8E0',
              bg: '#EAF4FB',
            },
            {
              label: 'Total Income',
              value: formatCurrency(totalIncomeAll),
              icon: DollarSign,
              color: '#0C9B5E',
              bg: '#f0fdf4',
            },
            {
              label: 'Total Target Pool',
              value: formatCurrency(totalTargetPool),
              icon: Target,
              color: '#d97706',
              bg: '#fffbeb',
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-[#ECECEC] dark:border-[#1e3550] bg-white dark:bg-[#132033] p-4 flex items-center gap-3 shadow-2xs"
            >
              <div
                className="size-9 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: stat.bg }}
              >
                <stat.icon size={18} style={{ color: stat.color }} />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-[#9FBBDE] font-medium">{stat.label}</p>
                <p className="text-base font-bold text-[#1a2332] dark:text-[#e8f0f8] truncate">{stat.value}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Class cards grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="rounded-2xl border border-[#ECECEC] dark:border-[#1e3550] bg-white dark:bg-[#132033] p-5 animate-pulse">
              <div className="h-11 w-11 rounded-xl bg-[#ECECEC] dark:bg-[#1e3550] mb-4" />
              <div className="h-5 w-32 bg-[#ECECEC] dark:bg-[#1e3550] rounded mb-2" />
              <div className="h-3 w-24 bg-[#ECECEC] dark:bg-[#1e3550] rounded mb-4" />
              <div className="grid grid-cols-2 gap-2">
                <div className="h-14 rounded-xl bg-[#ECECEC] dark:bg-[#1e3550]" />
                <div className="h-14 rounded-xl bg-[#ECECEC] dark:bg-[#1e3550]" />
              </div>
            </div>
          ))}
        </div>
      ) : classes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#9FBBDE]/40 bg-white dark:bg-[#132033] py-20 flex flex-col items-center gap-3 text-[#9FBBDE]">
          <School size={48} className="opacity-30" />
          <p className="text-base font-semibold text-[#1a2332] dark:text-[#e8f0f8]">No classes yet</p>
          <p className="text-sm text-[#9FBBDE]">Click "New Class" to create your first class.</p>
          <button
            onClick={() => { setEditClass(null); setShowForm(true) }}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1176BC] text-white text-sm font-semibold hover:bg-[#0D5A8A] transition-colors cursor-pointer"
          >
            <Plus size={15} /> Create First Class
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {classes.map((c) => (
            <ClassCard
              key={c.id}
              c={c}
              canEdit={true}
              onEdit={() => { setEditClass({ id: c.id, name: c.name, contribution_target: c.contribution_target, faculty_id: c.faculty_id, department_id: c.department_id, batch: c.batch }); setShowForm(true) }}
              onAssign={() => setAssignTo({ id: c.id, name: c.name })}
              onDelete={() => setConfirmDelete(c.id)}
              onImportStudents={() => setTargetClassForImport(c)}
              onAddStudent={() => setTargetClassForAdd(c)}
              onSelectClass={() => handleSelectClass(c)}
            />
          ))}
        </div>
      )}

      {/* Direct CSV Import Modal in Classes Page */}
      {targetClassForImport && (
        <Modal
          open={!!targetClassForImport}
          onClose={() => { setTargetClassForImport(null); refetch() }}
          title={`📥 Import Students into "${targetClassForImport.name}"`}
        >
          <StudentImport
            availableClasses={availableClassesForImport}
            selectedClassId={targetClassForImport.id}
            onSelectClassId={(id) => {
              const found = classes.find((c) => c.id === id)
              if (found) setTargetClassForImport(found)
            }}
            onImport={async (rows, targetClassId) => {
              const res = await importCSV(rows, targetClassId)
              refetch()
              return res
            }}
          />
        </Modal>
      )}

      {/* Direct Add Individual Student Modal in Classes Page */}
      {targetClassForAdd && (
        <Modal
          open={!!targetClassForAdd}
          onClose={() => { setTargetClassForAdd(null); refetch() }}
          title={`👤 Add Student to "${targetClassForAdd.name}"`}
        >
          <StudentForm
            classId={targetClassForAdd.id}
            classes={availableClassesForImport}
            initial={{
              id: '',
              student_id: '',
              name: '',
              class_id: targetClassForAdd.id,
              faculty_id: targetClassForAdd.faculty_id,
              department_id: targetClassForAdd.department_id,
            }}
            onSave={async (studentId, name, password, classId, phone, facultyId, departmentId) => {
              const err = await createStudent(
                studentId,
                name,
                password || studentId,
                classId || targetClassForAdd.id,
                phone,
                facultyId || targetClassForAdd.faculty_id || null,
                departmentId || targetClassForAdd.department_id || null
              )
              if (!err) {
                setTargetClassForAdd(null)
                refetch()
              }
              return err
            }}
            onCancel={() => setTargetClassForAdd(null)}
          />
        </Modal>
      )}

      {/* Create / Edit Class Modal */}
      <Modal
        open={showForm}
        onClose={() => { setShowForm(false); setEditClass(null) }}
        title={editClass ? t('classes.form.editTitle') : t('classes.superAdmin.new')}
      >
        <ClassForm
          initial={editClass ?? undefined}
          onSave={async (name, target, facultyId, batch, departmentId) => {
            let err: string | null = null
            if (editClass) {
              err = await update(editClass.id, name, target, facultyId, batch, departmentId)
              // cascade department to enrolled students if department changed
              if (!err && (departmentId !== undefined || facultyId !== undefined)) {
                await assignClassToDepartment(editClass.id, departmentId ?? null, facultyId ?? null)
              }
            } else {
              err = await create(name, target, facultyId, batch, departmentId)
            }
            if (!err) { setShowForm(false); setEditClass(null) }
            return err
          }}
          onCancel={() => { setShowForm(false); setEditClass(null) }}
        />
      </Modal>

      {/* Assign Admins Modal */}
      {assignTo && (
        <AssignAdminsModal
          open={!!assignTo}
          onClose={() => setAssignTo(null)}
          classId={assignTo.id}
          className={assignTo.name}
        />
      )}

      {/* Delete Confirm */}
      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="Delete Class"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#4a5a72] dark:text-[#9FBBDE]">
            Are you sure you want to delete{' '}
            <span className="font-bold text-[#1a2332] dark:text-[#e8f0f8]">"{confirmClass?.name}"</span>?
            This will permanently remove all associated data.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button
              variant="danger"
              loading={deleting}
              onClick={handleDelete}
            >
              <Trash2 size={15} /> Delete Class
            </Button>
          </div>
        </div>
      </Modal>

      {/* Bulk Assign Faculty & Department Modal */}
      <Modal
        open={showBulkAssign}
        onClose={() => setShowBulkAssign(false)}
        title="🏛️ Bulk Assign Faculty & Department"
      >
        <div className="space-y-4">
          <p className="text-xs text-[#9FBBDE]">
            Select multiple classes below to assign their <strong>Faculty</strong> and <strong>Department</strong> at once.
            All students currently enrolled in the selected classes will automatically be updated with this academic affiliation.
          </p>

          {bulkResult && (
            <div className="p-3 rounded-xl bg-success/10 border border-success/20 flex items-start gap-2 text-xs text-success font-medium">
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              <span>
                Done! Assigned <strong>{bulkResult.classesUpdated}</strong> classes and updated{' '}
                <strong>{bulkResult.studentsUpdated}</strong> students.
              </span>
            </div>
          )}

          {bulkError && (
            <div className="p-3 rounded-xl bg-error/10 border border-error/20 flex items-start gap-2 text-xs text-error font-medium">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>{bulkError}</span>
            </div>
          )}

          {/* Academic Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-bg-elevated/40 border border-border/50">
            <div>
              <label className="block text-xs font-semibold text-text mb-1">
                Target Faculty <span className="text-error">*</span>
              </label>
              <select
                value={bulkFacultyId}
                onChange={(e) => setBulkFacultyId(e.target.value)}
                className="block w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-xs text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
              >
                <option value="">-- Choose Faculty --</option>
                {bulkFaculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    🏛️ {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text mb-1">
                Target Department <span className="text-muted font-normal">(Optional)</span>
              </label>
              <select
                value={bulkDeptId}
                onChange={(e) => setBulkDeptId(e.target.value)}
                disabled={!bulkFacultyId || bulkDepts.length === 0}
                className="block w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-xs text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30 disabled:opacity-50"
              >
                <option value="">-- No Department (Faculty Only) --</option>
                {bulkDepts.map((d) => (
                  <option key={d.id} value={d.id}>
                    📖 {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Classes Checklist Header */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-bold text-text uppercase tracking-wider">
              Select Classes ({bulkSelectedIds.length} of {classes.length} selected)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBulkSelectedIds(classes.map((c) => c.id))}
                className="text-xs text-brand-600 hover:underline font-semibold cursor-pointer"
              >
                Select All
              </button>
              <span className="text-muted text-xs">|</span>
              <button
                type="button"
                onClick={() => setBulkSelectedIds([])}
                className="text-xs text-muted hover:underline font-semibold cursor-pointer"
              >
                Deselect All
              </button>
            </div>
          </div>

          {/* Classes List */}
          <div className="border border-border/50 rounded-xl overflow-hidden divide-y divide-border/30 max-h-64 overflow-y-auto">
            {classes.length === 0 ? (
              <p className="text-xs text-muted text-center py-6">No classes available.</p>
            ) : (
              classes.map((c) => {
                const isSelected = bulkSelectedIds.includes(c.id)
                return (
                  <label
                    key={c.id}
                    className={`flex items-center gap-3 p-3 cursor-pointer transition-colors hover:bg-bg-elevated/40 ${
                      isSelected ? 'bg-brand-500/5' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setBulkSelectedIds((prev) => [...prev, c.id])
                        } else {
                          setBulkSelectedIds((prev) => prev.filter((id) => id !== c.id))
                        }
                      }}
                      className="rounded border-border text-brand-600 focus:ring-brand-600/30"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-text truncate">{c.name}</span>
                        <span className="text-[11px] text-[#9FBBDE] font-medium shrink-0">
                          ({c.student_count || 0} students)
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[10px]">
                        {c.faculty_name && (
                          <span className="text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 px-1.5 py-0.2 rounded font-medium">
                            🏛️ {c.faculty_name}
                          </span>
                        )}
                        {c.department_name && (
                          <span className="text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 px-1.5 py-0.2 rounded font-medium">
                            📖 {c.department_name}
                          </span>
                        )}
                        {!c.faculty_name && !c.department_name && (
                          <span className="text-muted italic">Unassigned</span>
                        )}
                      </div>
                    </div>
                  </label>
                )
              })
            )}
          </div>

          {/* Footer */}
          <div className="flex justify-between items-center pt-3 border-t border-border">
            <span className="text-xs text-muted">
              {bulkSelectedIds.length > 0 ? (
                <span>
                  {bulkSelectedIds.length} class{bulkSelectedIds.length !== 1 ? 'es' : ''} chosen
                </span>
              ) : (
                'Select classes to proceed'
              )}
            </span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setShowBulkAssign(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={bulkLoading}
                disabled={bulkSelectedIds.length === 0 || !bulkFacultyId}
                onClick={handleBulkAssign}
              >
                <Layers size={13} />
                Assign {bulkSelectedIds.length > 0 ? `${bulkSelectedIds.length} ` : ''}Class
                {bulkSelectedIds.length !== 1 ? 'es' : ''}
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}
