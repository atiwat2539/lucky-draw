import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { ErrorBoundary } from '@/components/feedback/ErrorBoundary'
import { AuthProvider } from '@/features/auth/AuthContext'
import { SystemSettingsProvider } from '@/hooks/useSystemSettings'
import { GameStageRoute, ProtectedRoute } from '@/features/auth/ProtectedRoute'
import { LoginPage } from '@/features/auth/LoginPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { EventsPage } from '@/features/events/EventsPage'
import { ParticipantsPage } from '@/features/participants/ParticipantsPage'
import { PrizesPage } from '@/features/prizes/PrizesPage'
import { LuckyDrawPage } from '@/features/lucky-draw/LuckyDrawPage'
import { DrawHistoryPage } from '@/features/draw-history/DrawHistoryPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { UsersPage } from '@/features/users/UsersPage'
import { SettingsPage } from '@/features/settings/SettingsPage'

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SystemSettingsProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* Dedicated Full-Screen Game / Stage Mode (No Back-Office Sidebar) */}
              <Route element={<GameStageRoute />}>
                <Route path="/play" element={<LuckyDrawPage />} />
                <Route path="/lucky-draw" element={<LuckyDrawPage />} />
              </Route>

              {/* Back-Office Management System */}
              <Route element={<ProtectedRoute />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/events" element={<EventsPage />} />
                <Route path="/participants" element={<ParticipantsPage />} />
                <Route path="/prizes" element={<PrizesPage />} />
                <Route path="/history" element={<DrawHistoryPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/users" element={<UsersPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
          <Toaster position="top-right" richColors closeButton />
        </SystemSettingsProvider>
      </AuthProvider>
    </ErrorBoundary>
  )
}

export default App
