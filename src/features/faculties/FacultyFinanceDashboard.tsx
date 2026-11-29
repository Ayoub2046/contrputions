import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import { Card, CardContent } from '../../components/ui/Card'
import { SkeletonTable } from '../../components/ui/Skeleton'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { formatCurrency } from '../../lib/utils'
import { useAuth } from '../auth/AuthContext'
import type { Faculty, FacultyUtility, FacultyNeed } from '../../lib/types'
import {
  Building2,
  BookOpen,
  Users,
  Wallet,
  Receipt,
  TrendingUp,
  BarChart3,
  Wrench,
  ClipboardList,
  Plus,
  Pencil,
  CheckCircle2,
  AlertTriangle,
  Info,
  MapPin,
  Clock,
  Phone,
  Mail,
  User,
  ShieldCheck,
} from 'lucide-react'

interface FacultySummary {
  total_students: number
  total_classes: number
  total_collected: number
  total_expenses: number
  balance: number
}

interface ClassRow {
  id: string
  name: string
  batch: string | null
  contribution_target: number
  collected: number
  student_count: number
}

type TabType = 'finances' | 'info' | 'utilities' | 'needs'

export function FacultyFinanceDashboard() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState<TabType>('finances')
  const [myFaculty, setMyFaculty] = useState<{ faculty_id: string; faculty_name: string } | null>(null)
  const [facultyDetails, setFacultyDetails] = useState<Faculty | null>(null)
  const [summary, setSummary] = useState<FacultySummary | null>(null)
  const [classes, setClasses] = useState<ClassRow[]>([])
  const [loading, setLoading] = useState(true)

  // Status feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Faculty info form state
  const [editDescription, setEditDescription] = useState('')
  const [editOfficeLocation, setEditOfficeLocation] = useState('')
  const [editContactEmail, setEditContactEmail] = useState('')
  const [editContactPhone, setEditContactPhone] = useState('')
  const [editDeanName, setEditDeanName] = useState('')
  const [savingInfo, setSavingInfo] = useState(false)

  // Faculty Utilities state
  const [utilities, setUtilities] = useState<FacultyUtility[]>([])
  const [showUtilityModal, setShowUtilityModal] = useState(false)
  const [editUtility, setEditUtility] = useState<FacultyUtility | null>(null)
  const [utilName, setUtilName] = useState('')
  const [utilCategory, setUtilCategory] = useState('Laboratory')
  const [utilLocation, setUtilLocation] = useState('')
  const [utilStatus, setUtilStatus] = useState<'operational' | 'maintenance' | 'closed'>('operational')
  const [utilHours, setUtilHours] = useState('')
  const [utilDesc, setUtilDesc] = useState('')
  const [utilPhone, setUtilPhone] = useState('')
  const [savingUtil, setSavingUtil] = useState(false)

  // Faculty Needs state
  const [needs, setNeeds] = useState<FacultyNeed[]>([])
  const [showNeedModal, setShowNeedModal] = useState(false)
  const [editNeed, setEditNeed] = useState<FacultyNeed | null>(null)
  const [needTitle, setNeedTitle] = useState('')
  const [needCategory, setNeedCategory] = useState('Equipment')
  const [needPriority, setNeedPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium')
  const [needCost, setNeedCost] = useState('')
  const [needStatus, setNeedStatus] = useState<'open' | 'in_progress' | 'fulfilled' | 'cancelled'>('open')
  const [needDesc, setNeedDesc] = useState('')
  const [needRequestedBy, setNeedRequestedBy] = useState('')
  const [savingNeed, setSavingNeed] = useState(false)

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setFeedback({ type, message })
    setTimeout(() => setFeedback(null), 4000)
  }, [])

  const loadData = useCallback(async () => {
    if (!user) return
    setLoading(true)

    // 1. Resolve assigned faculty
    const { data: fData } = await supabase.rpc('get_my_faculty')
    if (!fData || fData.length === 0) {
      setLoading(false)
      return
    }
    const fac = { faculty_id: fData[0].faculty_id, faculty_name: fData[0].faculty_name }
    setMyFaculty(fac)

    // 2. Load full faculty details
    const { data: facRow } = await supabase
      .from('faculties')
      .select('*')
      .eq('id', fac.faculty_id)
      .single()

    if (facRow) {
      setFacultyDetails(facRow as Faculty)
      setEditDescription(facRow.description || '')
      setEditOfficeLocation(facRow.office_location || '')
      setEditContactEmail(facRow.contact_email || '')
      setEditContactPhone(facRow.contact_phone || '')
      setEditDeanName(facRow.dean_name || '')
    }

    // 3. Load financial summary
    const { data: sumData } = await supabase.rpc('get_faculty_financial_summary', {
      p_faculty_id: fac.faculty_id,
    })
    if (sumData && sumData.length > 0) setSummary(sumData[0])

    // 4. Load classes under this faculty
    const { data: classData } = await supabase
      .from('classes')
      .select('id, name, batch, contribution_target')
      .eq('faculty_id', fac.faculty_id)
      .order('name')

    if (classData) {
      const enriched: ClassRow[] = await Promise.all(
        classData.map(async (c: any) => {
          const [{ count: studentCount }, { data: contribs }] = await Promise.all([
            supabase
              .from('profiles')
              .select('*', { count: 'exact', head: true })
              .eq('class_id', c.id)
              .eq('role', 'student'),
            supabase
              .from('contributions')
              .select('amount')
              .eq('class_id', c.id)
              .is('deleted_at', null),
          ])
          const collected = (contribs ?? []).reduce((s: number, r: any) => s + Number(r.amount), 0)
          return {
            id: c.id,
            name: c.name,
            batch: c.batch,
            contribution_target: Number(c.contribution_target),
            collected,
            student_count: studentCount ?? 0,
          }
        })
      )
      setClasses(enriched)
    }

    // 5. Load faculty utilities
    try {
      const { data: utilsData } = await supabase
        .from('faculty_utilities')
        .select('*')
        .eq('faculty_id', fac.faculty_id)
        .order('name')
      if (utilsData) setUtilities(utilsData as FacultyUtility[])
    } catch {}

    // 6. Load faculty needs
    try {
      const { data: needsData } = await supabase
        .from('faculty_needs')
        .select('*')
        .eq('faculty_id', fac.faculty_id)
        .order('created_at', { ascending: false })
      if (needsData) setNeeds(needsData as FacultyNeed[])
    } catch {}

    setLoading(false)
  }, [user])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Save updated Faculty Info
  async function handleSaveFacultyInfo(e: React.FormEvent) {
    e.preventDefault()
    if (!myFaculty) return
    setSavingInfo(true)

    const { error } = await supabase
      .from('faculties')
      .update({
        description: editDescription.trim() || null,
        office_location: editOfficeLocation.trim() || null,
        contact_email: editContactEmail.trim() || null,
        contact_phone: editContactPhone.trim() || null,
        dean_name: editDeanName.trim() || null,
      } as never)
      .eq('id', myFaculty.faculty_id)

    setSavingInfo(false)
    if (error) {
      showToast('error', error.message)
    } else {
      showToast('success', 'Faculty information updated successfully!')
      loadData()
    }
  }

  // Open Utility Modal
  function openAddUtility() {
    setEditUtility(null)
    setUtilName('')
    setUtilCategory('Laboratory')
    setUtilLocation('')
    setUtilStatus('operational')
    setUtilHours('Mon - Fri: 8:00 AM - 5:00 PM')
    setUtilDesc('')
    setUtilPhone('')
    setShowUtilityModal(true)
  }

  function openEditUtility(u: FacultyUtility) {
    setEditUtility(u)
    setUtilName(u.name)
    setUtilCategory(u.category || 'Laboratory')
    setUtilLocation(u.location || '')
    setUtilStatus(u.status)
    setUtilHours(u.operating_hours || '')
    setUtilDesc(u.description || '')
    setUtilPhone(u.contact_phone || '')
    setShowUtilityModal(true)
  }

  async function handleSaveUtility(e: React.FormEvent) {
    e.preventDefault()
    if (!myFaculty || !utilName.trim()) return
    setSavingUtil(true)

    if (editUtility) {
      // Update utility (NO DELETE)
      const { error } = await supabase
        .from('faculty_utilities')
        .update({
          name: utilName.trim(),
          category: utilCategory,
          location: utilLocation.trim() || null,
          status: utilStatus,
          operating_hours: utilHours.trim() || null,
          description: utilDesc.trim() || null,
          contact_phone: utilPhone.trim() || null,
          updated_at: new Date().toISOString(),
        } as never)
        .eq('id', editUtility.id)

      setSavingUtil(false)
      if (error) {
        showToast('error', error.message)
      } else {
        showToast('success', `Utility "${utilName}" updated successfully!`)
        setShowUtilityModal(false)
        loadData()
      }
    } else {
      // Add utility
      const { error } = await supabase
        .from('faculty_utilities')
        .insert({
          faculty_id: myFaculty.faculty_id,
          name: utilName.trim(),
          category: utilCategory,
          location: utilLocation.trim() || null,
          status: utilStatus,
          operating_hours: utilHours.trim() || null,
          description: utilDesc.trim() || null,
          contact_phone: utilPhone.trim() || null,
        } as never)

      setSavingUtil(false)
      if (error) {
        showToast('error', error.message)
      } else {
        showToast('success', `Utility "${utilName}" added to faculty!`)
        setShowUtilityModal(false)
        loadData()
      }
    }
  }

  // Open Need Modal
  function openAddNeed() {
    setEditNeed(null)
    setNeedTitle('')
    setNeedCategory('Equipment')
    setNeedPriority('medium')
    setNeedCost('')
    setNeedStatus('open')
    setNeedDesc('')
    setNeedRequestedBy(user?.name || '')
    setShowNeedModal(true)
  }

  function openEditNeed(n: FacultyNeed) {
    setEditNeed(n)
    setNeedTitle(n.title)
    setNeedCategory(n.category)
    setNeedPriority(n.priority)
    setNeedCost(n.estimated_cost ? String(n.estimated_cost) : '')
    setNeedStatus(n.status)
    setNeedDesc(n.description || '')
    setNeedRequestedBy(n.requested_by || '')
    setShowNeedModal(true)
  }

  async function handleSaveNeed(e: React.FormEvent) {
    e.preventDefault()
    if (!myFaculty || !needTitle.trim()) return
    setSavingNeed(true)

    const costNum = needCost ? parseFloat(needCost) : 0

    if (editNeed) {
      // Update need (NO DELETE)
      const { error } = await supabase
        .from('faculty_needs')
        .update({
          title: needTitle.trim(),
          category: needCategory,
          priority: needPriority,
          estimated_cost: costNum,
          status: needStatus,
          description: needDesc.trim() || null,
          requested_by: needRequestedBy.trim() || null,
          updated_at: new Date().toISOString(),
        } as never)
        .eq('id', editNeed.id)

      setSavingNeed(false)
      if (error) {
        showToast('error', error.message)
      } else {
        showToast('success', `Need "${needTitle}" updated successfully!`)
        setShowNeedModal(false)
        loadData()
      }
    } else {
      // Add need
      const { error } = await supabase
        .from('faculty_needs')
        .insert({
          faculty_id: myFaculty.faculty_id,
          title: needTitle.trim(),
          category: needCategory,
          priority: needPriority,
          estimated_cost: costNum,
          status: needStatus,
          description: needDesc.trim() || null,
          requested_by: needRequestedBy.trim() || null,
        } as never)

      setSavingNeed(false)
      if (error) {
        showToast('error', error.message)
      } else {
        showToast('success', `Need requisition "${needTitle}" submitted!`)
        setShowNeedModal(false)
        loadData()
      }
    }
  }

  if (loading) {
    return (
      <div className="space-y-6 max-w-5xl mx-auto">
        <SkeletonTable rows={4} cols={4} />
      </div>
    )
  }

  if (!myFaculty) {
    return (
      <Card className="max-w-5xl mx-auto">
        <CardContent className="py-16 text-center">
          <Building2 size={40} className="mx-auto text-muted mb-3" />
          <p className="text-sm font-semibold text-text">No faculty assigned</p>
          <p className="text-xs text-muted mt-1">
            Contact the Super Admin to assign your account to a faculty.
          </p>
        </CardContent>
      </Card>
    )
  }

  const collectRate =
    summary && summary.total_collected > 0 && classes.length > 0
      ? Math.min(
          100,
          Math.round(
            (summary.total_collected /
              (classes.reduce((s, c) => s + c.contribution_target, 0) || 1)) *
              100
          )
        )
      : 0

  return (
    <div className="space-y-6 w-full max-w-6xl mx-auto">
      {/* Feedback banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-xs font-medium animate-fadeIn ${
            feedback.type === 'success'
              ? 'bg-success/10 border-success/20 text-success'
              : 'bg-error/10 border-error/20 text-error'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#ECECEC] dark:border-[#1e3550] pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Building2 size={20} className="text-brand-600" />
            <span className="text-xs font-bold uppercase tracking-wider text-brand-600">
              Faculty Management &amp; Finance Portal
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-text flex items-center gap-2">
            {myFaculty.faculty_name}
            <Badge variant="success" className="text-[10px]">
              Assigned Faculty
            </Badge>
          </h1>
          <p className="text-xs text-[#9FBBDE] mt-0.5">
            Manage your faculty information, facilities &amp; utilities, and budget needs without deletion privileges.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-xl bg-bg-elevated border border-border text-muted">
          <ShieldCheck size={14} className="text-brand-600" />
          <span>Edit &amp; Add Access Enabled</span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 border-b border-border overflow-x-auto pb-1 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('finances')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'finances'
              ? 'bg-brand-600 text-white shadow-xs'
              : 'text-muted hover:text-text hover:bg-bg-elevated'
          }`}
        >
          <BarChart3 size={14} />
          <span>Financial Overview ({classes.length} classes)</span>
        </button>

        <button
          onClick={() => setActiveTab('info')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'info'
              ? 'bg-brand-600 text-white shadow-xs'
              : 'text-muted hover:text-text hover:bg-bg-elevated'
          }`}
        >
          <Info size={14} />
          <span>Faculty Profile &amp; Contacts</span>
        </button>

        <button
          onClick={() => setActiveTab('utilities')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'utilities'
              ? 'bg-brand-600 text-white shadow-xs'
              : 'text-muted hover:text-text hover:bg-bg-elevated'
          }`}
        >
          <Wrench size={14} />
          <span>Utilities &amp; Facilities ({utilities.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('needs')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'needs'
              ? 'bg-brand-600 text-white shadow-xs'
              : 'text-muted hover:text-text hover:bg-bg-elevated'
          }`}
        >
          <ClipboardList size={14} />
          <span>Faculty Needs ({needs.length})</span>
        </button>
      </div>

      {/* ──────────────────────────────────────────────────────────────────────── */}
      {/* TAB 1: FINANCIAL OVERVIEW                                               */}
      {/* ──────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'finances' && (
        <div className="space-y-6 animate-fadeIn">
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[
                { label: 'Students', value: summary.total_students.toString(), icon: Users, color: 'text-blue-600' },
                { label: 'Classes', value: summary.total_classes.toString(), icon: BookOpen, color: 'text-purple-600' },
                { label: 'Collected', value: formatCurrency(summary.total_collected), icon: Wallet, color: 'text-green-600' },
                { label: 'Expenses', value: formatCurrency(summary.total_expenses), icon: Receipt, color: 'text-orange-600' },
                {
                  label: 'Balance',
                  value: formatCurrency(summary.balance),
                  icon: TrendingUp,
                  color: summary.balance >= 0 ? 'text-green-600' : 'text-red-600',
                },
              ].map((s) => (
                <Card key={s.label} className="rounded-2xl">
                  <CardContent className="p-4 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <s.icon size={16} className={s.color} />
                      <span className="text-xs text-muted font-medium">{s.label}</span>
                    </div>
                    <p className="text-lg font-bold text-text tabular-nums">{s.value}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {summary && (
            <Card className="rounded-2xl">
              <CardContent className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BarChart3 size={16} className="text-brand-600" />
                    <span className="text-sm font-semibold text-text">Faculty Collection Rate</span>
                  </div>
                  <span className="text-sm font-bold text-brand-600">{collectRate}%</span>
                </div>
                <div className="h-2.5 bg-bg-elevated rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#1176BC] to-[#25A8E0] transition-all duration-700"
                    style={{ width: `${collectRate}%` }}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Classes Table */}
          <Card className="rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen size={16} className="text-brand-600" />
                <span className="text-sm font-bold text-text">
                  Classes under {myFaculty.faculty_name}
                </span>
              </div>
              <span className="text-xs text-muted">Read-Only Scoped Ledger</span>
            </div>
            {classes.length === 0 ? (
              <CardContent className="py-10 text-center text-muted text-sm">
                No classes assigned to this faculty yet.
              </CardContent>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-bg-elevated/30 text-xs text-muted uppercase tracking-wider">
                      <th className="text-left px-4 py-3">Class</th>
                      <th className="text-left px-4 py-3">Batch</th>
                      <th className="text-right px-4 py-3">Students</th>
                      <th className="text-right px-4 py-3">Target</th>
                      <th className="text-right px-4 py-3">Collected</th>
                      <th className="text-right px-4 py-3">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {classes.map((c) => {
                      const rate =
                        c.contribution_target > 0
                          ? Math.min(
                              100,
                              Math.round((c.collected / c.contribution_target) * 100)
                            )
                          : 0
                      return (
                        <tr key={c.id} className="hover:bg-bg-elevated/30 transition-colors">
                          <td className="px-4 py-3 font-medium text-text">{c.name}</td>
                          <td className="px-4 py-3 text-muted">{c.batch ?? '—'}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{c.student_count}</td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {formatCurrency(c.contribution_target)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-green-700 dark:text-green-400">
                            {formatCurrency(c.collected)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Badge
                              variant={rate >= 100 ? 'success' : rate > 50 ? 'warning' : 'danger'}
                            >
                              {rate}%
                            </Badge>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────── */}
      {/* TAB 2: FACULTY PROFILE & INFORMATION (EDIT ONLY - NO DELETE)            */}
      {/* ──────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'info' && (
        <Card className="rounded-2xl animate-fadeIn">
          <CardContent className="p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <h2 className="text-base font-bold text-text flex items-center gap-2">
                  <Building2 size={18} className="text-brand-600" />
                  Manage Faculty Profile &amp; Contact Details
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Update faculty descriptions, dean office contact, and location details. (Deletion privileges are restricted to Super Admin).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={facultyDetails?.status === 'active' ? 'success' : 'default'} className="text-xs uppercase">
                  {facultyDetails?.status ?? 'active'}
                </Badge>
                <Badge variant="default" className="text-xs font-mono">
                  ID: {myFaculty.faculty_id.slice(0, 8)}
                </Badge>
              </div>
            </div>

            <form onSubmit={handleSaveFacultyInfo} className="space-y-4 max-w-2xl">
              <div>
                <label className="block text-xs font-semibold text-text mb-1">
                  Faculty Name <span className="text-muted font-normal">(Fixed by Super Admin)</span>
                </label>
                <input
                  type="text"
                  value={myFaculty.faculty_name}
                  disabled
                  className="w-full rounded-btn border border-border bg-bg-elevated px-3 py-2 text-sm text-muted cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-text mb-1">
                  Dean / Head of Faculty
                </label>
                <div className="relative">
                  <User size={15} className="absolute left-3 top-2.5 text-muted" />
                  <input
                    type="text"
                    value={editDeanName}
                    onChange={(e) => setEditDeanName(e.target.value)}
                    placeholder="e.g. Prof. Dr. Ahmed Hassan"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-btn border border-border bg-bg-card text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-text mb-1">
                  Office Location
                </label>
                <div className="relative">
                  <MapPin size={15} className="absolute left-3 top-2.5 text-muted" />
                  <input
                    type="text"
                    value={editOfficeLocation}
                    onChange={(e) => setEditOfficeLocation(e.target.value)}
                    placeholder="e.g. Building B, 3rd Floor, Dean Office Room 304"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-btn border border-border bg-bg-card text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-text mb-1">
                    Contact Phone
                  </label>
                  <div className="relative">
                    <Phone size={15} className="absolute left-3 top-2.5 text-muted" />
                    <input
                      type="tel"
                      value={editContactPhone}
                      onChange={(e) => setEditContactPhone(e.target.value)}
                      placeholder="e.g. +252 61 5551234"
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-btn border border-border bg-bg-card text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text mb-1">
                    Contact Email
                  </label>
                  <div className="relative">
                    <Mail size={15} className="absolute left-3 top-2.5 text-muted" />
                    <input
                      type="email"
                      value={editContactEmail}
                      onChange={(e) => setEditContactEmail(e.target.value)}
                      placeholder="e.g. faculty@university.edu"
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-btn border border-border bg-bg-card text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-text mb-1">
                  Faculty Description &amp; Student Guidance
                </label>
                <textarea
                  rows={4}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Provide an overview of the faculty, available programs, and student guidelines..."
                  className="w-full px-3 py-2 text-sm rounded-btn border border-border bg-bg-card text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <Button type="submit" loading={savingInfo}>
                  <CheckCircle2 size={15} /> Save Faculty Information
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* ──────────────────────────────────────────────────────────────────────── */}
      {/* TAB 3: UTILITIES & FACILITIES (ADD & EDIT ONLY - NO DELETE)             */}
      {/* ──────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'utilities' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-text flex items-center gap-2">
                <Wrench size={18} className="text-brand-600" />
                Faculty Utilities &amp; Campus Facilities
              </h2>
              <p className="text-xs text-muted">
                Manage campus resources, computer labs, libraries, study halls, and Wi-Fi networks for your students.
              </p>
            </div>
            <button
              onClick={openAddUtility}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#1176BC] to-[#25A8E0] text-white text-xs font-semibold shadow-xs hover:shadow-md transition-all cursor-pointer self-start sm:self-auto"
            >
              <Plus size={14} /> Add Utility / Facility
            </button>
          </div>

          {utilities.length === 0 ? (
            <Card className="rounded-2xl">
              <CardContent className="py-14 text-center space-y-2">
                <Wrench size={36} className="mx-auto text-muted/60" />
                <p className="text-sm font-semibold text-text">No faculty utilities registered yet</p>
                <p className="text-xs text-muted">
                  Click "Add Utility / Facility" to list computer labs, study rooms, or student services.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {utilities.map((u) => (
                <Card key={u.id} className="rounded-2xl hover:border-brand-500/40 transition-colors">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
                          {u.category}
                        </span>
                        <h3 className="font-bold text-sm text-text mt-0.5">{u.name}</h3>
                      </div>
                      <Badge
                        variant={
                          u.status === 'operational'
                            ? 'success'
                            : u.status === 'maintenance'
                            ? 'warning'
                            : 'default'
                        }
                        className="text-[10px] uppercase font-bold shrink-0"
                      >
                        {u.status}
                      </Badge>
                    </div>

                    <div className="space-y-1 text-xs text-muted">
                      {u.location && (
                        <p className="flex items-center gap-1.5">
                          <MapPin size={12} className="text-brand-600 shrink-0" />
                          <span>{u.location}</span>
                        </p>
                      )}
                      {u.operating_hours && (
                        <p className="flex items-center gap-1.5">
                          <Clock size={12} className="text-brand-600 shrink-0" />
                          <span>{u.operating_hours}</span>
                        </p>
                      )}
                      {u.contact_phone && (
                        <p className="flex items-center gap-1.5">
                          <Phone size={12} className="text-brand-600 shrink-0" />
                          <span>{u.contact_phone}</span>
                        </p>
                      )}
                    </div>

                    {u.description && (
                      <p className="text-xs text-text/80 line-clamp-2 pt-1 border-t border-border/50">
                        {u.description}
                      </p>
                    )}

                    <div className="pt-2 border-t border-border/40 flex justify-end">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditUtility(u)}
                        className="text-xs h-7 px-2.5"
                      >
                        <Pencil size={12} /> Edit Facility
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────── */}
      {/* TAB 4: FACULTY NEEDS & REQUISITIONS (ADD & EDIT ONLY - NO DELETE)       */}
      {/* ──────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'needs' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-text flex items-center gap-2">
                <ClipboardList size={18} className="text-brand-600" />
                Faculty Needs &amp; Requisitions
              </h2>
              <p className="text-xs text-muted">
                Track textbook requests, lab supplies, equipment needs, and maintenance items for your faculty.
              </p>
            </div>
            <button
              onClick={openAddNeed}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#1176BC] to-[#25A8E0] text-white text-xs font-semibold shadow-xs hover:shadow-md transition-all cursor-pointer self-start sm:self-auto"
            >
              <Plus size={14} /> New Need Requisition
            </button>
          </div>

          {needs.length === 0 ? (
            <Card className="rounded-2xl">
              <CardContent className="py-14 text-center space-y-2">
                <ClipboardList size={36} className="mx-auto text-muted/60" />
                <p className="text-sm font-semibold text-text">No faculty needs recorded yet</p>
                <p className="text-xs text-muted">
                  Click "New Need Requisition" to submit budget requests, textbooks, or equipment requirements.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="divide-y divide-border/40 rounded-2xl border border-border/60 bg-bg-card overflow-hidden">
              {needs.map((n) => (
                <div key={n.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-bg-elevated/30 transition-colors">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-sm text-text">{n.title}</h3>
                      <Badge
                        variant={
                          n.priority === 'urgent'
                            ? 'danger'
                            : n.priority === 'high'
                            ? 'warning'
                            : 'default'
                        }
                        className="text-[10px] uppercase font-bold"
                      >
                        {n.priority} priority
                      </Badge>
                      <Badge
                        variant={
                          n.status === 'fulfilled'
                            ? 'success'
                            : n.status === 'in_progress'
                            ? 'warning'
                            : n.status === 'cancelled'
                            ? 'danger'
                            : 'default'
                        }
                        className="text-[10px] capitalize font-semibold"
                      >
                        {n.status.replace('_', ' ')}
                      </Badge>
                      <span className="text-[11px] text-muted">
                        Category: {n.category}
                      </span>
                    </div>

                    {n.description && (
                      <p className="text-xs text-muted line-clamp-2">
                        {n.description}
                      </p>
                    )}

                    <div className="flex items-center gap-3 text-[11px] text-muted pt-1">
                      {n.requested_by && <span>Requested by: <strong>{n.requested_by}</strong></span>}
                      {n.estimated_cost > 0 && (
                        <span>
                          Estimated Cost: <strong className="text-text">{formatCurrency(n.estimated_cost)}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditNeed(n)}
                      className="text-xs h-7 px-2.5"
                    >
                      <Pencil size={12} /> Edit Need
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: ADD / EDIT UTILITY (NO DELETE)                                   */}
      {/* ──────────────────────────────────────────────────────────────────────── */}
      <Modal
        open={showUtilityModal}
        onClose={() => setShowUtilityModal(false)}
        title={editUtility ? 'Edit Faculty Utility / Facility' : 'Add Faculty Utility / Facility'}
      >
        <form onSubmit={handleSaveUtility} className="space-y-3.5">
          <Input
            id="utilName"
            label="Utility / Facility Name"
            value={utilName}
            onChange={(e) => setUtilName(e.target.value)}
            placeholder="e.g. Main Computer Lab 201"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text mb-1">Category</label>
              <select
                value={utilCategory}
                onChange={(e) => setUtilCategory(e.target.value)}
                className="w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-xs text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
              >
                <option value="Laboratory">Laboratory</option>
                <option value="Computer Lab">Computer Lab</option>
                <option value="Library & Study Hall">Library &amp; Study Hall</option>
                <option value="Campus Wi-Fi">Campus Wi-Fi</option>
                <option value="Clinic & First Aid">Clinic &amp; First Aid</option>
                <option value="Restrooms & Water">Restrooms &amp; Water</option>
                <option value="Printing & Copying">Printing &amp; Copying</option>
                <option value="Equipment">Equipment</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text mb-1">Status</label>
              <select
                value={utilStatus}
                onChange={(e) => setUtilStatus(e.target.value as any)}
                className="w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-xs text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
              >
                <option value="operational">Operational</option>
                <option value="maintenance">Under Maintenance</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>

          <Input
            id="utilLocation"
            label="Campus Location"
            value={utilLocation}
            onChange={(e) => setUtilLocation(e.target.value)}
            placeholder="e.g. Science Block, 2nd Floor, Room 204"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              id="utilHours"
              label="Operating Hours"
              value={utilHours}
              onChange={(e) => setUtilHours(e.target.value)}
              placeholder="e.g. 8:00 AM - 6:00 PM"
            />
            <Input
              id="utilPhone"
              label="Contact / In-charge Phone"
              value={utilPhone}
              onChange={(e) => setUtilPhone(e.target.value)}
              placeholder="e.g. +252 61 ..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text mb-1">
              Description / Equipment Available
            </label>
            <textarea
              rows={3}
              value={utilDesc}
              onChange={(e) => setUtilDesc(e.target.value)}
              placeholder="Details on available software, hardware, microscopes, seat capacity, etc."
              className="w-full px-3 py-2 text-xs rounded-btn border border-border bg-bg-card text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowUtilityModal(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={savingUtil}>
              {editUtility ? 'Update Facility' : 'Add Facility'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ──────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: ADD / EDIT NEED (NO DELETE)                                      */}
      {/* ──────────────────────────────────────────────────────────────────────── */}
      <Modal
        open={showNeedModal}
        onClose={() => setShowNeedModal(false)}
        title={editNeed ? 'Edit Faculty Need Requisition' : 'New Faculty Need Requisition'}
      >
        <form onSubmit={handleSaveNeed} className="space-y-3.5">
          <Input
            id="needTitle"
            label="Need / Requisition Title"
            value={needTitle}
            onChange={(e) => setNeedTitle(e.target.value)}
            placeholder="e.g. 10 Microscope Objective Lenses for Bio Lab"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text mb-1">Category</label>
              <select
                value={needCategory}
                onChange={(e) => setNeedCategory(e.target.value)}
                className="w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-xs text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
              >
                <option value="Equipment">Equipment</option>
                <option value="Lab Supplies">Lab Supplies</option>
                <option value="Textbooks">Textbooks</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Infrastructure">Infrastructure</option>
                <option value="Software/Licenses">Software/Licenses</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text mb-1">Priority</label>
              <select
                value={needPriority}
                onChange={(e) => setNeedPriority(e.target.value as any)}
                className="w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-xs text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text mb-1">Status</label>
              <select
                value={needStatus}
                onChange={(e) => setNeedStatus(e.target.value as any)}
                className="w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-xs text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="fulfilled">Fulfilled</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              id="needCost"
              label="Estimated Cost ($)"
              type="number"
              step="0.01"
              value={needCost}
              onChange={(e) => setNeedCost(e.target.value)}
              placeholder="e.g. 450"
            />
            <Input
              id="needRequestedBy"
              label="Requested By / Department"
              value={needRequestedBy}
              onChange={(e) => setNeedRequestedBy(e.target.value)}
              placeholder="e.g. Department of Public Health"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text mb-1">Description / Justification</label>
            <textarea
              rows={3}
              value={needDesc}
              onChange={(e) => setNeedDesc(e.target.value)}
              placeholder="Why is this resource needed, how many students will benefit, etc."
              className="w-full px-3 py-2 text-xs rounded-btn border border-border bg-bg-card text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowNeedModal(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={savingNeed}>
              {editNeed ? 'Update Need' : 'Submit Requisition'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
