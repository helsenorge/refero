import { renderRefero, screen, waitFor, within } from '@test/test-utils.tsx';

import type { Questionnaire, QuestionnaireItem } from 'fhir/r4';

import { getResources } from '../../../../../preview/resources/referoResources';

// The gtable view: each cell has its column header as label (shown when the table becomes label/value pairs on small
// screens), and an old gtable whose columns copy from the whole response is read-only, even where a copy column
// lacks readOnly, since what the person typed would be overwritten by the next calculation.

const resources = getResources('');
const gtable = {
  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
  valueCodeableConcept: { coding: [{ system: 'http://hl7.org/fhir/ValueSet/questionnaire-item-control', code: 'gtable' }] },
};
const copyOf = (linkId: string): QuestionnaireItem['extension'] => [
  {
    url: 'http://hl7.org/fhir/StructureDefinition/cqf-expression',
    valueString: `QuestionnaireResponse.descendants().where(linkId='${linkId}').answer.value`,
  },
];

const render = async (q: Questionnaire): Promise<void> => {
  await waitFor(async () => await renderRefero({ questionnaire: q, props: { resources } }));
};

describe('gtable view', () => {
  it('gives each cell its column header as label', async () => {
    await render({
      resourceType: 'Questionnaire',
      status: 'draft',
      item: [
        {
          linkId: 'tabell',
          text: 'Tabell',
          type: 'group',
          repeats: true,
          extension: [gtable],
          item: [
            { linkId: 'tabell.navn', text: 'Navn', type: 'string' },
            { linkId: 'tabell.alder', text: 'Alder', type: 'integer' },
          ],
        },
      ],
    });
    const table = await screen.findByRole('table');
    const cells = within(table).getAllByRole('cell');
    expect(cells.map(cell => cell.getAttribute('data-label'))).toEqual(expect.arrayContaining(['Navn', 'Alder']));
  });

  it('keeps an old gtable read-only when a copy column lacks readOnly', async () => {
    await render({
      resourceType: 'Questionnaire',
      status: 'draft',
      item: [
        { linkId: 'navn', text: 'Navn', type: 'string' },
        {
          linkId: 'gammel',
          text: 'Gammel tabell',
          type: 'group',
          extension: [gtable],
          item: [{ linkId: 'gammel.navn', text: 'Navn i tabellen', type: 'string', extension: copyOf('navn') }],
        },
      ],
    });
    const table = await screen.findByRole('table');
    expect(within(table).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('keeps a table the person fills in editable when one of its columns copies', async () => {
    await render({
      resourceType: 'Questionnaire',
      status: 'draft',
      item: [
        { linkId: 'navn', text: 'Navn', type: 'string' },
        {
          linkId: 'tabell',
          text: 'Tabell',
          type: 'group',
          repeats: true,
          extension: [gtable],
          item: [
            { linkId: 'tabell.kopi', text: 'Navn fra over', type: 'string', readOnly: true, extension: copyOf('navn') },
            { linkId: 'tabell.merknad', text: 'Merknad', type: 'string' },
          ],
        },
      ],
    });
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('textbox')).toBeInTheDocument();
  });
});
