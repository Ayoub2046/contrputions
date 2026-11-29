import { useTranslation } from 'react-i18next'
import { useAuth } from '../../features/auth/AuthContext'
import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  Wallet,
  Receipt,
  FileText,
  Settings,
  LogOut,
  Globe,
  Shield,
  Sun,
  Moon,
  Trash2,
  MessageSquare,
  Building2,
  BookOpen,
  BarChart3,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { useTheme } from '../../hooks/useTheme'
import { PwaInstallButton } from '../pwa/PwaInstallButton'
import { NotificationBell } from '../../features/notifications/NotificationBell'
import { AppLogo, useAppName } from '../../hooks/useAppLogo'
import type { UserRole } from '../../lib/types'

interface SidebarProps {
  role: UserRole
  onSignOut: () => void
}

const navItems: Record<UserRole, { to: string; icon: any; key: string }[]> = {
  super_admin: [
    { to: '/dashboard', icon: LayoutDashboard, key: 'dashboard' },
    { to: '/admins', icon: Shield, key: 'admins' },
    { to: '/admin-contacts', icon: MessageSquare, key: 'adminContacts' },
    { to: '/faculties', icon: Building2, key: 'faculties' },
    { to: '/classes', icon: Users, key: 'classes' },
    { to: '/students', icon: Users, key: 'students' },
    { to: '/contributions', icon: Wallet, key: 'contributions' },
    { to: '/expenses', icon: Receipt, key: 'expenses' },
    { to: '/reports', icon: FileText, key: 'reports' },
    { to: '/recycle-bin', icon: Trash2, key: 'recycleBin' },
    { to: '/landing-cms', icon: Globe, key: 'landingCms' },
    { to: '/settings', icon: Settings, key: 'settings' },
  ],
  admin: [
    { to: '/dashboard', icon: LayoutDashboard, key: 'dashboard' },
    { to: '/admin-contacts', icon: MessageSquare, key: 'adminContacts' },
    { to: '/students', icon: Users, key: 'students' },
    { to: '/contributions', icon: Wallet, key: 'contributions' },
    { to: '/expenses', icon: Receipt, key: 'expenses' },
    { to: '/reports', icon: FileText, key: 'reports' },
    { to: '/recycle-bin', icon: Trash2, key: 'recycleBin' },
  ],
  finance_manager: [
    { to: '/dashboard', icon: LayoutDashboard, key: 'dashboard' },
    { to: '/faculties', icon: Building2, key: 'faculties' },
    { to: '/classes', icon: Users, key: 'classes' },
    { to: '/students', icon: Users, key: 'students' },
    { to: '/contributions', icon: Wallet, key: 'contributions' },
    { to: '/expenses', icon: Receipt, key: 'expenses' },
    { to: '/reports', icon: FileText, key: 'reports' },
    { to: '/admin-contacts', icon: MessageSquare, key: 'adminContacts' },
  ],
  faculty_finance_manager: [
    { to: '/dashboard', icon: LayoutDashboard, key: 'dashboard' },
    { to: '/faculty-finance', icon: Building2, key: 'facultyFinance' },
    { to: '/reports', icon: BarChart3, key: 'reports' },
    { to: '/admin-contacts', icon: MessageSquare, key: 'adminContacts' },
  ],
  class_finance_manager: [
    { to: '/dashboard', icon: LayoutDashboard, key: 'dashboard' },
    { to: '/class-finance', icon: BookOpen, key: 'classFinance' },
    { to: '/reports', icon: BarChart3, key: 'reports' },
    { to: '/admin-contacts', icon: MessageSquare, key: 'adminContacts' },
  ],
  student: [
    { to: '/dashboard', icon: LayoutDashboard, key: 'dashboard' },
    { to: '/settings', icon: Settings, key: 'settings' },
  ],
}

export { navItems }

export function Sidebar({ role, onSignOut }: SidebarProps) {
  const { t, i18n } = useTranslation()
  const { adminClasses, activeClassId, setActiveClassId } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const appName = useAppName()
  const items = navItems[role] ?? navItems.student ?? []

  const languages = [
    { code: 'en', label: 'English' },
    { code: 'so', label: 'Soomaali' },
  ]

  return (
    <aside className="hidden lg:flex fixed left-0 top-0 z-50 h-screen w-64 bg-bg-sidebar text-text flex-col border-r border-border">
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <div className="flex items-center gap-2.5 min-w-0">
          <AppLogo className="h-8 w-auto shrink-0" alt={appName} />
          <span className="text-base font-semibold text-text truncate">{appName}</span>
        </div>
        <NotificationBell placement="sidebar" />
      </div>

      {adminClasses.length > 0 && (
        <div className="px-4 pt-4">
          <label className="text-xs text-muted mb-1 block">{t('nav.activeClass')}</label>
          <select
            value={activeClassId ?? ''}
            onChange={(e) => setActiveClassId(e.target.value || null)}
            className="w-full rounded-btn border border-border bg-bg-card px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
          >
            {adminClasses.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      )}

      <nav className="flex flex-col gap-1 p-4 pt-4 flex-1">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-btn px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-brand-50 text-brand-600'
                  : 'text-secondary hover:bg-bg-elevated hover:text-text',
              )
            }
          >
            <item.icon size={18} />
            {t(`nav.${item.key}`)}
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-border space-y-2">
        <PwaInstallButton className="w-full justify-center mb-1" size="sm" />

        <div className="flex items-center gap-2">
          <Globe size={16} className="text-muted shrink-0" />
          <select
            value={i18n.language}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
            className="flex-1 rounded-btn border border-border bg-bg-card px-2 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand-600/30"
          >
            {languages.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
        </div>
        <button
          onClick={toggleTheme}
          className="flex w-full items-center gap-3 rounded-btn px-3 py-2 text-sm font-medium text-secondary hover:bg-bg-elevated hover:text-text transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          {theme === 'dark' ? t('nav.lightMode') : t('nav.darkMode')}
        </button>
        <button
          onClick={onSignOut}
          className="flex w-full items-center justify-between rounded-btn border border-error/30 bg-error/5 px-3 py-2.5 text-sm font-semibold text-error hover:bg-error hover:text-white transition-all cursor-pointer shadow-xs active:scale-98"
        >
          <span className="flex items-center gap-2.5">
            <LogOut size={17} />
            {t('nav.signOut')}
          </span>
          <span className="text-[10px] uppercase font-bold tracking-wider opacity-80">Exit</span>
        </button>
      </div>
    </aside>
  )
}
