import { describe, it, expect } from 'vitest';

import type { QuestionnaireItem } from 'fhir/r4';

import { SortDirection } from '@helsenorge/designsystem-react/components/Table';

import { getDefaultSortFromGTableItem, type Column } from '../sorting';
import { getSortedOrder } from '../tableModel';

import { TableOrderingColum, TableOrderingFunctions } from '@/constants/codingsystems';

const column = (linkId: string): Column => ({ linkId, header: linkId, sortable: true });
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

  it('sorts on the first sortable column when the direction has no valid column', () => {
    const groupFirst = [{ ...column('sum-gruppe'), sortable: false }, ...columns];
    const unknownColumn = gtableItem([
      { system: TableOrderingFunctions, code: 'DESC' },
      { system: TableOrderingColum, code: 'finnes-ikke' },
    ]);
    const groupColumn = gtableItem([
      { system: TableOrderingFunctions, code: 'DESC' },
      { system: TableOrderingColum, code: 'sum-gruppe' },
    ]);
    const noColumn = gtableItem([{ system: TableOrderingFunctions, code: 'DESC' }]);

    expect(getDefaultSortFromGTableItem(unknownColumn, groupFirst)).toEqual({ sortKey: 'sum-date', sortDir: SortDirection.desc });
    expect(getDefaultSortFromGTableItem(groupColumn, groupFirst)).toEqual({ sortKey: 'sum-date', sortDir: SortDirection.desc });
    expect(getDefaultSortFromGTableItem(noColumn, groupFirst)).toEqual({ sortKey: 'sum-date', sortDir: SortDirection.desc });
  });

  it('sorts ascending on a column given without a direction', () => {
    const onlyColumn = gtableItem([{ system: TableOrderingColum, code: 'sum-time' }]);

    expect(getDefaultSortFromGTableItem(onlyColumn, columns)).toEqual({ sortKey: 'sum-time', sortDir: SortDirection.asc });
  });
});

describe('getSortedOrder', () => {
  it('sorts integers as numbers, not as text', () => {
    expect(getSortedOrder(['100', '3', '7'], SortDirection.asc)).toEqual([1, 2, 0]);
  });
});
