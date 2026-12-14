import { createContext } from 'react';

import type { RenderContext } from '@/util/renderContext';

export const PluginRenderContext = createContext<RenderContext | undefined>(undefined);
