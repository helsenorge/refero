import { useMemo } from 'react';

import { type FieldValues, useFormContext } from 'react-hook-form';

import type { QuestionnaireComponentItemProps } from '@/components/createQuestionnaire/GenerateQuestionnaireComponents';
import type { PluginComponentProps } from '@/types/componentPlugin';

import RenderDeleteButton from '../repeat/RenderDeleteButton';
import RenderRepeatButton from '../repeat/RenderRepeatButton';
import { PluginErrorBoundary } from './PluginErrorBoundary';
import { PluginRenderContext } from './PluginRenderContext';

import { useExternalRenderContext } from '@/context/externalRender/useExternalRender';
import { useGetAnswer } from '@/hooks/useGetAnswer';
import useOnAnswerChange from '@/hooks/useOnAnswerChange';
import { useResetFormField } from '@/hooks/useResetFormField';
import { useAppDispatch, useAppSelector } from '@/reducers';
import { findQuestionnaireItem } from '@/reducers/selectors';
import { isReadOnly, getId } from '@/util/index';

export interface PluginComponentWrapperProps extends QuestionnaireComponentItemProps {
  /** The plugin component to render */
  PluginComponent: React.ComponentType<PluginComponentProps>;
}

/**
 * Wrapper component that handles common functionality for plugin components.
 *
 * Responsibilities:
 * 1. Fetches item from Redux state
 * 2. Gets answer via useGetAnswer hook
 * 3. Provides dispatch and onAnswerChange for value changes
 * 4. Provides form error state for validation
 * 5. Renders the plugin component with all necessary props
 * 6. Renders delete/repeat buttons
 * 7. Renders nested children
 *
 * Note: Plugins are responsible for their own UI including labels and error display.
 * Use ReferoLabel from refero exports if you want the standard label styling.
 */
export const PluginComponentWrapper = (props: PluginComponentWrapperProps): React.JSX.Element | null => {
  const { path, id, pdf, idWithLinkIdAndItemIndex, children, index, linkId, containedResources, PluginComponent } = props;

  // Get item from Redux
  const item = useAppSelector(state => findQuestionnaireItem(state, linkId));

  // Get external render context - same pattern as Integer, Choice, etc.
  const { promptLoginMessage, globalOnChange, resources, validateScriptInjection } = useExternalRenderContext();
  const onAnswerChange = useOnAnswerChange(globalOnChange);

  // Get form context for error state (plugins register their own fields for validation)
  const { formState, getFieldState } = useFormContext<FieldValues>();
  const fieldState = getFieldState(idWithLinkIdAndItemIndex, formState);
  const { error } = fieldState;

  // Get dispatch and answer
  const dispatch = useAppDispatch();
  const answer = useGetAnswer(linkId, path);

  // Reset form field when answer changes
  useResetFormField(idWithLinkIdAndItemIndex, answer);

  const readOnly = isReadOnly(item, props.renderContext);

  // Plugin props - provides everything plugins need to render and handle value changes
  // Note: children is excluded from memoization since JSX children are new objects every render.
  // Children are passed via JSX (<PluginComponent>{...}</PluginComponent>) instead.
  const pluginProps: PluginComponentProps = useMemo(
    () => ({
      item: item!,
      answer,
      dispatch,
      onAnswerChange,
      error,
      resources,
      pdf,
      readOnly,
      id: getId(id),
      idWithLinkIdAndItemIndex,
      path,
      index,
      promptLoginMessage,
      containedResources,
      validateScriptInjection: !!validateScriptInjection,
    }),
    [
      item,
      answer,
      dispatch,
      onAnswerChange,
      error,
      resources,
      pdf,
      readOnly,
      id,
      idWithLinkIdAndItemIndex,
      path,
      index,
      promptLoginMessage,
      containedResources,
      validateScriptInjection,
    ]
  );

  // Guard: item must exist
  if (!item) {
    return null;
  }

  // Render delete/repeat buttons to pass as children to plugin
  const repeatDeleteButtons = (
    <>
      <RenderDeleteButton item={item} path={path} index={index} className="page_refero__deletebutton--margin-top" />
      <RenderRepeatButton path={path} item={item} index={index} />
    </>
  );

  return (
    <div className="page_refero__component page_refero__component_plugin">
      <PluginErrorBoundary pluginName={PluginComponent.displayName || PluginComponent.name}>
        <PluginRenderContext.Provider value={props.renderContext}>
          <PluginComponent {...pluginProps}>
            {repeatDeleteButtons}
            {children && <div className="nested-fieldset nested-fieldset--full-height">{children}</div>}
          </PluginComponent>
        </PluginRenderContext.Provider>
      </PluginErrorBoundary>
    </div>
  );
};

export default PluginComponentWrapper;
