import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { resolveAuthenticatedUserId } from '@/backend/auth/request-auth'

export const dynamic = 'force-dynamic'

const traceId = () => Math.random().toString(36).substring(7)

export async function GET(request: Request) {
  const requestTrace = traceId()
  try {
    const supabase = await createClient()
    const userId = await resolveAuthenticatedUserId(request)

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized', trace: requestTrace }, { status: 401 })
    }

    // Get online users (active in last 5 minutes), including the current user.
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60000).toISOString()
    
    const { data: onlineUsers, error } = await supabase
      .from('profiles')
      .select('id, full_name, avatar_url, bio, profession, role')
      .eq('is_active', true)
      .gte('last_seen_at', fiveMinutesAgo)
      .limit(50)
      .order('last_seen_at', { ascending: false })

    if (error) {
      return NextResponse.json(
        { error: 'Failed to fetch online users', trace: requestTrace },
        { status: 500 }
      )
    }

    return NextResponse.json({ data: onlineUsers || [] })
  } catch (error) {
    const requestTrace = traceId()
    return NextResponse.json(
      { error: 'Internal server error', trace: requestTrace },
      { status: 500 }
    )
  }
}
