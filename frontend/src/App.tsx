import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { AuthProvider } from './contexts/AuthContext'
import { ToastProvider } from './contexts/ToastContext'
import { ProtectedRoute } from './components/ProtectedRoute'
import { LoadingSpinner } from './components/Common'
import { LandingPage } from './pages/LandingPage'

// Route-level code splitting for faster initial page load
const PublicTransparencyPage = lazy(() =>
  import('./pages/PublicTransparencyPage').then((m) => ({ default: m.PublicTransparencyPage })),
)
const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })),
)
const CitizenDashboard = lazy(() =>
  import('./pages/citizen/CitizenDashboard').then((m) => ({ default: m.CitizenDashboard })),
)
const ReportIssuePage = lazy(() =>
  import('./pages/citizen/ReportIssuePage').then((m) => ({ default: m.ReportIssuePage })),
)
const MyComplaintsPage = lazy(() =>
  import('./pages/citizen/MyComplaintsPage').then((m) => ({ default: m.MyComplaintsPage })),
)
const CitizenComplaintDetailPage = lazy(() =>
  import('./pages/citizen/CitizenComplaintDetailPage').then((m) => ({ default: m.CitizenComplaintDetailPage })),
)
const AdminDashboard = lazy(() =>
  import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
)
const AdminIncidentsPage = lazy(() =>
  import('./pages/admin/AdminIncidentsPage').then((m) => ({ default: m.AdminIncidentsPage })),
)
const AdminIncidentDetailPage = lazy(() =>
  import('./pages/admin/AdminIncidentDetailPage').then((m) => ({ default: m.AdminIncidentDetailPage })),
)
const AdminWorkOrdersPage = lazy(() =>
  import('./pages/admin/AdminWorkOrdersPage').then((m) => ({ default: m.AdminWorkOrdersPage })),
)
const AdminMapPage = lazy(() =>
  import('./pages/admin/AdminMapPage').then((m) => ({ default: m.AdminMapPage })),
)
const AdminAnalyticsPage = lazy(() =>
  import('./pages/admin/AdminAnalyticsPage').then((m) => ({ default: m.AdminAnalyticsPage })),
)
const AdminDepartmentsPage = lazy(() =>
  import('./pages/admin/AdminOrgPages').then((m) => ({ default: m.AdminDepartmentsPage })),
)
const AdminTeamsPage = lazy(() =>
  import('./pages/admin/AdminOrgPages').then((m) => ({ default: m.AdminTeamsPage })),
)
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><LoadingSpinner label="Loading CivicFix AI..." /></div>}>
              <Routes>
                {/* Public */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/transparency" element={<PublicTransparencyPage />} />
                <Route path="/login" element={<AuthPage defaultMode="login" />} />
                <Route path="/register" element={<AuthPage defaultMode="register" />} />

                {/* Citizen Portal */}
                <Route path="/citizen" element={<ProtectedRoute><CitizenDashboard /></ProtectedRoute>} />
                <Route path="/citizen/report" element={<ProtectedRoute><ReportIssuePage /></ProtectedRoute>} />
                <Route path="/citizen/complaints" element={<ProtectedRoute><MyComplaintsPage /></ProtectedRoute>} />
                <Route path="/citizen/complaints/:id" element={<ProtectedRoute><CitizenComplaintDetailPage /></ProtectedRoute>} />
                <Route path="/citizen/profile" element={<ProtectedRoute><ProfilePage portal="citizen" /></ProtectedRoute>} />

                {/* Administrator Portal */}
                <Route path="/admin" element={<ProtectedRoute requireRole="admin"><AdminDashboard /></ProtectedRoute>} />
                <Route path="/admin/incidents" element={<ProtectedRoute requireRole="admin"><AdminIncidentsPage /></ProtectedRoute>} />
                <Route path="/admin/incidents/:id" element={<ProtectedRoute requireRole="admin"><AdminIncidentDetailPage /></ProtectedRoute>} />
                <Route path="/admin/work-orders" element={<ProtectedRoute requireRole="admin"><AdminWorkOrdersPage /></ProtectedRoute>} />
                <Route path="/admin/map" element={<ProtectedRoute requireRole="admin"><AdminMapPage /></ProtectedRoute>} />
                <Route path="/admin/analytics" element={<ProtectedRoute requireRole="admin"><AdminAnalyticsPage /></ProtectedRoute>} />
                <Route path="/admin/departments" element={<ProtectedRoute requireRole="admin"><AdminDepartmentsPage /></ProtectedRoute>} />
                <Route path="/admin/teams" element={<ProtectedRoute requireRole="admin"><AdminTeamsPage /></ProtectedRoute>} />
                <Route path="/admin/profile" element={<ProtectedRoute requireRole="admin"><ProfilePage portal="admin" /></ProtectedRoute>} />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </MotionConfig>
  )
}
