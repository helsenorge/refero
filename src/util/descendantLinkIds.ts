import type { QuestionnaireItem } from 'fhir/r4';

export function getDescendantLinkIds(item: QuestionnaireItem): Set<string> {
  const ids = new Set<string>();
  (function walk(items?: QuestionnaireItem[]): void {
    for (const child of items ?? []) {
      ids.add(child.linkId);
      walk(child.item);
    }
  })(item.item);
  return ids;
}
