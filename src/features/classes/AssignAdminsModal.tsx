import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { useClassAdmins, useAssignableAdmins } from './useClasses'
import type { Profile } from '../../lib/types'
import { Shield, Wallet, UserCheck, AlertTriangle } from 'lucide-react'

interface AssignAdminsModalProps {
  classId: string
  className: string
  open: boolean
  onClose: () => void
}

export function AssignAdminsModal({ classId, className, open, onClose }: AssignAdminsModalProps) {
  const { t } = useTranslation()
  const { admins: currentAdmins, loading: loadingCurrent } = useClassAdmins(classId)
  const excludeIds = currentAdmins.map((a) => a.id)
  const { admins: availableAdmins } = useAssignableAdmins(excludeIds)
  const [message, setMessage] = useState('')

  // Class Finance Manager state (Module 5)
  const [classFinanceManager, setClassFinanceManager] = useState<{ id: string; profile_id: string; name: string; phone?: string | null } | null>(null)
  const [candidateList, setCandidateList] = useState<{ id: string; name: string; student_id: string; role: string }[]>([])
  const [selectedCfmId, setSelectedCfmId] = useState('')
  const [cfmSaving, setCfmSaving] = useState(false)

  useEffect(() => {
    if (!classId || !open) return

    // 1. Load current class finance manager
    supabase
      .from('class_finance_managers')
      .select('id, profile_id, profiles(id, name, phone)')
      .eq('class_id', classId)
      .maybeSingle()
      .then(({ data }) => {
        if (data && (data as any).profiles) {
          const p = (data as any).profiles
          setClassFinanceManager({
            id: data.id,
            profile_id: data.profile_id,
            name: p.name,
            phone: p.phone,
          })
          setSelectedCfmId(data.profile_id)
        } else {
          setClassFinanceManager(null)
          setSelectedCfmId('')
        }
      })

    // 2. Load candidates (all admins or students)
    supabase
      .from('profiles')
      .select('id, name, student_id, role')
      .in('role', ['admin', 'super_admin', 'class_finance_manager', 'finance_manager'])
      .order('name')
      .then(({ data }) => {
        if (data) setCandidateList(data)
      })
  }, [classId, open])

  async function assign(admin: Profile) {
    setMessage('')
    const { error } = await supabase.from('class_admins').insert({
      class_id: classId,
      admin_id: admin.id,
    } as never)
    if (error) setMessage(error.message)
    else setMessage(`${admin.name} ${t('classes.assignAdmins.assign')}`.trim())
  }

  async function remove(admin: Profile) {
    setMessage('')
    const { error } = await supabase
      .from('class_admins')
      .delete()
      .eq('class_id', classId)
      .eq('admin_id', admin.id)
    if (error) setMessage(error.message)
    else setMessage(`${admin.name} ${t('classes.assignAdmins.remove')}`.trim())
  }

  async function handleSaveCFM() {
    if (!selectedCfmId) return
    setCfmSaving(true)
    setMessage('')

    try {
      // Delete existing
      await supabase.from('class_finance_managers').delete().eq('class_id', classId)

      // Insert new
      const { error: insErr } = await supabase.from('class_finance_managers').insert({
        class_id: classId,
        profile_id: selectedCfmId,
      })
      if (insErr) throw insErr

      // Update candidate role if not super_admin
      const cand = candidateList.find((c) => c.id === selectedCfmId)
      if (cand && cand.role !== 'super_admin') {
        await supabase.from('profiles').update({ role: 'class_finance_manager', class_id: classId }).eq('id', selectedCfmId)
      }

      setClassFinanceManager({
        id: 'new',
        profile_id: selectedCfmId,
        name: cand?.name || 'Manager',
      })
      setMessage(`Assigned ${cand?.name || 'Officer'} as Class Finance Manager!`)
    } catch (e: any) {
      setMessage(`Error: ${e.message}`)
    } finally {
      setCfmSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={t('classes.assignAdmins.title', { className })}>
      <div className="space-y-5">
        {message && (
          <p className="text-xs text-secondary bg-bg-elevated rounded-btn px-3 py-2 border border-border">{message}</p>
        )}

        {/* Section 1: Class Finance Manager (Module 5) */}
        <div className="p-3.5 rounded-xl border border-brand-500/20 bg-brand-500/5 space-y-3">
          <div className="flex items-center gap-2">
            <Wallet size={16} className="text-brand-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-text">
              Class Finance Manager (Dedicated Role)
            </h3>
          </div>

          <p className="text-xs text-muted leading-relaxed">
            Each class has one assigned Class Finance Manager permitted to record contributions and class expenses for this class only.
          </p>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={selectedCfmId}
              onChange={(e) => setSelectedCfmId(e.target.value)}
              className="flex-1 rounded-btn border border-border bg-bg-card px-3 py-2 text-xs text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
            >
              <option value="">-- Choose Class Finance Manager --</option>
              {candidateList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.student_id}) — Role: {c.role}
                </option>
              ))}
            </select>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSaveCFM}
              disabled={!selectedCfmId || cfmSaving}
              className="text-xs h-8"
            >
              {cfmSaving ? 'Saving…' : 'Assign CFM'}
            </Button>
          </div>

          {classFinanceManager ? (
            <div className="flex items-center gap-1.5 text-xs text-success font-medium">
              <UserCheck size={13} />
              <span>Currently assigned: <strong>{classFinanceManager.name}</strong></span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs text-amber-600">
              <AlertTriangle size={13} />
              <span>No Class Finance Manager currently assigned.</span>
            </div>
          )}
        </div>

        {/* Section 2: General Class Representatives / Class Admins */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Shield size={16} className="text-secondary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-secondary">
              General Class Admins
            </h3>
          </div>

          <div>
            <h4 className="text-xs font-medium text-muted mb-2">{t('classes.assignAdmins.currentAdmins')}</h4>
            {loadingCurrent ? (
              <p className="text-xs text-muted">{t('classes.assignAdmins.loading')}</p>
            ) : currentAdmins.length === 0 ? (
              <p className="text-xs text-muted">{t('classes.assignAdmins.noAdmins')}</p>
            ) : (
              <ul className="space-y-1">
                {currentAdmins.map((admin) => (
                  <li key={admin.id} className="flex items-center justify-between py-1 px-2 rounded-lg bg-bg-elevated/40 text-xs">
                    <span className="text-text font-medium">{admin.name} ({admin.student_id})</span>
                    <Button variant="ghost" size="sm" onClick={() => remove(admin)} className="text-error h-7 px-2">
                      {t('classes.assignAdmins.remove')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {availableAdmins.length > 0 && (
            <div>
              <h4 className="text-xs font-medium text-muted mb-2">{t('classes.assignAdmins.availableAdmins')}</h4>
              <ul className="space-y-1">
                {availableAdmins.map((admin) => (
                  <li key={admin.id} className="flex items-center justify-between py-1 px-2 rounded-lg bg-bg-elevated/20 text-xs">
                    <span className="text-text">{admin.name} ({admin.student_id})</span>
                    <Button variant="secondary" size="sm" onClick={() => assign(admin)} className="h-7 px-2">
                      {t('classes.assignAdmins.assign')}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
