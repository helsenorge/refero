import type { Questionnaire, QuestionnaireItem, QuestionnaireResponse, QuestionnaireResponseItem } from 'fhir/r4';

import { setSkjemaDefinitionAction } from '@/actions/form';
import { runCalculatorsAction, runEnableWhenAction } from '@/actions/thunks';
import { store as createStore } from '@/reducers';

// A calculated question that enableWhen turns off has no answer, also when the condition sits on a group above it
// (FHIR R4: what is under a disabled group is disabled too). Before, only the question's own condition was checked,
// so the calculation wrote the value back after the enableWhen reset had removed it.

const VIS = [{ question: 'vis', operator: '=' as const, answerBoolean: true }];
const dobbelt = (extra: Partial<QuestionnaireItem> = {}): QuestionnaireItem => ({
  linkId: 'dobbelt',
  text: 'Dobbelt',
  type: 'integer',
  readOnly: true,
  extension: [
    {
      url: 'http://ehelse.no/fhir/StructureDefinition/sdf-calculatedExpression',
      valueString: "QuestionnaireResponse.descendants().where(linkId='tall').answer.value * 2",
    },
  ],
  ...extra,
});
const form = (calculated: QuestionnaireItem): Questionnaire => ({
  resourceType: 'Questionnaire',
  status: 'draft',
  item: [{ linkId: 'vis', text: 'Vis beregning?', type: 'boolean' }, { linkId: 'tall', text: 'Tall', type: 'integer' }, calculated],
});
const inGroup = (enableWhen?: QuestionnaireItem['enableWhen']): QuestionnaireItem => ({
  linkId: 'gruppe',
  text: 'Beregning',
  type: 'group',
  ...(enableWhen && { enableWhen }),
  item: [dobbelt()],
});

async function calculate(q: Questionnaire, items: QuestionnaireResponseItem[]): Promise<QuestionnaireResponse> {
  const store = createStore();
  store.dispatch(
    setSkjemaDefinitionAction({
      questionnaire: q,
      questionnaireResponse: { resourceType: 'QuestionnaireResponse', status: 'in-progress', item: items },
    })
  );
  for (let round = 0; round < 6; round++) {
    store.dispatch(runCalculatorsAction());
    store.dispatch(runEnableWhenAction());
    await vi.advanceTimersByTimeAsync(500);
  }
  return store.getState().refero.form.FormData.Content as QuestionnaireResponse;
}

const answersOf = (qr: QuestionnaireResponse, linkId: string): unknown[] => {
  const found: unknown[] = [];
  (function walk(items?: QuestionnaireResponseItem[]): void {
    for (const item of items ?? []) {
      if (item.linkId === linkId) found.push(item.answer?.[0]?.valueInteger ?? null);
      walk(item.item);
      item.answer?.forEach(answer => walk(answer.item));
    }
  })(qr.item);
  return found;
};

const base = (vis: boolean, calculated: QuestionnaireResponseItem): QuestionnaireResponseItem[] => [
  { linkId: 'vis', answer: [{ valueBoolean: vis }] },
  { linkId: 'tall', answer: [{ valueInteger: 5 }] },
  calculated,
];

describe('a calculated question under a group that enableWhen turns off', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] }));

  it('has no answer while the group is turned off', async () => {
    const qr = await calculate(form(inGroup(VIS)), base(false, { linkId: 'gruppe', item: [{ linkId: 'dobbelt' }] }));
    expect(answersOf(qr, 'dobbelt')).toEqual([null]);
  });

  it('is calculated when the group is turned on', async () => {
    const qr = await calculate(form(inGroup(VIS)), base(true, { linkId: 'gruppe', item: [{ linkId: 'dobbelt' }] }));
    expect(answersOf(qr, 'dobbelt')).toEqual([10]);
  });

  it('still has no answer when its own condition turns it off', async () => {
    const qr = await calculate(form(dobbelt({ enableWhen: VIS })), base(false, { linkId: 'dobbelt' }));
    expect(answersOf(qr, 'dobbelt')).toEqual([null]);
  });

  it('follows the condition per repetition of a repeating group above it', async () => {
    const q: Questionnaire = {
      resourceType: 'Questionnaire',
      status: 'draft',
      item: [
        { linkId: 'tall', text: 'Tall', type: 'integer' },
        {
          linkId: 'person',
          text: 'Person',
          type: 'group',
          repeats: true,
          item: [
            { linkId: 'person.vis', text: 'Vis beregning?', type: 'boolean' },
            {
              linkId: 'gruppe',
              text: 'Beregning',
              type: 'group',
              enableWhen: [{ question: 'person.vis', operator: '=', answerBoolean: true }],
              item: [dobbelt()],
            },
          ],
        },
      ],
    };
    const person = (vis: boolean): QuestionnaireResponseItem => ({
      linkId: 'person',
      item: [
        { linkId: 'person.vis', answer: [{ valueBoolean: vis }] },
        { linkId: 'gruppe', item: [{ linkId: 'dobbelt' }] },
      ],
    });
    const qr = await calculate(q, [{ linkId: 'tall', answer: [{ valueInteger: 5 }] }, person(true), person(false)]);
    expect(answersOf(qr, 'dobbelt')).toEqual([10, null]);
  });
});
