import '@/util/__tests__/defineFetch';
import { renderRefero, renderReferoWithStore, screen, userEvent, within } from '@test/test-utils.tsx';
import { vi } from 'vitest';

import type { Questionnaire, QuestionnaireItem, QuestionnaireResponseItem } from 'fhir/r4';

import { submitForm } from '../../../../../test/selectors';

import {
  ALL_MEDISIN,
  MEDICINE_DATA,
  ROW_DOSE,
  ROW_NAVN,
  calculateWithMedisin,
  gtableControl,
  kopiGroup,
  medisinItem,
  newResponse,
  questionnaireOf,
  readOnlyStringItem,
  repetitionContext,
  sdcCalc,
  stateOf,
  withOccurrences,
  type MedisinRow,
} from '@/__blackbox__/PDR-REFERO-001/fixtures';
import { TableOrderingColum, TableOrderingFunctions } from '@/constants/codingsystems';
import { MIN_OCCURS_URL } from '@/constants/extensions';

const ASPIRIN: MedisinRow = { navn: 'Aspirin', dose: '75 mg' };

const repetitionTable = (code?: QuestionnaireItem['code'], source = ALL_MEDISIN): Questionnaire =>
  questionnaireOf(medisinItem(), {
    ...kopiGroup({
      children: [
        readOnlyStringItem('kopi.navn', 'Navn (kopi)', [sdcCalc(ROW_NAVN)]),
        readOnlyStringItem('kopi.dose', 'Dose (kopi)', [sdcCalc(ROW_DOSE)]),
      ],
    }),
    extension: [gtableControl, repetitionContext(source)],
    ...(code && { code }),
  });

const showCopied = async (questionnaire: Questionnaire, rows: MedisinRow[] = MEDICINE_DATA): Promise<void> => {
  const response = await calculateWithMedisin(questionnaire, rows);
  await renderReferoWithStore({ questionnaire, initialState: stateOf(questionnaire, response) });
};

const bodyRows = (): string[][] =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .map(row =>
      within(row)
        .queryAllByRole('cell')
        .map(cell => cell.textContent ?? '')
    )
    .filter(cells => cells.length > 0);

const sortCodes = (direction: string): QuestionnaireItem['code'] => [
  { system: TableOrderingColum, code: 'kopi.navn' },
  { system: TableOrderingFunctions, code: direction },
];

describe('gtable sorting on screen', () => {
  it('keeps the order of the response without a sort code', async () => {
    await showCopied(repetitionTable(), [...MEDICINE_DATA, ASPIRIN]);

    expect(bodyRows().map(row => row[0])).toEqual(['Paracet', 'Ibux', 'Aspirin']);
  });

  it('sorts ascending on a header click and descending on the next, with each cell staying in its row', async () => {
    await showCopied(repetitionTable(), [...MEDICINE_DATA, ASPIRIN]);
    const header = within(screen.getByRole('table'))
      .getAllByRole('columnheader')
      .find(cell => cell.textContent === 'Navn (kopi)')!;

    await userEvent.click(within(header).getByRole('button'));
    expect(bodyRows()).toEqual([
      ['Aspirin', '75 mg'],
      ['Ibux', '400 mg'],
      ['Paracet', '1 g'],
    ]);

    await userEvent.click(within(header).getByRole('button'));
    expect(bodyRows()).toEqual([
      ['Paracet', '1 g'],
      ['Ibux', '400 mg'],
      ['Aspirin', '75 mg'],
    ]);
  });

  it.each([
    ['ASC', ['Aspirin', 'Ibux', 'Paracet']],
    ['DESC', ['Paracet', 'Ibux', 'Aspirin']],
  ])('sorts a read-only table by the sort code %s from the start', async (direction, expected) => {
    await showCopied(repetitionTable(sortCodes(direction)), [MEDICINE_DATA[1], ASPIRIN, MEDICINE_DATA[0]]);

    expect(bodyRows().map(row => row[0])).toEqual(expected);
  });
});

describe('a gtable the person fills in', () => {
  const table = (extension: QuestionnaireItem['extension'] = []): Questionnaire =>
    questionnaireOf({
      linkId: 'tabell',
      type: 'group',
      text: 'Tabell',
      repeats: true,
      extension: [gtableControl, ...(extension ?? [])],
      item: [{ linkId: 'tabell.navn', type: 'string', text: 'Navn' }],
    });
  const row = (navn: string): QuestionnaireResponseItem => ({
    linkId: 'tabell',
    item: [{ linkId: 'tabell.navn', answer: [{ valueString: navn }] }],
  });
  const show = async (questionnaire: Questionnaire, names: string[]): Promise<void> => {
    const response = withOccurrences(newResponse(questionnaire), 'tabell', names.map(row));
    await renderReferoWithStore({ questionnaire, initialState: stateOf(questionnaire, response) });
  };
  const deleteButtons = (): string[] => screen.queryAllByTestId(/-delete-button$/).map(button => button.getAttribute('data-testid') ?? '');

  it('has a delete button on the second row only, and a visually hidden header for it', async () => {
    await show(table(), ['A', 'B']);

    expect(deleteButtons()).toEqual(['tabell-1-delete-button']);
    expect(within(screen.getByRole('table')).getByRole('columnheader', { name: 'Handlinger' })).toBeInTheDocument();
  });

  it('has no delete button below minOccurs', async () => {
    await show(table([{ url: MIN_OCCURS_URL, valueInteger: 2 }]), ['A', 'B', 'C']);

    expect(deleteButtons()).toEqual(['tabell-2-delete-button']);
  });

  it('gets a third row from the add button', async () => {
    await show(table(), ['A', 'B']);

    await userEvent.click(screen.getByTestId('tabell-repeat-button'));

    expect(within(screen.getByRole('table')).getAllByRole('textbox')).toHaveLength(3);
  });

  it('names a string cell for screen readers with its row number', async () => {
    await show(table(), ['A', 'B']);

    expect(screen.getByRole('textbox', { name: 'Navn, rad 2' })).toHaveValue('B');
  });
});

describe('a gtable without rows', () => {
  it('is not shown', async () => {
    await showCopied(repetitionTable(undefined, "%resource.descendants().where(linkId='finnes-ikke')"));

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('a cell in a read-only table', () => {
  const options = [{ valueCoding: { system: 'urn:test', code: 'a', display: 'A' } }];
  const columns: Array<[string, Partial<QuestionnaireItem>]> = [
    ['string', { type: 'string' }],
    ['text', { type: 'text' }],
    ['integer', { type: 'integer' }],
    ['decimal', { type: 'decimal' }],
    ['quantity', { type: 'quantity' }],
    ['date', { type: 'date' }],
    ['dateTime', { type: 'dateTime' }],
    ['time', { type: 'time' }],
    ['boolean', { type: 'boolean' }],
    ['choice', { type: 'choice', answerOption: options }],
    ['open-choice', { type: 'open-choice', answerOption: options }],
    ['attachment', { type: 'attachment' }],
  ];
  const enabledControls = async (column: Partial<QuestionnaireItem>, readOnly: boolean): Promise<number> => {
    const questionnaire = questionnaireOf({
      linkId: 'tabell',
      type: 'group',
      text: 'Tabell',
      repeats: true,
      readOnly,
      extension: [gtableControl],
      item: [{ linkId: 'tabell.k', text: 'Kolonne', ...column } as QuestionnaireItem],
    });
    const { unmount } = await renderReferoWithStore({ questionnaire, initialState: stateOf(questionnaire, newResponse(questionnaire)) });
    const body = screen.getByRole('table').querySelector('tbody')!;
    const count = body.querySelectorAll(
      'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])'
    ).length;
    unmount();
    return count;
  };

  it.each(columns)(
    'is read-only for %s, without readOnly on the question, and editable in a table the person fills in',
    async (_type, column) => {
      expect(await enabledControls(column, false)).toBeGreaterThan(0);
      expect(await enabledControls(column, true)).toBe(0);
    }
  );
});

describe('validation and enableWhen in gtable cells', () => {
  const tableWith = (column: QuestionnaireItem, extra: Partial<QuestionnaireItem> = {}): Questionnaire =>
    questionnaireOf({
      linkId: 'tabell',
      type: 'group',
      text: 'Tabell',
      repeats: true,
      extension: [gtableControl],
      item: [column],
      ...extra,
    });

  it('stops submit for a required empty cell in a table the person fills in', async () => {
    const onSubmit = vi.fn();
    await renderRefero({
      questionnaire: tableWith({ linkId: 'tabell.navn', type: 'string', text: 'Navn', required: true }),
      props: { onSubmit },
    });

    await submitForm();

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does not stop submit for a required column in a read-only table', async () => {
    const onSubmit = vi.fn();
    await renderRefero({
      questionnaire: tableWith({ linkId: 'tabell.navn', type: 'string', text: 'Navn', required: true }, { readOnly: true }),
      props: { onSubmit },
    });

    await submitForm();

    expect(onSubmit).toHaveBeenCalled();
  });

  it('leaves a cell empty in the row where its condition is off', async () => {
    const questionnaire = questionnaireOf({
      linkId: 'tabell',
      type: 'group',
      text: 'Tabell',
      repeats: true,
      extension: [gtableControl],
      item: [
        { linkId: 'tabell.a', type: 'string', text: 'A' },
        { linkId: 'tabell.b', type: 'string', text: 'B', enableWhen: [{ question: 'tabell.a', operator: '=', answerString: 'ja' }] },
      ],
    });
    const row = (a: string): QuestionnaireResponseItem => ({
      linkId: 'tabell',
      item: [{ linkId: 'tabell.a', answer: [{ valueString: a }] }, { linkId: 'tabell.b' }],
    });
    const response = withOccurrences(newResponse(questionnaire), 'tabell', [row('ja'), row('nei')]);
    await renderReferoWithStore({ questionnaire, initialState: stateOf(questionnaire, response) });
    const table = screen.getByRole('table');

    expect(within(within(table).getByTestId('tabell.b-0')).queryAllByRole('textbox')).toHaveLength(1);
    expect(within(within(table).getByTestId('tabell.b-1')).queryAllByRole('textbox')).toHaveLength(0);
  });
});
