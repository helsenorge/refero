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

import { newBooleanValueAction } from '@/actions/newValue';
import { runCalculatorsAction, runEnableWhenAction } from '@/actions/thunks';
import rootReducer, { type AppStore, type GlobalState } from '@/reducers';

const vis: QuestionnaireItem = { linkId: 'vis', type: 'boolean' };
const visTrue: QuestionnaireItem['enableWhen'] = [{ question: 'vis', operator: '=', answerBoolean: true }];
const fromRow = (linkId: string): Extension[] => [
  {
    url: 'http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression',
    valueExpression: { language: 'text/fhirpath', expression: `%row.descendants().where(linkId='${linkId}').answer.value` },
  },
];

function createStore(questionnaire: Questionnaire, response: QuestionnaireResponse): AppStore {
  const preloadedState = {
    refero: { form: { FormDefinition: { Content: questionnaire }, FormData: { Content: response }, Language: 'nb' } },
  } as unknown as GlobalState;
  return configureStore({ reducer: rootReducer, preloadedState });
}

async function turnOff(store: AppStore): Promise<void> {
  store.dispatch(newBooleanValueAction({ itemPath: [{ linkId: 'vis' }], valueBoolean: false, item: vis }));
  void store.dispatch(runCalculatorsAction());
  void store.dispatch(runEnableWhenAction());
  await vi.advanceTimersByTimeAsync(1000);
}

const answersOf = (store: AppStore, linkId: string): QuestionnaireResponseItemAnswer[] => {
  const found: QuestionnaireResponseItemAnswer[] = [];
  const visit = (items: QuestionnaireResponseItem[] | undefined): void => {
    for (const item of items ?? []) {
      if (item.linkId === linkId) found.push(...(item.answer ?? []));
      visit(item.item);
      (item.answer ?? []).forEach(answer => visit(answer.item));
    }
  };
  visit(store.getState().refero.form.FormData.Content?.item);
  return found;
};

afterEach(() => {
  vi.useRealTimers();
});

describe.each<[QuestionnaireItem['type'], QuestionnaireResponseItemAnswer]>([
  ['url', { valueUri: 'https://www.helsenorge.no' }],
  ['reference', { valueReference: { reference: 'Patient/1' } }],
])('A %s answer that enableWhen turns off', (type, value) => {
  it('is removed from an ordinary item', async () => {
    vi.useFakeTimers();
    const questionnaire: Questionnaire = {
      resourceType: 'Questionnaire',
      status: 'active',
      item: [vis, { linkId: 'svar', type, enableWhen: visTrue }],
    };
    const store = createStore(questionnaire, {
      resourceType: 'QuestionnaireResponse',
      status: 'in-progress',
      item: [
        { linkId: 'vis', answer: [{ valueBoolean: true }] },
        { linkId: 'svar', answer: [value] },
      ],
    });

    await turnOff(store);

    expect(answersOf(store, 'svar')).toEqual([]);
  });

  it('is removed from a group that it turns off in a row of a repetition context', async () => {
    vi.useFakeTimers();
    const questionnaire: Questionnaire = {
      resourceType: 'Questionnaire',
      status: 'active',
      item: [
        vis,
        { linkId: 'kilde', type: 'group', repeats: true, item: [{ linkId: 'kilde.svar', type }] },
        {
          linkId: 'kopi',
          type: 'group',
          repeats: true,
          readOnly: true,
          extension: [
            {
              url: 'http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context',
              valueExpression: { language: 'text/fhirpath', name: 'row', expression: "%resource.descendants().where(linkId='kilde')" },
            },
          ],
          item: [
            {
              linkId: 'kopi.gruppe',
              type: 'group',
              enableWhen: visTrue,
              item: [{ linkId: 'kopi.svar', type, readOnly: true, extension: fromRow('kilde.svar') }],
            },
          ],
        },
      ],
    };
    const store = createStore(questionnaire, {
      resourceType: 'QuestionnaireResponse',
      status: 'in-progress',
      item: [
        { linkId: 'vis', answer: [{ valueBoolean: true }] },
        { linkId: 'kilde', item: [{ linkId: 'kilde.svar', answer: [value] }] },
        { linkId: 'kopi', item: [{ linkId: 'kopi.gruppe', item: [{ linkId: 'kopi.svar', answer: [value] }] }] },
      ],
    });

    await turnOff(store);

    expect(answersOf(store, 'kopi.svar')).toEqual([]);
  });
});
