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

    // Get community members (include current user so feed sidebar can always show "You")
    const { data: members, error } = await supabase
      .from('profiles')
      .select('id, full_name, avatar_url, bio, profession, role, last_seen_at')
      .eq('is_active', true)
      .limit(100)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json(
        { error: 'Failed to fetch members', trace: requestTrace },
        { status: 500 }
      )
    }

    return NextResponse.json({ data: members || [] })
  } catch (error) {
    const requestTrace = traceId()
    return NextResponse.json(
      { error: 'Internal server error', trace: requestTrace },
      { status: 500 }
    )
  }
}
