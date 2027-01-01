import { useEffect, useMemo, useState } from 'react';
import { Select } from '../../components/Select';
import { loadCountries, type Countries } from '../../lib/publicHolidays';
import './public-holidays.css';

/** The list of countries, when it is there. */
export function useCountries(tries = 0) {
  const [all, setAll] = useState<Countries | null>(null);
  useEffect(() => { let on = true; void loadCountries().then((i) => on && setAll(i), () => {}); return () => { on = false; }; }, [tries]);
  return all;
}

/** The country, and its region when its regions have different days. In the list of public holidays and in Settings. */
export function PublicCountry({ country, region, tries, onChange }: { country: string; region: string; tries?: number; onChange: (country: string, region: string) => void }) {
  const all = useCountries(tries), regions = all?.countries[country]?.r;
  const countries = useMemo(() => Object.entries(all?.countries ?? {}).map(([v, c]) => ({ v, label: c.n })).sort((a, b) => a.label.localeCompare(b.label, 'en')), [all]);
  return (
    <span className="pubh-place">
      <Select label="Country" value={country} options={countries} search disabled={!all} placeholder={all ? 'Choose a country' : 'One moment…'} onChange={(v) => v !== country && onChange(v, '')} />
      {regions && <Select label="Region" value={region || '-'} search={Object.keys(regions).length > 7} onChange={(v) => onChange(country, v === '-' ? '' : v)}
        options={[{ v: '-', label: 'The whole country' }, ...Object.entries(regions).map(([v, label]) => ({ v, label })).sort((a, b) => a.label.localeCompare(b.label, 'en'))]} />}
    </span>
  );
}
