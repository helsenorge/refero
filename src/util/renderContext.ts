import { RenderContextType } from '../constants/renderContextType';

export class RenderContext {
  public RenderContextType: RenderContextType;
  public Columns: string[];
  public Owner: string;
  public ReadOnly: boolean;
  public Order?: number[];
  public Deletable?: boolean;
  public Row?: number;
  public Column?: string;

  constructor(
    renderContextType: RenderContextType = RenderContextType.None,
    owner: string = '',
    columns: string[] = [],
    readOnly: boolean = false
  ) {
    this.RenderContextType = renderContextType;
    this.Owner = owner;
    this.Columns = columns;
    this.ReadOnly = readOnly;
  }
}

export const createTableRenderContext = ({
  owner,
  columns,
  readOnly,
  order,
  deletable,
}: {
  owner: string;
  columns: string[];
  readOnly: boolean;
  order?: number[];
  deletable?: boolean;
}): RenderContext => {
  const context = new RenderContext(RenderContextType.Table, owner, columns, readOnly);
  context.Order = order;
  context.Deletable = deletable;
  return context;
};

export const withTableRow = (readOnly: boolean, row: number): RenderContext => {
  const context = new RenderContext(RenderContextType.Table, '', [], readOnly);
  context.Row = row;
  return context;
};

export const withGroupCell = (row: RenderContext, column: string): RenderContext => {
  const context = new RenderContext(RenderContextType.None, '', [], row.ReadOnly);
  context.Column = column;
  return context;
};

export const isTableColumn = (renderContext: RenderContext | undefined, linkId: string | undefined): boolean =>
  !!linkId && renderContext?.Column === linkId;

export const isInTable = (renderContext?: RenderContext): boolean => renderContext?.RenderContextType === RenderContextType.Table;

export const isTableRowOf = (renderContext: RenderContext | undefined, linkId: string | undefined): boolean =>
  isInTable(renderContext) && !!linkId && renderContext?.Owner === linkId && renderContext.Row === undefined;
