import type { Resources } from './resources';

export const tableRowText = (resources?: Resources): string => resources?.tableRow ?? 'rad';

export const tableActionsText = (resources?: Resources): string => resources?.tableActions ?? 'Handlinger';
