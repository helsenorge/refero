import { renderRefero, screen, waitFor } from '@test/test-utils.tsx';

import type { Questionnaire, QuestionnaireItem } from 'fhir/r4';

import { getResources } from '../../../../preview/resources/referoResources.ts';

const resources = getResources('');

const helpItem: QuestionnaireItem = {
  linkId: 'string-help',
  type: 'text',
  text: 'Hjelpetekst',
  extension: [
    {
      url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
      valueCodeableConcept: { coding: [{ system: 'http://hl7.org/fhir/ValueSet/questionnaire-item-control', code: 'help' }] },
    },
  ],
};

const questionnaire = (item: QuestionnaireItem): Questionnaire => ({ resourceType: 'Questionnaire', status: 'active', item: [item] });

// The wrapper next to the label has a fixed height so the help button centers on the label text. On a narrow screen it wraps below the
// label, so an empty wrapper added its height and the gap as empty space between the label and the field.
const extraLabelWrapper = (): Element | null => document.querySelector('[class*="referoLabel_extraLabel_and_helpButton_wrapper"]');

describe('ReferoLabel extra label and help button wrapper', () => {
  it('is not rendered when the item has no help text and no extra label', async () => {
    await waitFor(
      async () => await renderRefero({ questionnaire: questionnaire({ linkId: 'string', type: 'string', text: 'Uten hjelp' }), resources })
    );

    expect(screen.getByText('Uten hjelp')).toBeInTheDocument();
    expect(extraLabelWrapper()).not.toBeInTheDocument();
  });

  it('is rendered with the help button when the item has a help text', async () => {
    await waitFor(
      async () =>
        await renderRefero({
          questionnaire: questionnaire({ linkId: 'string', type: 'string', text: 'Med hjelp', item: [helpItem] }),
          resources,
        })
    );

    expect(extraLabelWrapper()).toBeInTheDocument();
    expect(extraLabelWrapper()?.querySelector('button')).toBeInTheDocument();
  });
});
