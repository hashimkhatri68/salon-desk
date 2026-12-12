import { createContext } from 'react';

/** True inside tab screens that already show the pinned ShopHeader (so Screen skips the top inset). */
export const PinnedHeaderContext = createContext(false);
