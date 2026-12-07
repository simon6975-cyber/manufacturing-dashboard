// src/components/ReportCategoryPage.tsx
// 리포트 공통 화면 — 기간 선택 + 분류별 [구분·수량 표 | 비율 도넛]
// 조회하면 탭마다 DSPM getreport(type) 를 사내PC 스크립트(v1.7+)를 거쳐 받아 와(/api/report)
// report-mapping 으로 화면 분류에 묶는다. 분류에 없는 이름은 '기타'.
'use client';

import React, { useRef, useState } from 'react';
import { FileBarChart, Search, Loader2, ChevronDown, ChevronRight } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import DateRangeBar from '@/components/DateRangeBar';
import { presetRange, daysBetween } from '@/lib/date-range';
import { aggregate, RawRow } from '@/lib/report-mapping';
import { fetchApiJson, describeLoadError } from '@/lib/fetch-error';

/** label 이 '내지'·'표지' 면 원본 행 중 그 구분(내지/표지 칸)만 모은다 */
export interface ReportGroup { label?: string; items: string[] }
/** type: DSPM getreport type (PROD_FORM·PROD·PROD_METHOD·PROD_SPEC·PROD_PAPER·PROD_POSTPROC), unit: 수량 단위(기본 '부') */
export interface ReportTab { key: string; label: string; type: string; unit?: string; groups: ReportGroup[] }

const POLL_MS = 1500;
const TIMEOUT_MS = 60 * 1000;

const SERIES = Array.from({ length: 8 }, (_, i) => `var(--series-${i + 1})`);
// 범주색은 항목 순서대로 고정 — 9번째(제품별 '기타')부터는 회색
const colorOf = (i: number) => (i < SERIES.length ? SERIES[i] : 'var(--series-other)');

function GroupCard({ group, rawRows, unit }: { group: ReportGroup; rawRows: RawRow[] | null; unit: string }) {
  const [showRaw, setShowRaw] = useState(false);
  const loaded = rawRows != null;
  const { quantities, mapped } = loaded ? aggregate(rawRows, group.items, group.label) : { quantities: {} as Record<string, number>, mapped: [] };
  // 분류에 '기타'가 없는 그룹(제작방식·후가공)에서 기타가 생기면 줄을 하나 더 만든다
  const items = [...group.items, ...Object.keys(quantities).filter(k => !group.items.includes(k))];
  const rows = items.map((item, i) => ({ item, qty: quantities[item] ?? 0, color: colorOf(i) }));
  const total = rows.reduce((s, r) => s + r.qty, 0);
  const pieData = rows.filter(r => r.qty > 0);

  return (
    <div className="bg-gray-900/60 border border-gray-800 rounded-lg overflow-hidden">
      {group.label && <h2 className="px-4 py-2.5 text-sm font-bold text-gray-200 border-b border-gray-800">{group.label}</h2>}
      <div className="grid md:grid-cols-[minmax(0,1fr)_260px]">
        <table className="w-full text-sm self-start">
          <thead>
            <tr className="text-[11px] text-gray-500 border-b border-gray-800">
              <th className="text-left font-medium px-4 py-2">구분</th>
              <th className="text-right font-medium px-4 py-2">수량/{unit}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.item} className="border-b border-gray-800/50">
                <td className="px-4 py-2 text-gray-200">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm mr-2 align-middle" style={{ background: r.color }} />
                  {r.item}
                </td>
                <td className="px-4 py-2 text-right font-mono text-gray-100">{loaded ? r.qty.toLocaleString() : '-'}</td>
              </tr>
            ))}
            <tr>
              <td className="px-4 py-2 text-gray-400 font-semibold">합계</td>
              <td className="px-4 py-2 text-right font-mono font-semibold text-gray-100">{loaded ? total.toLocaleString() : '-'}</td>
            </tr>
          </tbody>
        </table>
        <div className="relative h-60 md:h-auto md:min-h-60 border-t md:border-t-0 md:border-l border-gray-800">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              {pieData.length > 0 ? (
                <Pie data={pieData} dataKey="qty" nameKey="item" innerRadius="55%" outerRadius="85%" paddingAngle={1}
                  stroke="var(--chart-surface)" strokeWidth={2} isAnimationActive={false}>
                  {pieData.map(r => <Cell key={r.item} fill={r.color} />)}
                </Pie>
              ) : (
                <Pie data={[{ item: '없음', qty: 1 }]} dataKey="qty" innerRadius="55%" outerRadius="85%" isAnimationActive={false}
                  fill="var(--series-other)" fillOpacity={0.2} stroke="none" />
              )}
              {pieData.length > 0 && (
                <Tooltip
                  contentStyle={{ backgroundColor: '#111827', border: '1px solid #1f2937', borderRadius: 8, fontSize: 12 }}
                  itemStyle={{ color: '#f3f4f6' }}
                  formatter={(v, name) => [`${Number(v).toLocaleString()} ${unit} (${total > 0 ? (Number(v) / total * 100).toFixed(1) : 0}%)`, String(name)]} />
              )}
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-[11px] text-gray-500 text-center leading-tight">
              {pieData.length > 0 ? <>합계<br /><span className="text-sm font-bold text-gray-200">{total.toLocaleString()}</span><span className="text-[10px] text-gray-500 ml-0.5">{unit}</span></> : loaded ? '수량 없음' : '조회 전'}
            </span>
          </div>
        </div>
      </div>
      {loaded && (
        <div className="border-t border-gray-800">
          <button type="button" onClick={() => setShowRaw(v => !v)}
            className="w-full flex items-center gap-1 px-4 py-1.5 text-[11px] text-gray-500 hover:text-gray-300">
            {showRaw ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            DSPM 원본 구분 {mapped.length}건 · 분류 매핑 확인
          </button>
          {showRaw && (
            <table className="w-full text-[11px] mb-2">
              <tbody>
                {mapped.length === 0 && <tr><td className="px-4 py-1 text-gray-600">원본 행이 없습니다</td></tr>}
                {mapped.map((m, i) => (
                  <tr key={i} className="border-t border-gray-800/40">
                    <td className="px-4 py-1 text-gray-300">{m.part ? `${m.part} · ` : ''}{m.label}</td>
                    <td className="px-2 py-1 text-gray-500">→</td>
                    <td className={`px-2 py-1 ${/^기타|비규격/.test(m.item) && !/^기타|비규격/.test(m.label) ? 'text-amber-400' : 'text-gray-300'}`}>{m.item}</td>
                    <td className="px-4 py-1 text-right font-mono text-gray-400">{m.qty.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

export default function ReportCategoryPage({ title, description, tabs }: {
  title: string; description: string; tabs: ReportTab[];
}) {
  const [active, setActive] = useState(tabs[0]?.key);
  const tab = tabs.find(t => t.key === active) ?? tabs[0];
  const [[start, end], setRange] = useState<[string, string]>(() => presetRange('thisMonth'));
  const [rowsByType, setRowsByType] = useState<Record<string, RawRow[]> | null>(null);
  const [queried, setQueried] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [waitSec, setWaitSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const runRef = useRef(0);
  const rangeOk = !!start && !!end && daysBetween(start, end) > 0;

  // 탭별 type 을 한꺼번에 요청하고, 사내PC 가 채울 때까지 기다린다
  const handleQuery = async () => {
    if (!rangeOk) return;
    const run = ++runRef.current;
    setLoading(true);
    setError(null);
    setWaitSec(0);
    const types = Array.from(new Set(tabs.map(t => t.type)));
    try {
      type Resp = { id: string; status: string; rows?: RawRow[]; error?: string | null };
      const results: Record<string, RawRow[]> = {};
      const pending = new Map<string, string>(); // type → id
      for (const r of await Promise.all(types.map(type => fetchApiJson<Resp>('/api/report', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, from: start, to: end }),
      }).then(j => ({ type, j }))))) {
        if (r.j.status === 'completed') results[r.type] = r.j.rows || [];
        else pending.set(r.type, r.j.id);
      }
      const startedAt = Date.now();
      while (pending.size > 0) {
        if (runRef.current !== run) return; // 새 조회가 시작됨
        if (Date.now() - startedAt > TIMEOUT_MS) {
          throw new Error('사내PC 스크립트 응답이 없습니다 — dspm-log-sync.js v1.7 이상이 실행 중인지 확인하세요');
        }
        await new Promise(res => setTimeout(res, POLL_MS));
        setWaitSec(Math.round((Date.now() - startedAt) / 1000));
        for (const [type, id] of Array.from(pending)) {
          const j = await fetchApiJson<Resp>(`/api/report?id=${encodeURIComponent(id)}`);
          if (j.status === 'completed') { results[type] = j.rows || []; pending.delete(type); }
          else if (j.status === 'error') throw new Error(`DSPM 조회 실패 (${type}): ${j.error || '알 수 없음'}`);
        }
      }
      if (runRef.current !== run) return;
      setRowsByType(results);
      setQueried(`${start} ~ ${end}`);
    } catch (err) {
      if (runRef.current === run) setError(describeLoadError(err));
    }
    if (runRef.current === run) setLoading(false);
  };

  return (
    <div className="p-5 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-100 flex items-center gap-2"><FileBarChart className="w-6 h-6 text-gray-400" />{title}</h1>
        <p className="text-xs text-gray-500 mt-1">{description}</p>
      </div>

      {/* 기간 — 리포트 공통 */}
      <div className="bg-gray-900/60 border border-gray-800 rounded-lg p-3 flex flex-wrap items-center gap-2">
        <DateRangeBar start={start} end={end} onChange={setRange} />
        <div className="flex-1" />
        {loading && <span className="text-xs text-blue-400">사내PC에서 DSPM 조회 중… {waitSec > 0 ? `${waitSec}초` : ''}</span>}
        {!loading && queried && <span className="text-xs text-gray-500">조회 기간 {queried}</span>}
        <button type="button" onClick={handleQuery} disabled={!rangeOk || loading}
          className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
            !rangeOk || loading ? 'bg-gray-800 text-gray-600 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 text-white'
          }`}>
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}조회
        </button>
      </div>

      {error && <p className="text-sm text-amber-400">데이터를 불러오지 못했습니다 · {error}</p>}
      {!rowsByType && !loading && !error && (
        <p className="text-xs text-gray-500">기간을 고른 뒤 [조회]를 누르세요 — DSPM 리포트를 사내PC를 거쳐 가져옵니다</p>
      )}

      {tabs.length > 1 && (
        <div className="flex gap-1 border-b border-gray-800">
          {tabs.map(t => (
            <button key={t.key} type="button" onClick={() => setActive(t.key)}
              className={`px-4 py-2 text-sm border-b-2 -mb-px transition-colors ${
                t.key === tab.key ? 'border-blue-500 text-gray-100 font-semibold' : 'border-transparent text-gray-500 hover:text-gray-300'
              }`}>{t.label}</button>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {tab.groups.map((g, gi) => (
          <GroupCard key={`${tab.key}-${gi}`} group={g} unit={tab.unit ?? '부'} rawRows={rowsByType ? rowsByType[tab.type] ?? [] : null} />
        ))}
      </div>
    </div>
  );
}
