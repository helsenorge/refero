import { renderRefero, screen, waitFor, within } from '@test/test-utils.tsx';

import type { Questionnaire, QuestionnaireItem } from 'fhir/r4';

import { getResources } from '../../../../../preview/resources/referoResources';
import commonStyles from '../../common-styles.module.css';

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

const render = async (q: Questionnaire, pdf = false): Promise<void> => {
  await waitFor(async () => await renderRefero({ questionnaire: q, props: { resources, pdf } }));
};

const wideTable = (readOnly: boolean): Questionnaire => ({
  resourceType: 'Questionnaire',
  status: 'draft',
  item: [
    {
      linkId: 'tabell',
      text: 'Tabell',
      type: 'group',
      repeats: true,
      readOnly,
      extension: [gtable],
      item: Array.from({ length: 11 }, (_, i) => ({ linkId: `tabell.k${i}`, text: `Kolonne ${i}`, type: 'string' as const })),
    },
  ],
});

describe('gtable view', () => {
  it('keeps the help button of an editable cell visible, and only the label text for screen readers', async () => {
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
            {
              linkId: 'tabell.navn',
              text: 'Navn',
              type: 'string',
              item: [
                {
                  linkId: 'tabell.navn.hjelp',
                  text: 'Hjelpetekst',
                  type: 'text',
                  extension: [
                    {
                      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
                      valueCodeableConcept: {
                        coding: [{ system: 'http://hl7.org/fhir/ValueSet/questionnaire-item-control', code: 'help' }],
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    const table = await screen.findByRole('table');
    const textbox = within(table).getByRole('textbox', { name: 'Navn, rad 1' });
    const cell = textbox.closest('td')!;
    const helpButton = within(cell).getByRole('button');

    expect(helpButton.closest(`.${commonStyles.visuallyHidden}`)).toBeNull();
    expect(within(cell).getByText('Navn').closest(`.${commonStyles.visuallyHidden}`)).not.toBeNull();
  });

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

  describe('on a 1280 px wide screen without touch', () => {
    const matchMedia = window.matchMedia;
    const ontouchstart = Object.getOwnPropertyDescriptor(window, 'ontouchstart');
    beforeEach(() => {
      Reflect.deleteProperty(window, 'ontouchstart');
      window.matchMedia = (query: string): MediaQueryList =>
        ({
          matches: Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0) <= 1280,
          media: query,
          onchange: null,
          addListener: () => undefined,
          removeListener: () => undefined,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          dispatchEvent: () => false,
        }) as MediaQueryList;
    });
    afterEach(() => {
      window.matchMedia = matchMedia;
      if (ontouchstart) Object.defineProperty(window, 'ontouchstart', ontouchstart);
    });

    it('scrolls a wide read-only gtable sideways inside a region named after the table instead of growing past the form', async () => {
      await render(wideTable(true));
      const table = await screen.findByRole('table');
      const region = screen.getByRole('region', { name: 'Tabell' });
      expect(region).toContainElement(table);
    });

    it('does not put a gtable the person fills in in a scroll region, since it would cut off a dropdown list under the last row', async () => {
      await render(wideTable(false));
      await screen.findByRole('table');
      expect(screen.queryByRole('region', { name: 'Tabell' })).not.toBeInTheDocument();
    });

    it('does not put the gtable in a scroll region in PDF view, since a scroll region cannot be scrolled on paper', async () => {
      await render(wideTable(true), true);
      await screen.findByRole('table');
      expect(screen.queryByRole('region', { name: 'Tabell' })).not.toBeInTheDocument();
    });
  });
});
