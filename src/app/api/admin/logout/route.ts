import { NextRequest, NextResponse } from 'next/server'
import { adminError, clearAdminCookie, logoutAdmin, validateWriteRequest } from '../../../../lib/adminAuth'

export async function POST(request: NextRequest) {
  const rejected = validateWriteRequest(request)
  if (rejected) return rejected
  try {
    if (!(await logoutAdmin(request))) return adminError('unauthorized', 401)
    const response = NextResponse.json({ authenticated: false }, { headers: { 'Cache-Control': 'no-store' } })
    clearAdminCookie(response)
    return response
  } catch {
    return adminError('auth_unavailable', 503)
  }
}
