import '@/util/__tests__/defineFetch';
import { renderReferoWithStore, screen } from '@test/test-utils.tsx';

import type { Questionnaire } from 'fhir/r4';

import {
  ALL_MEDISIN,
  ROW_NAVN,
  calculateWithMedisin,
  medisinItem,
  questionnaireOf,
  repetitionContext,
  sdcCalc,
  stateOf,
} from '@/__blackbox__/PDR-REFERO-001/fixtures';

const testIdsOf = (pattern: RegExp): string[] => screen.queryAllByTestId(pattern).map(element => element.getAttribute('data-testid') ?? '');

describe('A repeating question with a repetition context', () => {
  const questionnaire = (): Questionnaire =>
    questionnaireOf(medisinItem(), {
      linkId: 'alle',
      type: 'string',
      text: 'Alle',
      repeats: true,
      readOnly: true,
      extension: [repetitionContext(ALL_MEDISIN), sdcCalc(ROW_NAVN)],
    });

  it('has no add button and no delete button on its items, while the source keeps its buttons', async () => {
    const q = questionnaire();
    const response = await calculateWithMedisin(q);
    await renderReferoWithStore({ questionnaire: q, initialState: stateOf(q, response) });

    expect(screen.getByText('Paracet')).toBeInTheDocument();
    expect(screen.getByText('Ibux')).toBeInTheDocument();
    expect(testIdsOf(/-repeat-button$/)).toEqual(['medisin-repeat-button']);
    expect(testIdsOf(/-delete-button$/).filter(id => !id.startsWith('medisin-'))).toEqual([]);
  });
});
