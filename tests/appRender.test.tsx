import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '@/App'
import { LoginPage } from '@/features/auth/LoginPage'
import { AuthProvider } from '@/features/auth/AuthContext'
import { SystemSettingsProvider } from '@/hooks/useSystemSettings'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { EventsPage } from '@/features/events/EventsPage'
import { ParticipantsPage } from '@/features/participants/ParticipantsPage'
import { PrizesPage } from '@/features/prizes/PrizesPage'
import { LuckyDrawPage } from '@/features/lucky-draw/LuckyDrawPage'
import { DrawHistoryPage } from '@/features/draw-history/DrawHistoryPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { UsersPage } from '@/features/users/UsersPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { AppLayout } from '@/components/layout/AppLayout'

describe('App smoke render', () => {
  it('renders App without triggering ErrorBoundary', () => {
    const { container } = render(<App />)
    expect(container.textContent).not.toContain('เกิดข้อผิดพลาดในการแสดงผลหน้าจอ')
  })

  it('renders LoginPage cleanly', () => {
    const { container } = render(
      <AuthProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthProvider>
    )
    expect(container.textContent).toContain('เข้าสู่ระบบ')
  })

  it('renders all protected pages without crashing', () => {
    const pages = [
      <DashboardPage key="dash" />,
      <EventsPage key="events" />,
      <ParticipantsPage key="part" />,
      <PrizesPage key="prizes" />,
      <LuckyDrawPage key="draw" />,
      <DrawHistoryPage key="hist" />,
      <ReportsPage key="rep" />,
      <UsersPage key="users" />,
      <SettingsPage key="set" />,
    ]
    for (const page of pages) {
      const { unmount } = render(
        <AuthProvider>
          <SystemSettingsProvider>
            <MemoryRouter>
              <AppLayout>{page}</AppLayout>
            </MemoryRouter>
          </SystemSettingsProvider>
        </AuthProvider>
      )
      unmount()
    }
  })
})
