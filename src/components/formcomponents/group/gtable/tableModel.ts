import type { QuestionnaireItem, QuestionnaireResponseItem, QuestionnaireResponseItemAnswer } from 'fhir/r4';

import { SortDirection } from '@helsenorge/designsystem-react/components/Table';

import { compareMixed } from './sorting';

import ItemType from '@/constants/itemType';
import { isHiddenItem } from '@/util';
import { isEnableWhenEnabled } from '@/util/isEnableWhenEnabled';
import { createPathForItem, getResponseItemsWithLinkId, type Path } from '@/util/refero-core';

function descendantLinkIds(item: QuestionnaireItem): Set<string> {
  const ids = new Set<string>();
  (function walk(items?: QuestionnaireItem[]): void {
    for (const child of items ?? []) {
      ids.add(child.linkId);
      walk(child.item);
    }
  })(item.item);
  return ids;
}

export function getVisibleColumns(
  group: QuestionnaireItem,
  firstOccurrencePath: Path[],
  responseItems: QuestionnaireResponseItem[] | undefined
): string[] {
  const inGroup = descendantLinkIds(group);
  return (group.item ?? [])
    .filter(question => question.type !== ItemType.DISPLAY && !isHiddenItem(question))
    .filter(question => {
      if (!question.enableWhen?.length || question.enableWhen.some(condition => inGroup.has(condition.question))) return true;
      const path = createPathForItem(firstOccurrencePath, question, 0);
      return isEnableWhenEnabled(question.enableWhen, question.enableBehavior, path, responseItems);
    })
    .map(question => question.linkId);
}

export function getColumnHeader(question: QuestionnaireItem | undefined, linkId: string): string {
  return question?.text ?? linkId;
}

function toSortValue(answer: QuestionnaireResponseItemAnswer): string | undefined {
  if (answer.valueString != null) return answer.valueString;
  if (answer.valueDate != null) return answer.valueDate;
  if (answer.valueDateTime != null) return answer.valueDateTime;
  if (answer.valueTime != null) return answer.valueTime;
  if (answer.valueInteger != null) return String(answer.valueInteger);
  if (answer.valueDecimal != null) return String(answer.valueDecimal);
  if (answer.valueQuantity?.value != null) return String(answer.valueQuantity.value);
  if (answer.valueCoding) return answer.valueCoding.display ?? answer.valueCoding.code;
  if (answer.valueBoolean != null) return answer.valueBoolean ? '1' : '0';
  return undefined;
}

export function getSortValues(occurrences: QuestionnaireResponseItem[], linkId: string): string[] {
  return occurrences.map(occurrence => {
    const answers = getResponseItemsWithLinkId(linkId, occurrence.item).flatMap(item => item.answer ?? []);
    return answers.map(toSortValue).find(value => value !== undefined && value !== '') ?? '';
  });
}

export function getSortedOrder(values: string[], direction: SortDirection = SortDirection.asc): number[] {
  return values
    .map((_, index) => index)
    .sort((a, b) => {
      const cmp = compareMixed(values[a].trim(), values[b].trim());
      return (direction === SortDirection.asc ? cmp : -cmp) || a - b;
    });
}
