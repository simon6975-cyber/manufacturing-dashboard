// src/lib/count-unit.ts
// 장비군(equipmentGroup) 기준 작업건수 단위

export function getCountUnit(equipmentGroup: string): string {
  if (/연속지출력|롤재단/.test(equipmentGroup)) return '페이지';
  if (/낱장출력|코팅|라미네이팅|에폭시|낱장재단/.test(equipmentGroup)) return '장';
  if (/제본|중철|날개접지|시험지접지|2면재단|포장/.test(equipmentGroup)) return '부';
  return '건';
}
