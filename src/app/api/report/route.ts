// src/app/api/report/route.ts
// 리포트 요청 — Vercel 은 사내망 DSPM 에 못 닿으므로 사내PC 스크립트(v1.7+)가 getreport 를 대신 불러 준다
// POST /api/report { type, from, to } → report_requests/{type_from_to} 에 요청(최근 결과가 있으면 바로 돌려줌)
// GET  /api/report?id=...            → { status: pending|completed|error, rows, error }
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { todayKstStr } from '@/lib/server-cache';

export const dynamic = 'force-dynamic';

const TYPES = new Set(['PROD_FORM', 'PROD', 'PROD_METHOD', 'PROD_SPEC', 'PROD_PAPER', 'PROD_POSTPROC']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PENDING_DEDUP_MS = 60 * 1000;

// 결과 재사용 시간 — 오늘이 들어간 기간은 5분, 지난 기간은 1시간
const freshMs = (to: string) => (to >= todayKstStr() ? 5 * 60 * 1000 : 60 * 60 * 1000);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const type = String(body?.type || '');
    const from = String(body?.from || '');
    const to = String(body?.to || '');
    const force = body?.force === true;
    if (!TYPES.has(type) || !DATE_RE.test(from) || !DATE_RE.test(to) || from > to) {
      return NextResponse.json({ ok: false, error: 'type/from/to 확인' }, { status: 400 });
    }
    const id = `${type}_${from}_${to}`;
    const ref = getAdminDb().collection('report_requests').doc(id);
    const snap = await ref.get();
    const d = snap.exists ? snap.data()! : null;
    const now = Date.now();
    if (!force && d?.status === 'completed' && now - (d.completedAt || 0) < freshMs(to)) {
      return NextResponse.json({ ok: true, id, status: 'completed', rows: d.rows || [], completedAt: d.completedAt });
    }
    if (d?.status === 'pending' && now - (d.requestedAt || 0) < PENDING_DEDUP_MS) {
      return NextResponse.json({ ok: true, id, status: 'pending' });
    }
    await ref.set({ type, from, to, status: 'pending', requestedAt: now, rows: null, error: null, completedAt: null });
    return NextResponse.json({ ok: true, id, status: 'pending' });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!/^[A-Z_]+_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}$/.test(id)) {
    return NextResponse.json({ ok: false, error: 'id 확인' }, { status: 400 });
  }
  try {
    const snap = await getAdminDb().collection('report_requests').doc(id).get();
    if (!snap.exists) return NextResponse.json({ ok: false, error: '요청 없음' }, { status: 404 });
    const d = snap.data()!;
    return NextResponse.json({ ok: true, id, status: d.status, rows: d.rows || [], error: d.error || null, completedAt: d.completedAt || null });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
