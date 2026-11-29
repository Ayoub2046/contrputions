import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { Card, CardContent } from '../../components/ui/Card'
import { SkeletonTable } from '../../components/ui/Skeleton'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { formatCurrency, formatDate } from '../../lib/utils'
import { useAuth } from '../auth/AuthContext'
import {
  BookOpen,
  Wallet,
  Receipt,
  TrendingUp,
  Users,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
} from 'lucide-react'

interface StudentRow {
  id: string
  name: string
  student_id: string
  paid: number
  target: number
  status: 'paid' | 'partial' | 'unpaid'
}

interface ExpenseRow {
  id: string
  description: string
  amount: number
  date: string
}

export function ClassFinanceDashboard() {
  const { user } = useAuth()
  const [myClass, setMyClass] = useState<{ class_id: string; class_name: string; faculty_id: string | null; batch: string | null } | null>(null)
  const [students, setStudents] = useState<StudentRow[]>([])
  const [expenses, setExpenses] = useState<ExpenseRow[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'students' | 'expenses' | 'record'>('students')

  // Record contribution form
  const [contribStudent, setContribStudent] = useState('')
  const [contribAmount, setContribAmount] = useState('')
  const [contribDate, setContribDate] = useState(new Date().toISOString().split('T')[0])
  const [contribErr, setContribErr] = useState<string | null>(null)
  const [contribSaving, setContribSaving] = useState(false)
  const [contribSuccess, setContribSuccess] = useState<string | null>(null)

  // Record expense form
  const [expDesc, setExpDesc] = useState('')
  const [expAmount, setExpAmount] = useState('')
  const [expDate, setExpDate] = useState(new Date().toISOString().split('T')[0])
  const [expErr, setExpErr] = useState<string | null>(null)
  const [expSaving, setExpSaving] = useState(false)
  const [expSuccess, setExpSuccess] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    async function load() {
      setLoading(true)
      const { data: classData } = await supabase.rpc('get_my_managed_class')
      if (!classData || classData.length === 0) { setLoading(false); return }
      const cls = {
        class_id: classData[0].class_id,
        class_name: classData[0].class_name,
        faculty_id: classData[0].faculty_id,
        batch: classData[0].batch,
      }
      setMyClass(cls)
      await loadClassData(cls.class_id)
      setLoading(false)
    }
    load()
  }, [user])

  async function loadClassData(classId: string) {
    const [{ data: studentData }, { data: contribData }, { data: expenseData }, { data: targetData }] = await Promise.all([
      supabase.from('profiles').select('id, name, student_id').eq('class_id', classId).eq('role', 'student').order('name'),
      supabase.from('contributions').select('student_id, amount').eq('class_id', classId).is('deleted_at', null),
      supabase.from('expenses').select('id, description, amount, date').eq('class_id', classId).order('date', { ascending: false }),
      supabase.from('student_contribution_targets').select('student_id, target_amount').eq('class_id', classId),
    ])

    const paidMap: Record<string, number> = {}
    for (const c of contribData ?? []) paidMap[c.student_id] = (paidMap[c.student_id] ?? 0) + Number(c.amount)

    const targetMap: Record<string, number> = {}
    for (const t of targetData ?? []) targetMap[t.student_id] = Number(t.target_amount)

    const { data: classInfo } = await supabase.from('classes').select('contribution_target').eq('id', classId).single()
    const classTarget = Number(classInfo?.contribution_target ?? 0)

    setStudents(
      (studentData ?? []).map((s: any) => {
        const paid = paidMap[s.id] ?? 0
        const target = targetMap[s.id] ?? classTarget
        const status: 'paid' | 'partial' | 'unpaid' = target > 0 && paid >= target ? 'paid' : paid > 0 ? 'partial' : 'unpaid'
        return { id: s.id, name: s.name, student_id: s.student_id, paid, target, status }
      })
    )
    setExpenses(expenseData ?? [])
  }

  async function recordContribution() {
    setContribErr(null)
    setContribSuccess(null)
    if (!contribStudent) return setContribErr('Select a student')
    const amt = parseFloat(contribAmount)
    if (!amt || amt <= 0) return setContribErr('Enter a valid amount')
    setContribSaving(true)
    const { error } = await supabase.from('contributions').insert({
      student_id: contribStudent,
      class_id: myClass!.class_id,
      amount: amt,
      date: contribDate,
      recorded_by: user!.id,
    })
    if (error) {
      setContribErr(error.message)
    } else {
      setContribSuccess(`Contribution of ${formatCurrency(amt)} recorded successfully!`)
      setContribAmount('')
      await loadClassData(myClass!.class_id)
    }
    setContribSaving(false)
  }

  async function recordExpense() {
    setExpErr(null)
    setExpSuccess(null)
    if (!expDesc.trim()) return setExpErr('Enter a description')
    const amt = parseFloat(expAmount)
    if (!amt || amt <= 0) return setExpErr('Enter a valid amount')
    setExpSaving(true)
    const { error } = await supabase.from('expenses').insert({
      class_id: myClass!.class_id,
      description: expDesc.trim(),
      amount: amt,
      date: expDate,
      added_by: user!.id,
    })
    if (error) {
      setExpErr(error.message)
    } else {
      setExpSuccess('Expense recorded successfully!')
      setExpDesc('')
      setExpAmount('')
      await loadClassData(myClass!.class_id)
    }
    setExpSaving(false)
  }

  if (loading) return <div className="max-w-5xl mx-auto"><SkeletonTable rows={5} cols={5} /></div>

  if (!myClass) return (
    <Card className="max-w-5xl mx-auto">
      <CardContent className="py-16 text-center">
        <BookOpen size={40} className="mx-auto text-muted mb-3" />
        <p className="text-sm font-semibold text-text">No class assigned</p>
        <p className="text-xs text-muted mt-1">Contact the Super Admin to assign you to a class.</p>
      </CardContent>
    </Card>
  )

  const totalCollected = students.reduce((s, st) => s + st.paid, 0)
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0)
  const paidCount = students.filter(s => s.status === 'paid').length
  const unpaidCount = students.filter(s => s.status === 'unpaid').length

  const tabs = [
    { id: 'students' as const, label: 'Students', icon: Users },
    { id: 'expenses' as const, label: 'Expenses', icon: Receipt },
    { id: 'record' as const, label: 'Record', icon: Plus },
  ]

  return (
    <div className="space-y-6 w-full max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#ECECEC] dark:border-[#1e3550] pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <BookOpen size={20} className="text-brand-600" />
            <span className="text-xs font-bold uppercase tracking-wider text-brand-600">Class Finance Manager</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-text">{myClass.class_name}</h1>
          {myClass.batch && <p className="text-xs text-[#9FBBDE]">Batch: {myClass.batch}</p>}
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Students', value: students.length.toString(), icon: Users, color: 'text-blue-600' },
          { label: 'Collected', value: formatCurrency(totalCollected), icon: Wallet, color: 'text-green-600' },
          { label: 'Expenses', value: formatCurrency(totalExpenses), icon: Receipt, color: 'text-orange-600' },
          { label: 'Balance', value: formatCurrency(totalCollected - totalExpenses), icon: TrendingUp, color: totalCollected - totalExpenses >= 0 ? 'text-green-600' : 'text-red-600' },
        ].map((s) => (
          <Card key={s.label} className="rounded-2xl">
            <CardContent className="p-4 space-y-1">
              <div className="flex items-center gap-1.5">
                <s.icon size={14} className={s.color} />
                <span className="text-xs text-muted">{s.label}</span>
              </div>
              <p className="text-base font-bold text-text tabular-nums">{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Status pills */}
      <div className="flex gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-green-100 text-green-800 dark:bg-green-950/50 dark:text-green-300">
          <CheckCircle2 size={13} /> {paidCount} Fully Paid
        </span>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-orange-100 text-orange-800 dark:bg-orange-950/50 dark:text-orange-300">
          <Clock size={13} /> {students.filter(s => s.status === 'partial').length} Partial
        </span>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300">
          <AlertTriangle size={13} /> {unpaidCount} Unpaid
        </span>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer border-b-2 -mb-px ${
              activeTab === t.id
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-muted hover:text-text'
            }`}
          >
            <t.icon size={15} /> {t.label}
          </button>
        ))}
      </div>

      {/* Students Tab */}
      {activeTab === 'students' && (
        <Card className="overflow-hidden">
          {students.length === 0 ? (
            <CardContent className="py-10 text-center text-muted text-sm">No students in this class.</CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-bg-elevated/30 text-xs text-muted uppercase tracking-wider">
                    <th className="text-left px-4 py-3">#</th>
                    <th className="text-left px-4 py-3">Student</th>
                    <th className="text-left px-4 py-3">ID</th>
                    <th className="text-right px-4 py-3">Paid</th>
                    <th className="text-right px-4 py-3">Target</th>
                    <th className="text-right px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {students.map((s, i) => (
                    <tr key={s.id} className="hover:bg-bg-elevated/30 transition-colors">
                      <td className="px-4 py-3 text-xs text-muted">{i + 1}</td>
                      <td className="px-4 py-3 font-medium text-text">{s.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-brand-600">{s.student_id}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold">{formatCurrency(s.paid)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">{formatCurrency(s.target)}</td>
                      <td className="px-4 py-3 text-right">
                        <Badge variant={s.status === 'paid' ? 'success' : s.status === 'partial' ? 'warning' : 'danger'}>
                          {s.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Expenses Tab */}
      {activeTab === 'expenses' && (
        <Card className="overflow-hidden">
          {expenses.length === 0 ? (
            <CardContent className="py-10 text-center text-muted text-sm">No expenses recorded yet.</CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-bg-elevated/30 text-xs text-muted uppercase tracking-wider">
                    <th className="text-left px-4 py-3">Date</th>
                    <th className="text-left px-4 py-3">Description</th>
                    <th className="text-right px-4 py-3">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {expenses.map((e) => (
                    <tr key={e.id} className="hover:bg-bg-elevated/30 transition-colors">
                      <td className="px-4 py-3 text-muted text-xs">{formatDate(e.date)}</td>
                      <td className="px-4 py-3 text-text">{e.description}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-orange-600 dark:text-orange-400">
                        {formatCurrency(Number(e.amount))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Record Tab */}
      {activeTab === 'record' && (
        <div className="grid sm:grid-cols-2 gap-6">
          {/* Record Contribution */}
          <Card className="rounded-2xl">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Wallet size={16} className="text-green-600" />
                <h3 className="text-sm font-bold text-text">Record Contribution</h3>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted uppercase tracking-wide block mb-1.5">Student</label>
                <select
                  value={contribStudent}
                  onChange={(e) => setContribStudent(e.target.value)}
                  className="w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
                >
                  <option value="">-- Select Student --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.student_id})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted uppercase tracking-wide block mb-1.5">Amount</label>
                <Input id="contrib-amount" type="number" min="0.01" step="0.01" value={contribAmount} onChange={(e) => setContribAmount(e.target.value)} placeholder="0.00" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted uppercase tracking-wide block mb-1.5">Date</label>
                <Input id="contrib-date" type="date" value={contribDate} onChange={(e) => setContribDate(e.target.value)} />
              </div>
              {contribErr && <p className="text-xs text-error">{contribErr}</p>}
              {contribSuccess && <p className="text-xs text-success font-semibold">{contribSuccess}</p>}
              <Button variant="primary" className="w-full" onClick={recordContribution} disabled={contribSaving}>
                {contribSaving ? 'Recording…' : 'Record Contribution'}
              </Button>
            </CardContent>
          </Card>

          {/* Record Expense */}
          <Card className="rounded-2xl">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Receipt size={16} className="text-orange-600" />
                <h3 className="text-sm font-bold text-text">Record Expense</h3>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted uppercase tracking-wide block mb-1.5">Description</label>
                <Input id="exp-desc" value={expDesc} onChange={(e) => setExpDesc(e.target.value)} placeholder="e.g. Practical lab handouts" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted uppercase tracking-wide block mb-1.5">Amount</label>
                <Input id="exp-amount" type="number" min="0.01" step="0.01" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="0.00" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted uppercase tracking-wide block mb-1.5">Date</label>
                <Input id="exp-date" type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} />
              </div>
              {expErr && <p className="text-xs text-error">{expErr}</p>}
              {expSuccess && <p className="text-xs text-success font-semibold">{expSuccess}</p>}
              <Button variant="primary" className="w-full" onClick={recordExpense} disabled={expSaving}>
                {expSaving ? 'Recording…' : 'Record Expense'}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
