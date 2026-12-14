import { configureStore } from '@reduxjs/toolkit';
import { describe, it, expect, vi, afterEach } from 'vitest';

import type {
  Extension,
  Questionnaire,
  QuestionnaireItem,
  QuestionnaireResponse,
  QuestionnaireResponseItem,
  QuestionnaireResponseItemAnswer,
} from 'fhir/r4';

import { generateQuestionnaireResponse } from '@/actions/generateQuestionnaireResponse';
import { newBooleanValueAction } from '@/actions/newValue';
import { runCalculatorsAction, runEnableWhenAction } from '@/actions/thunks';
import rootReducer, { type AppStore, type GlobalState } from '@/reducers';

const repetitionContext: Extension = {
  url: 'http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context',
  valueExpression: { language: 'text/fhirpath', name: 'row', expression: "%resource.descendants().where(linkId='medisin')" },
};
const fromRow = (linkId: string): Extension[] => [
  {
    url: 'http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression',
    valueExpression: { language: 'text/fhirpath', expression: `%row.descendants().where(linkId='${linkId}').answer.value` },
  },
];
const isTrue = (question: string): QuestionnaireItem['enableWhen'] => [{ question, operator: '=', answerBoolean: true }];

const visKopi: QuestionnaireItem = { linkId: 'vis-kopi', type: 'boolean', text: 'Vis kopi' };
const visEkstra: QuestionnaireItem = { linkId: 'vis-ekstra', type: 'boolean', text: 'Vis ekstra' };
const medisin: QuestionnaireItem = {
  linkId: 'medisin',
  type: 'group',
  repeats: true,
  item: [
    { linkId: 'medisin.navn', type: 'string' },
    { linkId: 'medisin.vis-dose', type: 'boolean' },
    { linkId: 'medisin.dose', type: 'string' },
  ],
};
const kopi: QuestionnaireItem = {
  linkId: 'kopi',
  type: 'group',
  repeats: true,
  readOnly: true,
  extension: [repetitionContext],
  enableWhen: isTrue('vis-kopi'),
  item: [
    { linkId: 'kopi.navn', type: 'string', readOnly: true, extension: fromRow('medisin.navn') },
    { linkId: 'kopi.vis-dose', type: 'boolean', readOnly: true, extension: fromRow('medisin.vis-dose') },
    {
      linkId: 'kopi.detaljer',
      type: 'group',
      item: [
        {
          linkId: 'kopi.detaljer.dose',
          type: 'string',
          readOnly: true,
          extension: fromRow('medisin.dose'),
          enableWhen: isTrue('kopi.vis-dose'),
        },
      ],
    },
    {
      linkId: 'kopi.ekstra',
      type: 'group',
      enableWhen: isTrue('vis-ekstra'),
      item: [{ linkId: 'kopi.ekstra.navn', type: 'string', readOnly: true, extension: fromRow('medisin.navn') }],
    },
  ],
};
const questionnaire: Questionnaire = { resourceType: 'Questionnaire', status: 'active', item: [visKopi, visEkstra, medisin, kopi] };

const medisinRow = (navn: string, visDose: boolean, dose: string): QuestionnaireResponseItem => ({
  linkId: 'medisin',
  item: [
    { linkId: 'medisin.navn', answer: [{ valueString: navn }] },
    { linkId: 'medisin.vis-dose', answer: [{ valueBoolean: visDose }] },
    { linkId: 'medisin.dose', answer: [{ valueString: dose }] },
  ],
});

function startResponse(answers: { visKopi: boolean; visEkstra: boolean }): QuestionnaireResponse {
  const generated = generateQuestionnaireResponse(questionnaire);
  if (!generated) throw new Error('no response');
  const items = (generated.item ?? []).filter(item => item.linkId !== 'medisin' && item.linkId !== 'kopi');
  const answered = items.map(item => {
    if (item.linkId === 'vis-kopi') return { ...item, answer: [{ valueBoolean: answers.visKopi }] };
    if (item.linkId === 'vis-ekstra') return { ...item, answer: [{ valueBoolean: answers.visEkstra }] };
    return item;
  });
  return { ...generated, item: [...answered, medisinRow('Paracet', true, '1 g'), medisinRow('Ibux', false, '400 mg')] };
}

function createStore(response: QuestionnaireResponse): AppStore {
  const preloadedState = {
    refero: { form: { FormDefinition: { Content: questionnaire }, FormData: { Content: response }, Language: 'nb' } },
  } as unknown as GlobalState;
  return configureStore({ reducer: rootReducer, preloadedState });
}

async function settle(store: AppStore): Promise<void> {
  void store.dispatch(runCalculatorsAction());
  void store.dispatch(runEnableWhenAction());
  await vi.advanceTimersByTimeAsync(1000);
}

async function answer(store: AppStore, item: QuestionnaireItem, valueBoolean: boolean): Promise<void> {
  store.dispatch(newBooleanValueAction({ itemPath: [{ linkId: item.linkId }], valueBoolean, item }));
  await settle(store);
}

async function storeWith(answers: { visKopi: boolean; visEkstra: boolean }): Promise<AppStore> {
  vi.useFakeTimers();
  const store = createStore(startResponse(answers));
  await settle(store);
  return store;
}

const occurrences = (store: AppStore, linkId: string): QuestionnaireResponseItem[] => {
  const found: QuestionnaireResponseItem[] = [];
  const visit = (items: QuestionnaireResponseItem[] | undefined): void => {
    for (const item of items ?? []) {
      if (item.linkId === linkId) found.push(item);
      visit(item.item);
      (item.answer ?? []).forEach(a => visit(a.item));
    }
  };
  visit(store.getState().refero.form.FormData.Content?.item);
  return found;
};

const valuesIn = (item: QuestionnaireResponseItem, linkId: string): unknown[] => {
  const values: unknown[] = [];
  const visit = (items: QuestionnaireResponseItem[] | undefined): void => {
    for (const child of items ?? []) {
      if (child.linkId === linkId) {
        values.push(...(child.answer ?? []).map((a: QuestionnaireResponseItemAnswer) => a.valueString ?? a.valueBoolean));
      }
      visit(child.item);
      (child.answer ?? []).forEach(a => visit(a.item));
    }
  };
  visit(item.item);
  return values;
};

const hasAnyValue = (item: QuestionnaireResponseItem): boolean =>
  (item.answer ?? []).some(a => Object.entries(a).some(([key, value]) => key.startsWith('value') && value !== false)) ||
  [...(item.item ?? []), ...(item.answer ?? []).flatMap(a => a.item ?? [])].some(hasAnyValue);

afterEach(() => {
  vi.useRealTimers();
});

describe('A repetition context that its own enableWhen disables', () => {
  it('keeps one empty occurrence while disabled and gets its rows back when enabled again', async () => {
    const store = await storeWith({ visKopi: true, visEkstra: true });
    expect(occurrences(store, 'kopi').map(row => valuesIn(row, 'kopi.navn'))).toEqual([['Paracet'], ['Ibux']]);

    await answer(store, visKopi, false);
    const disabled = occurrences(store, 'kopi');
    expect(disabled).toHaveLength(1);
    expect(hasAnyValue(disabled[0])).toBe(false);

    await answer(store, visKopi, true);
    expect(occurrences(store, 'kopi').map(row => valuesIn(row, 'kopi.navn'))).toEqual([['Paracet'], ['Ibux']]);
  });

  it('has no rows with answers when the form starts with it disabled', async () => {
    const store = await storeWith({ visKopi: false, visEkstra: true });
    const disabled = occurrences(store, 'kopi');
    expect(disabled).toHaveLength(1);
    expect(hasAnyValue(disabled[0])).toBe(false);
  });
});

describe('A disabled item deeper in a repetition', () => {
  it('loses its answer in the rows where its enableWhen is false and keeps it where it is true', async () => {
    const store = await storeWith({ visKopi: true, visEkstra: true });
    expect(occurrences(store, 'kopi').map(row => valuesIn(row, 'kopi.detaljer.dose'))).toEqual([['1 g'], []]);
  });

  it('a disabled child group loses the answers of its items in every row', async () => {
    const store = await storeWith({ visKopi: true, visEkstra: true });
    expect(occurrences(store, 'kopi').map(row => valuesIn(row, 'kopi.ekstra.navn'))).toEqual([['Paracet'], ['Ibux']]);

    await answer(store, visEkstra, false);
    expect(occurrences(store, 'kopi').map(row => valuesIn(row, 'kopi.ekstra.navn'))).toEqual([[], []]);
    expect(occurrences(store, 'kopi').map(row => valuesIn(row, 'kopi.navn'))).toEqual([['Paracet'], ['Ibux']]);
  });
});
