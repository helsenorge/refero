import type { QuestionnaireItem } from 'fhir/r4';

import { SortDirection } from '@helsenorge/designsystem-react/components/Table';

import { TableOrderingColum, TableOrderingFunctions } from '@/constants/codingsystems';

export type Column = {
  linkId: string;
  header: string;
  sortable: boolean;
};

function mapOrderFnToDir(code?: string): SortDirection | undefined {
  if (!code) return undefined;
  const c = code.toUpperCase();
  if (c === 'ASC' || c === 'ASCENDING') return SortDirection.asc;
  if (c === 'DESC' || c === 'DESCENDING') return SortDirection.desc;
  return undefined;
}

export function getDefaultSortFromGTableItem(
  gTableItem: QuestionnaireItem,
  columns: Column[]
): { sortKey?: string; sortDir?: SortDirection } {
  const codes = gTableItem.code ?? [];
  const dirCode = codes.find(c => c.system === TableOrderingFunctions)?.code;
  const sortDir = mapOrderFnToDir(dirCode);

  const colCode = codes.find(c => c.system === TableOrderingColum)?.code;
  const sortableColumns = columns.filter(c => c.sortable);
  const hasColumn = sortableColumns.some(c => c.linkId === colCode);

  // Rows keep the order of the response unless the questionnaire asks for sorting. A direction without a
  // (valid) column still asks for it, and sorts by the first column.
  if (hasColumn) {
    return { sortKey: colCode, sortDir: sortDir ?? SortDirection.asc };
  }
  if (sortDir) {
    return { sortKey: sortableColumns[0]?.linkId, sortDir };
  }
  return {};
}

export function compareMixed(a: string, b: string): number {
  const aE = a === '' || a == null;
  const bE = b === '' || b == null;
  if (aE && bE) return 0;
  if (aE) return 1;
  if (bE) return -1;

  const ad = toDateMs(a),
    bd = toDateMs(b);
  if (ad != null && bd != null) return ad - bd;

  const at = toTimeMs(a),
    bt = toTimeMs(b);
  if (at != null && bt != null) return at - bt;

  const an = toNumber(a),
    bn = toNumber(b);
  if (an != null && bn != null) return an - bn;

  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function toNumber(s: string): number | null {
  if (!/^[-+]?\d+(\.\d+)?$/.test(s.trim())) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function toDateMs(s: string): number | null {
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const t = Date.parse(s);
    return Number.isFinite(t) ? t : null;
  }
  return null;
}
function toTimeMs(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s.trim());
  if (!m) return null;
  const h = +m[1],
    min = +m[2],
    sec = m[3] ? +m[3] : 0;
  if (h > 23 || min > 59 || sec > 59) return null;
  return h * 3600_000 + min * 60_000 + sec * 1000;
}
