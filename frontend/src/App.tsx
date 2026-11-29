import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { RequireAuth, RootRedirect } from './auth/RequireAuth'
import { AppShell } from './components/AppShell'
import { CalendarsPage } from './pages/CalendarsPage'
import { DashboardPage } from './pages/DashboardPage'
import { MyCalendarPage } from './pages/MyCalendarPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { OtherCalendarsPage } from './pages/OtherCalendarsPage'
import { SharedCalendarPage } from './pages/SharedCalendarPage'
import { SignInPage } from './pages/SignInPage'
import { VerifyLinkPage } from './pages/VerifyLinkPage'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/auth/verify" element={<VerifyLinkPage />} />
          <Route path="/calendar/:token/not-found" element={<NotFoundPage />} />
          <Route path="/calendar/:token" element={<SharedCalendarPage />} />
          <Route path="/not-found" element={<NotFoundPage />} />
          <Route element={<RequireAuth />}>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/my-calendar" element={<MyCalendarPage />} />
              <Route path="/mycalendar" element={<MyCalendarPage />} />
              <Route path="/calendars" element={<CalendarsPage />} />
              <Route path="/othercalendars" element={<OtherCalendarsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
