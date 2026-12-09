import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { processDailyAppointmentReminders } from '@/app/lib/reminders'
import { createSupabaseRemindersAdapter } from '@/app/lib/reminders-db'

export const dynamic = 'force-dynamic'

function isAuthorizedCronRequest(req: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim()
  if (!cronSecret) return false

  const authHeader = req.headers.get('authorization') || ''
  const expected = `Bearer ${cronSecret}`

  const a = Buffer.from(authHeader)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  try {
    const db = createSupabaseRemindersAdapter()
    const summary = await processDailyAppointmentReminders({ db })

    return NextResponse.json({
      ok: true,
      ...summary,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno'
    console.error('[Cron/Reminders] Falha no processamento:', msg)
    return NextResponse.json(
      { ok: false, error: 'Erro ao processar lembretes automáticos.' },
      { status: 500 }
    )
  }
}
