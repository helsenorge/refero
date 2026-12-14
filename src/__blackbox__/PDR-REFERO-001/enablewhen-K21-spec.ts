import { configureStore } from '@reduxjs/toolkit';

import type { Questionnaire, QuestionnaireItem, QuestionnaireResponse, QuestionnaireResponseItem } from 'fhir/r4';

import { answersOf, newResponse, occurrencesOf, questionnaireOf, repetitionContext, sdcCalc, stateOf, withOccurrences } from './fixtures';

import { newBooleanValueAction } from '@/actions/newValue';
import { runCalculatorsAction, runEnableWhenAction } from '@/actions/thunks';
import rootReducer, { type AppStore } from '@/reducers';

const fromRow = (linkId: string): string => `%row.item.where(linkId='${linkId}').answer.value`;
const isTrue = (question: string): QuestionnaireItem['enableWhen'] => [{ question, operator: '=', answerBoolean: true }];

const visKopi: QuestionnaireItem = { linkId: 'vis-kopi', type: 'boolean', text: 'Vis kopi' };

const questionnaire = (): Questionnaire =>
  questionnaireOf(
    visKopi,
    {
      linkId: 'medisin',
      type: 'group',
      text: 'Medisin',
      repeats: true,
      item: [
        { linkId: 'medisin.navn', type: 'string', text: 'Navn' },
        { linkId: 'medisin.antall', type: 'decimal', text: 'Antall' },
        { linkId: 'medisin.vis-dose', type: 'boolean', text: 'Vis dose' },
        { linkId: 'medisin.dose', type: 'string', text: 'Dose' },
      ],
    },
    {
      linkId: 'kopi',
      type: 'group',
      text: 'Kopi',
      repeats: true,
      readOnly: true,
      enableWhen: isTrue('vis-kopi'),
      extension: [repetitionContext("%resource.descendants().where(linkId='medisin')")],
      item: [
        { linkId: 'kopi.navn', type: 'string', text: 'Navn', readOnly: true, extension: [sdcCalc(fromRow('medisin.navn'))] },
        { linkId: 'kopi.antall', type: 'decimal', text: 'Antall', readOnly: true, extension: [sdcCalc(fromRow('medisin.antall'))] },
        { linkId: 'kopi.vis-dose', type: 'boolean', text: 'Vis dose', readOnly: true, extension: [sdcCalc(fromRow('medisin.vis-dose'))] },
        {
          linkId: 'kopi.dose',
          type: 'string',
          text: 'Dose',
          readOnly: true,
          enableWhen: isTrue('kopi.vis-dose'),
          extension: [sdcCalc(fromRow('medisin.dose'))],
        },
      ],
    },
    {
      linkId: 'sum',
      type: 'decimal',
      text: 'Sum',
      readOnly: true,
      extension: [sdcCalc("%resource.descendants().where(linkId='kopi.antall').answer.value.sum()")],
    }
  );

const medisin = (navn: string, antall: number, visDose: boolean, dose: string): QuestionnaireResponseItem => ({
  linkId: 'medisin',
  item: [
    { linkId: 'medisin.navn', answer: [{ valueString: navn }] },
    { linkId: 'medisin.antall', answer: [{ valueDecimal: antall }] },
    { linkId: 'medisin.vis-dose', answer: [{ valueBoolean: visDose }] },
    { linkId: 'medisin.dose', answer: [{ valueString: dose }] },
  ],
});

function startResponse(q: Questionnaire): QuestionnaireResponse {
  const withRows = withOccurrences(newResponse(q), 'medisin', [medisin('Paracet', 1, true, '1 g'), medisin('Ibux', 2, false, '400 mg')]);
  return withOccurrences(withRows, 'vis-kopi', [{ linkId: 'vis-kopi', answer: [{ valueBoolean: true }] }]);
}

async function recalculate(store: AppStore): Promise<void> {
  void store.dispatch(runCalculatorsAction());
  void store.dispatch(runEnableWhenAction());
  await vi.advanceTimersByTimeAsync(1000);
}

async function setVisKopi(store: AppStore, value: boolean): Promise<void> {
  store.dispatch(newBooleanValueAction({ itemPath: [{ linkId: 'vis-kopi' }], valueBoolean: value, item: visKopi }));
  await recalculate(store);
}

async function calculatedStore(): Promise<AppStore> {
  const q = questionnaire();
  const store = configureStore({ reducer: rootReducer, preloadedState: stateOf(q, startResponse(q)) });
  await recalculate(store);
  return store;
}

const responseOf = (store: AppStore): QuestionnaireResponseItem[] | undefined => store.getState().refero.form.FormData.Content?.item;
const kopiRows = (store: AppStore): QuestionnaireResponseItem[] => occurrencesOf(responseOf(store), 'kopi');
const rowStrings = (store: AppStore, linkId: string): (string | undefined)[][] =>
  kopiRows(store).map(row => answersOf(row.item, linkId).map(a => a.valueString));
const sum = (store: AppStore): (number | undefined)[] => answersOf(responseOf(store), 'sum').map(a => a.valueDecimal);
const hasValue = (row: QuestionnaireResponseItem): boolean =>
  [...(row.item ?? []), ...(row.answer ?? []).flatMap(a => a.item ?? [])].some(
    item =>
      (item.answer ?? []).some(a => Object.entries(a).some(([key, value]) => key.startsWith('value') && value !== false)) || hasValue(item)
  );

describe('PDR-REFERO-001 K21: a repetition context follows enableWhen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('K21 (PDR-REFERO-001): calculated with vis-kopi true, kopi has the two rows, kopi.dose only in the Paracet row, and sum is 3', async () => {
    const store = await calculatedStore();

    expect(rowStrings(store, 'kopi.navn')).toEqual([['Paracet'], ['Ibux']]);
    expect(rowStrings(store, 'kopi.dose')).toEqual([['1 g'], []]);
    expect(sum(store)).toEqual([3]);
  });

  it('K21 (PDR-REFERO-001): when vis-kopi turns false, kopi has one occurrence without answers and sum has no answer', async () => {
    const store = await calculatedStore();

    await setVisKopi(store, false);

    expect(kopiRows(store)).toHaveLength(1);
    expect(hasValue(kopiRows(store)[0])).toBe(false);
    expect(sum(store)).toEqual([]);
  });

  it('K21 (PDR-REFERO-001): when vis-kopi turns true again, the rows come back with their values from medisin', async () => {
    const store = await calculatedStore();

    await setVisKopi(store, false);
    await setVisKopi(store, true);

    expect(rowStrings(store, 'kopi.navn')).toEqual([['Paracet'], ['Ibux']]);
    expect(rowStrings(store, 'kopi.dose')).toEqual([['1 g'], []]);
    expect(sum(store)).toEqual([3]);
  });
});
