import type { Dispatch } from 'react';

import type { QuestionnaireComponentItemProps } from '@/components/createQuestionnaire/GenerateQuestionnaireComponents';

import AnchorLink from '@helsenorge/designsystem-react/components/AnchorLink';

import RenderDeleteButton from '../repeat/RenderDeleteButton';
import RenderRepeatButton from '../repeat/RenderRepeatButton';
import GroupHeader from './GroupHeader';
import { getClassNames, getHeaderText } from './helpers';

import styles from './group.module.css';

import { useExternalRenderContext } from '@/context/externalRender/useExternalRender';
import { useAppSelector } from '@/reducers';
import { getFormDefinition } from '@/reducers/form';
import { findQuestionnaireItem } from '@/reducers/selectors';
import { getId } from '@/util';
import { isTableColumn } from '@/util/renderContext';

type DefaultGroup = QuestionnaireComponentItemProps & {
  isHelpVisible: boolean;
  setIsHelpVisible: Dispatch<React.SetStateAction<boolean>>;
};
const DefaultGroup = ({ isHelpVisible, setIsHelpVisible, children, ...rest }: DefaultGroup): React.JSX.Element => {
  const { headerTag, includeSkipLink, path, linkId, index, id, renderContext } = rest;
  const { onRenderMarkdown, resources } = useExternalRenderContext();
  const item = useAppSelector(state => findQuestionnaireItem(state, linkId));
  const formDefinition = useAppSelector(state => getFormDefinition(state));
  const questionnaire = formDefinition?.Content;

  return (
    <section id={getId(id)} data-sectionname={getHeaderText(item, questionnaire, resources, onRenderMarkdown)}>
      {item?.repeats && path.length > 1 && index > 0 && <div data-testid="group-seperator" className="page__refero__group__seperator" />}

      {!isTableColumn(renderContext, linkId) && (
        <GroupHeader
          headerTag={headerTag}
          isHelpVisible={isHelpVisible}
          setIsHelpVisible={setIsHelpVisible}
          item={item}
          resources={resources}
        />
      )}
      {includeSkipLink && path?.length === 1 && (
        <AnchorLink className={`${styles.page_refero__skiplink} page_refero__skiplink`} href="#navigator-button">
          {resources?.skipLinkText}
        </AnchorLink>
      )}
      <div id={`${getId(id)}-navanchor`} className={getClassNames(item)}>
        {children}
      </div>

      {!renderContext.ReadOnly && (
        <>
          <RenderDeleteButton item={item} path={path} index={index} className="page_refero__deletebutton--margin-top" />
          <RenderRepeatButton item={item} index={index} path={path} resources={resources} />
        </>
      )}
    </section>
  );
};
export default DefaultGroup;
