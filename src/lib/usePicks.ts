import { useEffect, useRef } from 'react';
import { picksLeft } from './tagPicks';

/** Follows a box where people can be tagged by name. `goes`: its words aren't kept when it closes. */
export function usePicks(value: string, goes = false) {
  const was = useRef(value);
  useEffect(() => { picksLeft(was.current, value); was.current = value; }, [value]);
  useEffect(() => () => { if (goes) picksLeft(was.current, ''); }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
