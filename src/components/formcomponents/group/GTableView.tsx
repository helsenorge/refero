import { useMemo, useState, type Dispatch } from 'react';

import { shallowEqual } from 'react-redux';

import {
  TableBody,
  Table as HnTable,
  SortDirection,
  simpleConfig,
  type BreakpointConfig,
} from '@helsenorge/designsystem-react/components/Table';

import commonStyles from '../common-styles.module.css';
import RenderRepeatButton from '../repeat/RenderRepeatButton';
import GroupHeader from './GroupHeader';
import { GTableHeader } from './gtable/GTableHeader';
import { getDefaultSortFromGTableItem } from './gtable/sorting';
import { getColumnHeader, getSortedOrder, getSortValues, getVisibleColumns } from './gtable/tableModel';

import styles from './gtable.module.css';

import GenerateQuestionnaireComponents, {
  type QuestionnaireComponentItemProps,
} from '@/components/createQuestionnaire/GenerateQuestionnaireComponents';
import ItemType from '@/constants/itemType';
import { useExternalRenderContext } from '@/context/externalRender/useExternalRender';
import { useAppSelector } from '@/reducers';
import { findQuestionnaireItem, getFlatMapResponseItemsForItemSelector, getResponseItemsSelector } from '@/reducers/selectors';
import { getAnyCopyExtension, isItemCopyTarget } from '@/util/extension';
import { shouldRenderDeleteButton, type Path } from '@/util/refero-core';
import { createTableRenderContext, isTableColumn } from '@/util/renderContext';
import { tableActionsText } from '@/util/tableTexts';

type Props = QuestionnaireComponentItemProps & {
  isHelpVisible: boolean;
  setIsHelpVisible: Dispatch<React.SetStateAction<boolean>>;
};

const NO_VALUES: string[] = [];

const SCREEN_LAYOUT: BreakpointConfig[] = [
  { breakpoint: 'xl', variant: 'horizontalscroll', fallbackVariant: 'horizontalscroll' },
  { breakpoint: 'sm', variant: 'block' },
];

const GTableView = ({ linkId, path, headerTag, pdf, renderContext, isHelpVisible, setIsHelpVisible }: Props): React.JSX.Element | null => {
  const item = useAppSelector(state => findQuestionnaireItem(state, linkId));
  const { resources } = useExternalRenderContext();
  const questions = item?.item?.filter(child => child.type !== ItemType.DISPLAY && child.type !== ItemType.GROUP) ?? [];
  const copiesColumns = questions.length > 0 && questions.every(question => !!getAnyCopyExtension(question));
  const editable = !!item && !isItemCopyTarget(item) && !copiesColumns && !item.readOnly && !renderContext.ReadOnly && !pdf;

  const parentPath = useMemo(() => (path ?? []).slice(0, -1), [path]);
  const firstOccurrencePath = useMemo<Path[]>(() => [...parentPath, { linkId, index: 0 }], [parentPath, linkId]);

  const columns = useAppSelector(
    state => (item ? getVisibleColumns(item, firstOccurrencePath, getResponseItemsSelector(state)) : NO_VALUES),
    shallowEqual
  );
  const rowCount = useAppSelector(state => getFlatMapResponseItemsForItemSelector(state, linkId, parentPath)?.length ?? 0);

  const columnHeaders = useMemo(
    () =>
      columns.map(columnLinkId => {
        const question = item?.item?.find(child => child.linkId === columnLinkId);
        return {
          linkId: columnLinkId,
          header: getColumnHeader(question, columnLinkId),
          sortable: question?.type !== ItemType.GROUP,
        };
      }),
    [item, columns]
  );
  const [defaultSort] = useState(() => (item && !editable ? getDefaultSortFromGTableItem(item, columnHeaders) : {}));
  const [sortKey, setSortKey] = useState<string | undefined>(defaultSort.sortKey);
  const [sortDir, setSortDir] = useState<SortDirection>(defaultSort.sortDir ?? SortDirection.asc);
  const sortColumn = !editable && sortKey && columns.includes(sortKey) ? sortKey : undefined;
  const sortValues = useAppSelector(
    state => (sortColumn ? getSortValues(getFlatMapResponseItemsForItemSelector(state, linkId, parentPath) ?? [], sortColumn) : NO_VALUES),
    shallowEqual
  );
  const order = useMemo(() => (sortColumn ? getSortedOrder(sortValues, sortDir) : undefined), [sortColumn, sortValues, sortDir]);

  const deletable = !!item && editable && rowCount > 0 && shouldRenderDeleteButton(item, rowCount - 1);

  const tableContext = useMemo(
    () => createTableRenderContext({ owner: linkId, columns, readOnly: !editable, order, deletable }),
    [linkId, columns, editable, order, deletable]
  );
  const items = useMemo(() => (item ? [item] : []), [item]);

  if (!item || columns.length === 0 || rowCount === 0) {
    return null;
  }

  const onSort = (columnLinkId: string): void => {
    if (sortKey === columnLinkId) {
      setSortDir(previous => (previous === SortDirection.asc ? SortDirection.desc : SortDirection.asc));
    } else {
      setSortKey(columnLinkId);
      setSortDir(SortDirection.asc);
    }
  };

  const tableName = item.text ?? item.linkId;
  const actionsHeader = deletable ? <span className={commonStyles.visuallyHidden}>{tableActionsText(resources)}</span> : undefined;
  const lastPath: Path[] = [...parentPath, { linkId, index: rowCount - 1 }];

  return (
    <>
      {!isTableColumn(renderContext, linkId) && (
        <GroupHeader
          headerTag={headerTag}
          isHelpVisible={isHelpVisible}
          setIsHelpVisible={setIsHelpVisible}
          item={item}
          resources={resources}
        />
      )}
      <HnTable
        className={`page_refero__table__gtable${editable ? ' page_refero__table__gtable--editable' : ''}`}
        testId="gtable"
        aria-label={tableName}
        breakpointConfig={pdf || editable ? simpleConfig : SCREEN_LAYOUT}
        scrollAriaLabel={tableName}
      >
        {editable ? (
          <GTableHeader columns={columnHeaders} trailingHeader={actionsHeader} />
        ) : (
          <GTableHeader columns={columnHeaders} activeSortKey={sortKey} sortDir={sortDir} onSort={onSort} />
        )}
        <TableBody className="page_refero__table__gtable__body">
          <GenerateQuestionnaireComponents items={items} path={parentPath} pdf={pdf} renderContext={tableContext} />
        </TableBody>
      </HnTable>
      <div className={styles.clearFloats} />
      {editable && <RenderRepeatButton item={item} index={rowCount - 1} path={lastPath} resources={resources} />}
      <br />
    </>
  );
};

export default GTableView;
