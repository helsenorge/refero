import type { Questionnaire, QuestionnaireItemEnableWhen, QuestionnaireResponseItem } from 'fhir/r4';

import { QuestionnaireItemEnableBehaviorCodes } from '@/types/fhirEnums';
import {
  enableWhenMatchesAnswer,
  getQuestionnaireDefinitionItem,
  getQuestionnaireResponseItemsWithLinkidInContext,
  isInGroupContext,
  type Path,
} from '@/util/refero-core';

// Kept free of React and the store, so code that builds a QuestionnaireResponse outside a component can use it.
export function isEnableWhenEnabled(
  enableWhen: QuestionnaireItemEnableWhen[],
  enableBehavior: string | undefined,
  path: Path[],
  responseItems: QuestionnaireResponseItem[] | undefined
): boolean {
  const enableMatches: boolean[] = [];
  enableWhen.forEach((enableWhen: QuestionnaireItemEnableWhen) => {
    const enableWhenQuestion = enableWhen.question;
    for (let i = 0; responseItems && i < responseItems.length; i++) {
      if (!isInGroupContext(path, responseItems[i], responseItems)) {
        continue;
      }
      for (const responseItem of getQuestionnaireResponseItemsWithLinkidInContext(enableWhenQuestion, responseItems[i], path)) {
        enableMatches.push(enableWhenMatchesAnswer(enableWhen, responseItem.answer));
      }
    }
  });
  return enableBehavior === QuestionnaireItemEnableBehaviorCodes.ALL
    ? enableMatches.every(x => x === true)
    : enableMatches.some(x => x === true);
}

export function isEnabledWithParents(
  questionnaire: Questionnaire,
  path: Path[],
  responseItems: QuestionnaireResponseItem[] | undefined
): boolean {
  return path.every((step, depth) => {
    const item = getQuestionnaireDefinitionItem(step.linkId, questionnaire.item);
    return !item?.enableWhen?.length || isEnableWhenEnabled(item.enableWhen, item.enableBehavior, path.slice(0, depth + 1), responseItems);
  });
}
