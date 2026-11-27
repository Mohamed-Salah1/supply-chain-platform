import { createContext, useContext, useEffect } from 'react';
export const RowsContext = createContext(() => {});
/** Pages call this to show "N order items match" in the filter bar. */
export const useReportRows = (n) => { const set = useContext(RowsContext); useEffect(() => { if (n != null) set(n); }, [n, set]); };
