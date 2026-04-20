import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { ensureUserProfileExists } from '@/backend/auth/provisioning'
import { resolveAuthenticatedUserId } from '@/backend/auth/request-auth'

export const dynamic = 'force-dynamic'

const traceId = () => Math.random().toString(36).substring(7)

export async function POST(request: Request) {
  const requestTrace = traceId()
  try {
    const supabase = await createClient()
    const userId = await resolveAuthenticatedUserId(request)

    if (!userId) {
      return NextResponse.json({ success: false, reason: 'not_authenticated', trace: requestTrace })
    }

    await ensureUserProfileExists(userId)

    const { error } = await supabase
      .from('profiles')
      .update({ last_seen_at: new Date().toISOString() })
      .eq('id', userId)

    if (error) {
      return NextResponse.json({ success: false, reason: 'update_failed', trace: requestTrace })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    const requestTrace = traceId()
    return NextResponse.json({ success: false, reason: 'internal_error', trace: requestTrace })
  }
}
