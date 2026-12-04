import { renderRefero, renderReferoWithStore, screen, userEvent } from '@test/test-utils.tsx';

import type { GlobalState } from '@/reducers';
import type { Questionnaire, QuestionnaireResponse } from 'fhir/r4';

import { getResources } from '../../../preview/resources/referoResources';

const questionnaire: Questionnaire = {
  resourceType: 'Questionnaire',
  status: 'active',
  item: [
    {
      linkId: 'medisin',
      text: 'Medisin',
      type: 'string',
      repeats: true,
      readOnly: true,
      item: [{ linkId: 'medisin.dose', text: 'Dose', type: 'string', readOnly: true }],
    },
  ],
};

const oneItemWithTwoAnswers: QuestionnaireResponse = {
  resourceType: 'QuestionnaireResponse',
  status: 'in-progress',
  item: [
    {
      linkId: 'medisin',
      answer: [
        { valueString: 'Paracet', item: [{ linkId: 'medisin.dose', answer: [{ valueString: '1 g' }] }] },
        { valueString: 'Ibux', item: [{ linkId: 'medisin.dose', answer: [{ valueString: '400 mg' }] }] },
      ],
    },
  ],
};

const oneItemPerAnswer: QuestionnaireResponse = {
  resourceType: 'QuestionnaireResponse',
  status: 'in-progress',
  item: [
    { linkId: 'medisin', answer: [{ valueString: 'Paracet', item: [{ linkId: 'medisin.dose', answer: [{ valueString: '1 g' }] }] }] },
    { linkId: 'medisin', answer: [{ valueString: 'Ibux', item: [{ linkId: 'medisin.dose', answer: [{ valueString: '400 mg' }] }] }] },
  ],
};

const shownDoses = (): string[] => screen.queryAllByText(/^(1 g|400 mg)$/).map(element => element.textContent ?? '');

const editableDose: Questionnaire = {
  ...questionnaire,
  item: [{ ...questionnaire.item![0], item: [{ linkId: 'medisin.dose', text: 'Dose', type: 'string' }] }],
};

const dosesInResponse = (state: GlobalState, shape: 'answers' | 'items'): (string | undefined)[] => {
  const items = state.refero.form.FormData.Content?.item ?? [];
  const answers = shape === 'answers' ? (items[0]?.answer ?? []) : items.flatMap(item => item.answer ?? []);
  return answers.map(answer => answer.item?.[0]?.answer?.[0]?.valueString);
};

describe.each([
  ['answers', oneItemWithTwoAnswers],
  ['items', oneItemPerAnswer],
] as const)('editing a nested item, one per %s', (shape, questionnaireResponse) => {
  it('writes to the nested item of the answer it belongs to', async () => {
    const { store } = await renderReferoWithStore({
      questionnaire: editableDose,
      initialState: {
        refero: {
          form: {
            FormDefinition: { Content: editableDose },
            FormData: { Content: structuredClone(questionnaireResponse) },
            Language: 'nb',
          },
        },
      } as GlobalState,
    });
    const fields = (): HTMLInputElement[] => screen.getAllByRole('textbox') as HTMLInputElement[];
    expect(fields().map(field => field.value)).toEqual(['1 g', '400 mg']);

    await userEvent.clear(fields()[1]);
    await userEvent.type(fields()[1], '500 mg');

    expect(dosesInResponse(store.getState() as GlobalState, shape)).toEqual(['1 g', '500 mg']);
    expect(fields().map(field => field.value)).toEqual(['1 g', '500 mg']);
    expect(new Set(fields().map(field => field.id)).size).toBe(2);
  });
});

describe.each([
  ['one item with two answers (FHIR R4)', oneItemWithTwoAnswers],
  ['one item per answer', oneItemPerAnswer],
])('nested items of a question with %s', (_name, questionnaireResponse) => {
  it.each([true, false])('show each answer its own nested item, pdf=%s', async pdf => {
    await renderRefero({ questionnaire, props: { resources: getResources(''), pdf, questionnaireResponse } });

    expect(shownDoses()).toEqual(['1 g', '400 mg']);
  });
});
