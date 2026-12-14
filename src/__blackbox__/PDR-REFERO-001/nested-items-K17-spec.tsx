import '@/util/__tests__/defineFetch';
import { renderReferoWithStore, screen, userEvent } from '@test/test-utils.tsx';

import type { GlobalState } from '@/reducers';
import type { Questionnaire, QuestionnaireResponse, QuestionnaireResponseItem } from 'fhir/r4';

import {
  ALL_MEDISIN,
  MEDICINE_DATA,
  ROW_DOSE,
  ROW_NAVN,
  calculateWithMedisin,
  medisinItem,
  newResponse,
  questionnaireOf,
  repetitionContext,
  sdcCalc,
  stateOf,
  withMedisin,
  withOccurrences,
} from './fixtures';

const q = (): Questionnaire =>
  questionnaireOf(medisinItem(), {
    linkId: 'alle-medisiner',
    type: 'string',
    text: 'Alle medisiner',
    repeats: true,
    readOnly: true,
    extension: [repetitionContext(ALL_MEDISIN), sdcCalc(ROW_NAVN)],
    item: [{ linkId: 'alle-medisiner.dose', type: 'string', text: 'Dose', readOnly: true, extension: [sdcCalc(ROW_DOSE)] }],
  });

describe('PDR-REFERO-001 K17: the nested items of a repeating question are shown with their own row', () => {
  it('K17 (PDR-REFERO-001): the doses are shown in row order, 1 g with Paracet and 400 mg with Ibux, each once', async () => {
    const questionnaire = q();
    const response = await calculateWithMedisin(questionnaire);
    await renderReferoWithStore({ questionnaire, initialState: stateOf(questionnaire, response) });

    const shown = screen.queryAllByText(/^(Paracet|Ibux|1 g|400 mg)$/).map(element => element.textContent);

    expect(shown).toEqual(['Paracet', '1 g', 'Ibux', '400 mg']);
  });

  it('K17 (PDR-REFERO-001): a stored response where one alle-medisiner item holds both answers, each with its dose, shows the doses in the order of the answers, each once', async () => {
    const questionnaire = q();
    const answer = (navn: string, dose: string): NonNullable<QuestionnaireResponseItem['answer']>[number] => ({
      valueString: navn,
      item: [{ linkId: 'alle-medisiner.dose', answer: [{ valueString: dose }] }],
    });
    const response = withOccurrences(withMedisin(newResponse(questionnaire), MEDICINE_DATA), 'alle-medisiner', [
      { linkId: 'alle-medisiner', answer: [answer('Paracet', '1 g'), answer('Ibux', '400 mg')] },
    ]);
    await renderReferoWithStore({ questionnaire, initialState: stateOf(questionnaire, response) });

    const shown = screen.queryAllByText(/^(Paracet, Ibux|1 g|400 mg)$/).map(element => element.textContent);

    expect(shown).toEqual(['Paracet, Ibux', '1 g', '400 mg']);
  });

  it('K17 (PDR-REFERO-001): editing the dose shown with Ibux to 500 mg writes it under Ibux, keeps 1 g under Paracet, and shows both doses in their own fields', async () => {
    const questionnaire = questionnaireOf({
      linkId: 'alle-medisiner',
      type: 'string',
      text: 'Alle medisiner',
      repeats: true,
      readOnly: true,
      item: [{ linkId: 'alle-medisiner.dose', type: 'string', text: 'Dose' }],
    });
    const answer = (navn: string, dose: string): NonNullable<QuestionnaireResponseItem['answer']>[number] => ({
      valueString: navn,
      item: [{ linkId: 'alle-medisiner.dose', answer: [{ valueString: dose }] }],
    });
    const response: QuestionnaireResponse = {
      resourceType: 'QuestionnaireResponse',
      status: 'in-progress',
      item: [{ linkId: 'alle-medisiner', answer: [answer('Paracet', '1 g'), answer('Ibux', '400 mg')] }],
    };
    const { store } = await renderReferoWithStore({ questionnaire, initialState: stateOf(questionnaire, response) });
    const doseFields = (): HTMLInputElement[] => screen.getAllByLabelText('Dose') as HTMLInputElement[];

    await userEvent.clear(doseFields()[1]);
    await userEvent.type(doseFields()[1], '500 mg');

    const stored = (store.getState() as GlobalState).refero.form.FormData.Content?.item?.[0]?.answer ?? [];
    expect(stored.map(a => [a.valueString, a.item?.[0]?.answer?.[0]?.valueString])).toEqual([
      ['Paracet', '1 g'],
      ['Ibux', '500 mg'],
    ]);
    expect(doseFields().map(field => field.value)).toEqual(['1 g', '500 mg']);
    expect(new Set(doseFields().map(field => field.id)).size).toBe(2);
  });
});
