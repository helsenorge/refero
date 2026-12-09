import { renderRefero, screen, userEvent, waitFor } from '@test/test-utils.tsx';

import type { Questionnaire } from 'fhir/r4';

import { Extensions } from '@/constants/extensions';

const doubleOfA = [
  {
    url: Extensions.SDC_CALCULATED_EXPRESSION_URL,
    valueExpression: { language: 'text/fhirpath', expression: "%resource.descendants().where(linkId='a').answer.value * 2" },
  },
];

const questionnaire: Questionnaire = {
  resourceType: 'Questionnaire',
  status: 'active',
  item: [
    { linkId: 'a', type: 'integer', text: 'Tall A' },
    { linkId: 'fri', type: 'integer', text: 'Fritt felt', extension: doubleOfA },
    { linkId: 'laast', type: 'integer', text: 'Låst felt', readOnly: true, extension: doubleOfA },
  ],
};

async function typeInA(value: string, lockedShows: string): Promise<void> {
  await userEvent.clear(screen.getByLabelText(/Tall A/));
  await userEvent.type(screen.getByLabelText(/Tall A/), value);
  await waitFor(() => expect(screen.getByTestId('item_laast-readonly')).toHaveTextContent(lockedShows), { timeout: 3000 });
}

describe('SDC calculatedExpression on an item the person fills in', () => {
  it('is not calculated, and keeps what the person types when the source changes', async () => {
    await renderRefero({ questionnaire });
    const fri = await screen.findByLabelText(/Fritt felt/);

    await typeInA('3', '6');
    expect(fri).toHaveValue(null);

    await userEvent.type(fri, '10');
    await typeInA('4', '8');
    expect(fri).toHaveValue(10);
  });
});
