// src/lib/report-mapping.ts
// DSPM getreport 원본 행 → 리포트 화면 분류(구분별 수량)
// 응답 칸 이름이 정해지지 않아, 각 행에서 '구분 이름' 글자 칸과 '수량' 숫자 칸을 찾아 쓴다.
// 화면 분류에 없는 이름은 그 분류의 '기타'(판형은 '비규격')로 묶는다.

export type RawRow = Record<string, string | number | boolean | null>;
export interface ParsedRow { label: string; qty: number; part: string | null }
export interface MappedRow { label: string; qty: number; item: string; part: string | null }

const NAME_KEY = /NM|NAME|GUBUN|구분|명/i;                                // 1순위: 이름 칸
const LABEL_KEY = /TYPE|KIND|FORM|SPEC|PAPER|METHOD|POST|PROD|ITEM|DESC/i; // 2순위
const QTY_KEY = /CNT|QTY|수량|COUNT|SUM|TOT|AMT|부수|권수/i;
const PART_RE = /^(내지|표지)$/;

/** 원본 한 행에서 구분 이름·수량·(용지) 내지/표지 를 고른다 */
export function parseRow(row: RawRow): ParsedRow | null {
  const entries = Object.entries(row);
  const strings = entries.filter(([, v]) => typeof v === 'string' && String(v).trim() !== '') as [string, string][];
  const numberOf = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && /^-?[\d,.]+$/.test(v.trim()) ? Number(v.replace(/,/g, '')) : NaN);

  const partEntry = strings.find(([, v]) => PART_RE.test(v.trim()));
  const part = partEntry ? partEntry[1].trim() : null;
  // 구분 이름: 이름스러운 칸 우선, 내지/표지·숫자뿐인 값은 제외
  const labelCands = strings.filter(([, v]) => !PART_RE.test(v.trim()) && Number.isNaN(numberOf(v)));
  const label = (labelCands.find(([k]) => NAME_KEY.test(k)) ?? labelCands.find(([k]) => LABEL_KEY.test(k) && !/CD|CODE/i.test(k))
    ?? labelCands[0])?.[1]?.trim();
  // 수량: 수량스러운 칸 우선, 없으면 첫 숫자 칸
  const nums = entries.map(([k, v]) => [k, numberOf(v)] as [string, number]).filter(([, n]) => Number.isFinite(n));
  const qty = (nums.find(([k]) => QTY_KEY.test(k)) ?? nums[0])?.[1];
  if (!label || qty == null) return null;
  return { label, qty, part };
}

const norm = (s: string) => s.replace(/\(.*?\)/g, '').replace(/[\s\-_·.]/g, '').toLowerCase();

/** 이름 → 화면 분류 항목. 없으면 '기타'(또는 판형 '비규격') */
export function mapToItem(label: string, items: string[]): string {
  const n = norm(label);
  const exact = items.find((it) => norm(it) === n);
  if (exact) return exact;
  // '무철제본(시험지)' ↔ '무철제본', '미색 80' ↔ '미색80g' 처럼 한쪽이 다른 쪽을 포함
  const partial = items.find((it) => { const m = norm(it); return m.length >= 2 && (n.startsWith(m) || m.startsWith(n)); });
  if (partial && !/^기타/.test(partial)) return partial;
  return items.find((it) => /^기타/.test(it)) ?? items.find((it) => it === '비규격') ?? '기타';
}

/** 원본 행들을 한 분류 그룹(내지/표지 등)으로 모은다 — part 가 있으면 groupLabel 과 같은 행만 */
export function aggregate(rows: RawRow[], items: string[], groupLabel?: string): { quantities: Record<string, number>; mapped: MappedRow[] } {
  const quantities: Record<string, number> = {};
  const mapped: MappedRow[] = [];
  for (const raw of rows) {
    const p = parseRow(raw);
    if (!p) continue;
    if (groupLabel && p.part && p.part !== groupLabel) continue;
    const item = mapToItem(p.label, items);
    quantities[item] = (quantities[item] || 0) + p.qty;
    mapped.push({ label: p.label, qty: p.qty, item, part: p.part });
  }
  return { quantities, mapped };
}
