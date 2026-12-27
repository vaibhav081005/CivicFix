import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { LoadingSpinner } from './Common'

export function ProtectedRoute({
  children,
  requireRole,
}: {
  children: React.ReactNode
  requireRole?: 'citizen' | 'admin'
}) {
  const { session, profile, loading } = useAuth()
  const location = useLocation()

  if (loading) return <LoadingSpinner label="Checking session..." />
  if (!session) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }
  if (requireRole === 'admin' && profile?.role !== 'admin') {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="card p-8 max-w-md text-center">
          <h2 className="text-lg font-semibold text-[#101828]">Administrator Access Required</h2>
          <p className="text-sm text-[#64748B] mt-2">
            Your account is registered as a citizen. Administrator accounts must be promoted
            through the controlled database setup process.
          </p>
          <a href="/citizen" className="btn-primary mt-5">
            Go to Citizen Portal
          </a>
        </div>
      </div>
    )
  }
  return <>{children}</>
}
