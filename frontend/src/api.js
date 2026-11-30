import { useCallback, useEffect, useState } from 'react';

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Terjadi kesalahan.');
  return 'data' in json ? json.data : json;
}

export function useFetch(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    api(path).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
  }, [path]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload };
}

export function useAct(reload) {
  const [err, setErr] = useState('');
  const act = async (fn) => {
    setErr('');
    try {
      await fn();
      reload?.();
    } catch (e) {
      setErr(e.message);
    }
  };
  return [err, act];
}
