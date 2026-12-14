import { describe, it, expect } from 'vitest';

import { SortDirection } from '@helsenorge/designsystem-react/components/Table';

import { getSortedOrder } from '../tableModel';

describe('getSortedOrder', () => {
  it('sorts numbers, with empty values last ascending and first descending', () => {
    const values = ['10', '2', ''];
    expect(getSortedOrder(values, SortDirection.asc)).toEqual([1, 0, 2]);
    expect(getSortedOrder(values, SortDirection.desc)).toEqual([2, 0, 1]);
  });

  it('sorts times as times', () => {
    expect(getSortedOrder(['12:30', '08:15', ''], SortDirection.asc)).toEqual([1, 0, 2]);
  });

  it('sorts dates as dates', () => {
    expect(getSortedOrder(['2024-01-01', '2023-12-31', ''], SortDirection.asc)).toEqual([1, 0, 2]);
  });

  it('sorts other text naturally', () => {
    expect(getSortedOrder(['item9', 'item10', 'item2'], SortDirection.asc)).toEqual([2, 0, 1]);
  });

  it('sorts a text with a semicolon on the whole text', () => {
    expect(getSortedOrder(['A; Z', 'A; B'], SortDirection.asc)).toEqual([1, 0]);
  });

  it('keeps the order of the response for equal values', () => {
    expect(getSortedOrder(['b', 'a', 'b', 'a'], SortDirection.desc)).toEqual([0, 2, 1, 3]);
  });
});
