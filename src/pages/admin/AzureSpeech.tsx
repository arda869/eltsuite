import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { NSelect } from '../../components/Select';
import { AREA_IDS, PROVEN_AREAS } from '../../../functions/pronunciation/areas.js';

// The parts of Super Admin → AI keys that only Microsoft Azure Speech has: the region its key belongs to, and what
// the key does now (functions/pronunciation/service.js reads both on every request).

// Microsoft's regions for Azure Speech, looked up on 31 December 2026:
// https://learn.microsoft.com/en-us/azure/ai-services/speech-service/regions. A new one can be typed.
const REGIONS: [string, string][] = [
  ['uksouth', 'UK South'], ['ukwest', 'UK West'], ['northeurope', 'North Europe'], ['westeurope', 'West Europe'], ['francecentral', 'France Central'],
  ['germanywestcentral', 'Germany West Central'], ['italynorth', 'Italy North'], ['norwayeast', 'Norway East'], ['swedencentral', 'Sweden Central'],
  ['switzerlandnorth', 'Switzerland North'], ['switzerlandwest', 'Switzerland West'], ['qatarcentral', 'Qatar Central'], ['uaenorth', 'UAE North'],
  ['southafricanorth', 'South Africa North'], ['centralindia', 'Central India'], ['eastasia', 'East Asia'], ['southeastasia', 'Southeast Asia'],
  ['japaneast', 'Japan East'], ['japanwest', 'Japan West'], ['koreacentral', 'Korea Central'], ['australiaeast', 'Australia East'],
  ['canadacentral', 'Canada Central'], ['canadaeast', 'Canada East'], ['brazilsouth', 'Brazil South'], ['centralus', 'Central US'], ['eastus', 'East US'],
  ['eastus2', 'East US 2'], ['northcentralus', 'North Central US'], ['southcentralus', 'South Central US'], ['westcentralus', 'West Central US'],
  ['westus', 'West US'], ['westus2', 'West US 2'], ['westus3', 'West US 3'],
];
export const regionLabel = (id?: string | null) => REGIONS.find(([v]) => v === id)?.[1] ?? id ?? '';
const OTHER = 'other';

export function SpeechRegion({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled: boolean }) {
  const listed = REGIONS.some(([v]) => v === value);
  const [typing, setTyping] = useState(!!value && !listed);
  return <div className="routing-region">
    <label htmlFor="routing-region-azureSpeech">Region</label>
    <NSelect id="routing-region-azureSpeech" aria-label="Region of your Speech resource" value={typing ? OTHER : value} disabled={disabled} onChange={(e) => { const other = e.target.value === OTHER; setTyping(other); onChange(other ? '' : e.target.value); }}>
      <option value="" disabled>Choose the region</option>
      {REGIONS.map(([v, name]) => <option key={v} value={v}>{`${name} (${v})`}</option>)}
      <option value={OTHER}>Another region</option>
    </NSelect>
    {typing && <input aria-label="Region name from the Azure portal" value={value} placeholder="Such as uksouth" autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={disabled} onChange={(e) => onChange(e.target.value)} />}
  </div>;
}

export const SpeechKeyHelp = () => <p className="routing-key-help">In the <a href="https://portal.azure.com" target="_blank" rel="noreferrer">Azure portal</a>, open your Speech resource, then Keys and Endpoint. Copy one of the two keys and the region from there.</p>;

/** What the saved key does now, and what is still off. */
export function SpeechNow({ saved, working }: { saved: boolean; working: boolean }) {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => onSnapshot(doc(db, 'admin', 'pronunciation'), (s) => setOn(s.data()?.on === true), () => setOn(null)), []);
  if (!saved) return <p className="routing-provider-scope">Until you add a key, teachers listen to pronunciation recordings and write their own feedback.</p>;
  const proven = AREA_IDS.filter((id) => PROVEN_AREAS[id]).length;
  const apps = <Link className="routing-link" to="/admin?tab=apps">Open Apps</Link>;
  return <div className="routing-speech-now">
    {!working && <p>The key needs to pass its check before teachers can get suggestions.</p>}
    {on === false && <p><strong>Suggested feedback is switched off.</strong> No recordings are sent to Microsoft. To start, turn on “Suggest feedback on recordings” in Apps, under Pronunciation feedback. {apps}</p>}
    {on && <p><strong>Suggested feedback is switched on.</strong> A recording is sent to Microsoft only when a teacher asks for a suggestion. The switch is in Apps, under Pronunciation feedback. {apps}</p>}
    {proven < AREA_IDS.length && <p>{proven ? `${proven} of ${AREA_IDS.length} pronunciation areas have` : 'No pronunciation area has'} passed our accuracy test{proven ? '. Suggestions about the others say' : ' yet. Every suggestion about a mistake says'} “Not sure. Please listen.” and stays with the teacher until they decide to keep it.</p>}
  </div>;
}
