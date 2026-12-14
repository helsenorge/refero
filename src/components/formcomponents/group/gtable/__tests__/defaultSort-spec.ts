import { describe, it, expect } from 'vitest';

import type { QuestionnaireItem } from 'fhir/r4';

import { SortDirection } from '@helsenorge/designsystem-react/components/Table';

import { getDefaultSortFromGTableItem, type Column } from '../sorting';
import { getSortedOrder } from '../tableModel';

import { TableOrderingColum, TableOrderingFunctions } from '@/constants/codingsystems';

const column = (linkId: string): Column => ({ header: linkId, sourceLinkId: linkId, summaryLinkId: linkId, sortable: true });
const columns = [column('sum-date'), column('sum-time'), column('sum-int')];
const gtableItem = (code?: QuestionnaireItem['code']): QuestionnaireItem => ({ linkId: 'sum', type: 'group', repeats: true, code });

describe('getDefaultSortFromGTableItem', () => {
  it('sorts on the column and in the direction of the sort codes', () => {
    const ascending = gtableItem([
      { system: TableOrderingFunctions, code: 'ASC' },
      { system: TableOrderingColum, code: 'sum-int' },
    ]);
    const descending = gtableItem([
      { system: TableOrderingFunctions, code: 'DESC' },
      { system: TableOrderingColum, code: 'sum-time' },
    ]);

    expect(getDefaultSortFromGTableItem(ascending, columns)).toEqual({ sortKey: 'sum-int', sortDir: SortDirection.asc });
    expect(getDefaultSortFromGTableItem(descending, columns)).toEqual({ sortKey: 'sum-time', sortDir: SortDirection.desc });
  });

  it('does not sort without sort codes, so the rows keep the order of the response', () => {
    expect(getDefaultSortFromGTableItem(gtableItem(), columns)).toEqual({});
  });
});

describe('getSortedOrder', () => {
  it('sorts integers as numbers, not as text', () => {
    expect(getSortedOrder(['100', '3', '7'], SortDirection.asc)).toEqual([1, 2, 0]);
  });
});
