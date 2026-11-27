import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
export function useAdminData(path, deps = []) {
  const [s, setS] = useState({ loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    api(path).then((d) => live && setS({ loading: false, data: d })).catch((e) => live && setS({ loading: false, error: e.message }));
    return () => { live = false; };
  }, [path, tick, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...s, reload: () => setTick((x) => x + 1) };
}
