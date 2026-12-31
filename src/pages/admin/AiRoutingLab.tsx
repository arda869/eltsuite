import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../../lib/firebase';
import { Chevron } from '../../components/Chevron';
import { NSelect, Select } from '../../components/Select';
import { UiIcon } from '../../components/UiIcon';
import './ai-routing-lab.css';
import { PageHead } from './ui';
import { regionLabel, SpeechKeyHelp, SpeechNow, SpeechRegion } from './AzureSpeech';
import { ask } from '../../lib/ask';
import { usePhone } from '../../lib/useMedia';
import { PhoneSheet } from '../../components/phone';

type ProviderId = 'openai' | 'googleAIStudio' | 'runway' | 'deepseek' | 'elevenlabs' | 'anthropic' | 'azureSpeech';
type Credential = { region?: string | null; stored?: boolean; connected?: boolean; status?: string; checkedAt?: number | null };
type Model = { closesAt?: number | null; stopsUsingAt?: number | null; promisedUntil?: number | null; label?: string; slow?: boolean; provider?: string; family?: string; modality?: string; preview?: boolean; ready?: boolean; requiresCheck?: boolean; canCheck?: boolean; checkStatus?: 'verified' | 'unavailable' | 'not_checked'; requiredKey?: ProviderId; status?: string; checkedAt?: number | null; note?: string; message?: string; reasoningEfforts?: string[]; defaultReasoningEffort?: string | null; reasoningNote?: string };
type Action = { setAside?: string; id: string; label: string; detail: string; group: string; modality?: string; defaultModel: string; models: string[]; defaultReasoningEffort?: string; gated?: boolean; wholeLesson?: boolean; tasksOnlyOnSlow?: boolean };
type CloudConnection = { status: string; project?: string; region?: string; authentication?: string; checkedAt?: number | null; message?: string; models?: Record<string, { status: string; checkedAt?: number | null; message?: string }> };
type RoutingSettings = {
  groups: { id: string; label: string }[];
  actions: Action[];
  models: Record<string, Model>;
  routes: Record<string, string>;
  thinking?: Record<string, string | null>;
  version: number;
  updatedAt?: number | null;
  credentials: Partial<Record<ProviderId, Credential>>;
  nonRoutable?: { id: string; label: string; model: string; detail: string }[];
  googleCloud?: CloudConnection;
};
type SaveResult = Pick<RoutingSettings, 'routes' | 'thinking' | 'version' | 'updatedAt'>;
type ProviderError = { code?: string; details?: { credentialStatus?: string } };
type CheckResult = { kind: 'success' | 'error' | 'warning'; message: string; at: number };

const invoke = async <T,>(data: unknown): Promise<T> =>
  (await httpsCallable<unknown, T>(getFunctions(app, 'us-central1'), 'adminAiRoutingLab', { timeout: 160000 })(data)).data;
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Try again.';
const hasKey = (credential?: Credential) => credential?.stored === true || (credential?.stored !== false && credential?.connected === true);
const dateText = (date?: number | null) => date ? new Date(date).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';
const dayText = (date: number) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const modelLabel = (id: string, models: Record<string, Model>) => models[id]?.label || id;
const optionLabel = (id: string, models: Record<string, Model>) => {
  const model = models[id];
  return modelLabel(id, models) + (model?.preview ? ' (Preview)' : '') + (model?.closesAt ? ` · Closes ${dayText(model.closesAt)}` : '') + (model?.ready === false ? model.status === 'key_required' ? ' · Add key first' : ' · Check first' : '');
};
const capabilityLabels: Record<string, string> = { text: 'Text', image: 'Images', voice: 'Voice', transcription: 'Transcription', music: 'Music', realtime: 'Live conversation', asr: 'Speech recognition' };
const providerLabel = (provider: string) => provider === 'DeepSeek' ? 'DeepSeek · Direct' : provider === 'Google AI Studio' ? 'Google AI Studio / Gemini API' : provider;
const effortLabels: Record<string, string> = { none: 'Off', minimal: 'Minimal', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Maximum' };
const effortFor = (action: Action, model: Model | undefined, candidate?: string | null) => {
  const allowed = model?.reasoningEfforts || [];
  return [candidate, action.defaultReasoningEffort, model?.defaultReasoningEffort].find(value => value && allowed.includes(value)) || allowed[0] || '';
};
const credentialLabels: Record<string, string> = {
  verified: 'Connection verified', invalid: 'Key rejected', permissions: 'Permission needed', quota: 'Provider balance needed',
  rate_limited: 'Temporarily rate limited', server_error: 'Provider unavailable', connection_error: 'We couldn’t connect', storage_error: 'Key storage unavailable', missing: 'No key saved',
};
const keyProviders: { id: ProviderId; name: string; mark: string; description: string; scope: string; modelProvider?: string; /** What stops when its key is removed, for a service that isn’t a model to choose. */ stops?: string }[] = [
  { id: 'openai', name: 'OpenAI', mark: 'O', description: 'Text, images, voice and transcription', scope: 'Used by your selected OpenAI models across ELT Suite.' },
  { id: 'anthropic', name: 'Claude / Anthropic', mark: 'A', description: 'Direct Anthropic API', modelProvider: 'Anthropic', scope: 'Browse compatible Claude models above. A model must pass its connection check before you can save it.' },
  { id: 'azureSpeech', name: 'Microsoft Azure Speech', mark: 'M', description: 'Listens to pronunciation recordings', scope: 'Used for suggested feedback on learners’ pronunciation recordings, and nothing else.', stops: 'Teachers won’t get suggested feedback on pronunciation until you add a new key. They can still listen and write their own.' },
  { id: 'googleAIStudio', name: 'Google AI Studio / Gemini API', modelProvider: 'Google AI Studio', mark: 'G', description: 'Music and songs', scope: 'Used by the existing Lyria music integration. Google Cloud models use the service account connection below.' },
  { id: 'elevenlabs', name: 'ElevenLabs', mark: 'Ⅱ', description: 'Voice, transcription and music', scope: 'Choose ElevenLabs for compatible audio actions above. Each model needs a successful check.' },
  { id: 'deepseek', name: 'DeepSeek', mark: 'D', description: 'Direct API connection', scope: 'Used by direct DeepSeek models, including V4 Pro. Google Cloud models use the connection below.' },
  { id: 'runway', name: 'Runway', mark: 'R', description: 'Existing video rendering connection', scope: 'Used by the existing renderer where video is enabled. Saving a key does not enable video creation.' },
];

// The two pages of Super Admin that are this one: AI models, and AI keys, which opens at the keys.
const PAGES = ['ai-routing', 'ai-keys'];
const onThisPage = (url: { pathname: string; search: string }) => url.pathname === window.location.pathname && PAGES.includes(new URLSearchParams(url.search).get('tab') ?? '');

export function AiRoutingLab({ atKeys }: { atKeys?: boolean }) {
  const [settings, setSettings] = useState<RoutingSettings | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [draftThinking, setDraftThinking] = useState<Record<string, string | null>>({});
  const [browsedProviders, setBrowsedProviders] = useState<Record<string, string>>({});
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState(''), phone = usePhone(), [openJob, setOpenJob] = useState('');
  const [busy, setBusy] = useState('load');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [conflict, setConflict] = useState(false);
  const [keys, setKeys] = useState<Record<ProviderId, string>>({ openai: '', googleAIStudio: '', runway: '', deepseek: '', elevenlabs: '', anthropic: '', azureSpeech: '' });
  const [region, setRegion] = useState('');
  const [editing, setEditing] = useState<Partial<Record<ProviderId, boolean>>>({});
  const [credentialErrors, setCredentialErrors] = useState<Partial<Record<ProviderId, string>>>({});
  const [checkResults, setCheckResults] = useState<Record<string, CheckResult | undefined>>({});
  const [pendingCheck, setPendingCheck] = useState('');
  const [deleteProvider, setDeleteProvider] = useState<ProviderId | null>(null);
  const changes = settings?.actions.filter(action => draft[action.id] !== settings.routes[action.id] ||
    effortFor(action, settings.models[draft[action.id]], draftThinking[action.id]) !== effortFor(action, settings.models[settings.routes[action.id]], settings.thinking?.[action.id])) || [];
  const dirty = changes.length > 0;
  const uncheckedModels = [...new Set(changes.filter(action => settings?.models[draft[action.id]]?.ready === false).map(action => draft[action.id]))];
  const needsCheck = uncheckedModels.length > 0;
  const selectedChecks = [...new Set(changes.filter(action => settings?.models[draft[action.id]]?.ready === false || checkResults['model:' + draft[action.id]]).map(action => draft[action.id]))];

  async function load() {
    setBusy('load'); setError(''); setNotice('');
    try {
      const next = await invoke<RoutingSettings>({ action: 'status' });
      if (!Array.isArray(next.actions) || !next.models || !next.routes) throw Error('AI routing is being updated. Reload this page in a moment.');
      setSettings(next); setDraft({ ...next.routes }); setDraftThinking({ ...next.thinking }); setBrowsedProviders({}); setConflict(false);
      setCheckResults({});
    } catch (cause) { setError(errorText(cause)); }
    finally { setBusy(''); }
  }
  useEffect(() => { void load(); }, []);
  const loaded = !!settings;
  useEffect(() => {
    if (!atKeys || !loaded) return;
    // After the page has gone to its own top.
    const frame = requestAnimationFrame(() => { const title = document.getElementById('routing-connections-title'); title?.scrollIntoView({ block: 'start' }); title?.focus({ preventScroll: true }); });
    return () => cancelAnimationFrame(frame);
  }, [atKeys, loaded]);
  const go = useNavigate();
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    const beforeNavigate = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest('a[href]');
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const target = new URL(anchor.href, window.location.href);
      if (target.origin !== window.location.origin || (target.pathname === window.location.pathname && target.search === window.location.search) || onThisPage(target) && onThisPage(window.location)) return;
      event.preventDefault(); event.stopPropagation();
      void ask('Leave AI routing? You’ll lose your unsaved model choices. You can’t undo this.', { ok: 'Leave without saving', cancel: 'Keep editing' }).then((ok) => { if (ok) go(target.pathname + target.search + target.hash); });
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', beforeNavigate, true);
    return () => { window.removeEventListener('beforeunload', beforeUnload); document.removeEventListener('click', beforeNavigate, true); };
  }, [dirty]);

  const visibleActions = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return (settings?.actions || []).filter(action => (category === 'all' || action.group === category) &&
      (!query || [action.label, action.detail, capabilityLabels[action.modality || 'text'], ...action.models.flatMap(id => [id, modelLabel(id, settings?.models || {}), providerLabel(settings?.models[id]?.provider || '')])].join(' ').toLocaleLowerCase().includes(query)));
  }, [settings, category, search]);

  async function save() {
    if (!settings || !dirty || needsCheck) return;
    setBusy('save'); setError(''); setNotice('');
    try {
      const routes = Object.fromEntries(changes.filter(action => draft[action.id] !== settings.routes[action.id]).map(action => [action.id, draft[action.id]]));
      const thinking = Object.fromEntries(changes.filter(action => action.modality === 'text').map(action => [action.id, effortFor(action, settings.models[draft[action.id]], draftThinking[action.id]) || null]));
      const result = await invoke<SaveResult>({ action: 'saveRoutes', routes, thinking, version: settings.version });
      const savedRoutes = { ...settings.routes, ...result.routes };
      const savedThinking = result.thinking || {};
      setSettings(previous => previous && { ...previous, ...result, routes: savedRoutes, thinking: savedThinking });
      setDraft(savedRoutes); setDraftThinking(savedThinking); setBrowsedProviders({}); setConflict(false);
      setNotice('Model choices saved. They’re used from the next request.');
    } catch (cause) {
      setError(errorText(cause));
      if ((cause as ProviderError)?.code?.endsWith('aborted')) setConflict(true);
    } finally { setBusy(''); }
  }
  /** Takes away a saved choice that is set aside because its model closes: the job simply uses the default. */
  async function forgetClosed(action: Action) {
    if (!settings || dirty) return;
    setBusy('save'); setError(''); setNotice('');
    try {
      const result = await invoke<{ version: number; updatedAt: number }>({ action: 'forgetClosed', id: action.id, version: settings.version });
      setSettings({ ...settings, ...result, actions: settings.actions.map(item => item.id === action.id ? { ...item, setAside: undefined } : item) });
      setNotice(`${action.label} now uses ${modelLabel(settings.routes[action.id], settings.models)}.`);
    } catch (cause) {
      setError(errorText(cause));
      if ((cause as ProviderError)?.code?.endsWith('aborted')) setConflict(true);
    } finally { setBusy(''); }
  }
  function discard() {
    if (!settings) return;
    if (conflict) { void load(); return; }
    setDraft({ ...settings.routes }); setDraftThinking({ ...settings.thinking }); setBrowsedProviders({}); setError(''); setNotice('Unsaved choices discarded.');
  }
  function chooseModel(action: Action, id: string) {
    if (!settings) return;
    const currentEffort = effortFor(action, settings.models[draft[action.id]], draftThinking[action.id]);
    setDraft(previous => ({ ...previous, [action.id]: id }));
    setDraftThinking(previous => ({ ...previous, [action.id]: effortFor(action, settings.models[id], currentEffort) }));
    setBrowsedProviders(previous => ({ ...previous, [action.id]: settings.models[id]?.provider || '' }));
    setNotice('');
  }
  async function updateCredential(provider: ProviderId, action: 'connect' | 'check' | 'deleteCredential') {
    if (action === 'connect' && !keys[provider].trim()) return;
    setBusy(provider); setNotice(''); setError('');
    setCredentialErrors(previous => ({ ...previous, [provider]: '' }));
    const checkId = 'provider:' + provider;
    setCheckResults(previous => ({ ...previous, [checkId]: undefined }));
    if (action !== 'deleteCredential') setPendingCheck(checkId);
    try {
      const result = await invoke<Credential>({ action, provider, ...(action === 'connect' ? { key: keys[provider].trim(), ...(provider === 'azureSpeech' ? { region: region.trim() } : {}) } : {}) });
      setSettings(previous => previous && {
        ...previous,
        credentials: { ...previous.credentials, [provider]: result },
        // Never retain old-key readiness while refreshed metadata is in flight.
        models: action === 'check' ? previous.models : Object.fromEntries(Object.entries(previous.models).map(([id, model]) => [id, model.requiredKey === provider ? {
          ...model, ready: false, checkStatus: 'not_checked', checkedAt: null,
          status: action === 'deleteCredential' ? 'key_required' : 'not_checked',
          message: action === 'deleteCredential' ? 'Save an API key first.' : 'Refresh model availability before selecting this model.',
        } : model])),
      });
      setKeys(previous => ({ ...previous, [provider]: '' }));
      setEditing(previous => ({ ...previous, [provider]: false }));
      setDeleteProvider(null);
      const name = keyProviders.find(item => item.id === provider)!.name;
      const message = action === 'deleteCredential' ? name + ' key removed from ELT Suite.' : result.status === 'permissions' ? name + ' key saved. Check the models you intend to use to verify their permissions.' : action === 'connect' ? name + ' key checked and saved securely.' : name + ' connection verified.';
      setNotice(message);
      setCheckResults(previous => {
        // A replacement or removal invalidates results tied to the old key.
        const next = action === 'check' ? { ...previous } : Object.fromEntries(Object.entries(previous).filter(([id]) => id !== checkId && !(id.startsWith('model:') && settings?.models[id.slice(6)]?.requiredKey === provider)));
        if (action !== 'deleteCredential') next[checkId] = { kind: result.status === 'permissions' ? 'warning' : 'success', message, at: result.checkedAt || Date.now() };
        return next;
      });
      try {
        const next = await invoke<RoutingSettings>({ action: 'status' });
        setSettings(previous => previous && { ...previous, models: next.models, credentials: next.credentials, googleCloud: next.googleCloud });
      } catch { setError('The change is saved, but we couldn’t check which models are available. Reload the page before you change providers.'); }
    } catch (cause) {
      setCredentialErrors(previous => ({ ...previous, [provider]: errorText(cause) }));
      if (action !== 'deleteCredential') setCheckResults(previous => ({ ...previous, [checkId]: { kind: 'error', message: errorText(cause), at: Date.now() } }));
      const status = (cause as ProviderError)?.details?.credentialStatus;
      // A rejected replacement leaves the previously saved credential untouched.
      if (action === 'check' && status) setSettings(previous => previous && { ...previous, credentials: {
        ...previous.credentials, [provider]: { ...previous.credentials[provider], status, connected: false, ...(status === 'missing' ? { stored: false } : {}) },
      } });
    } finally { setBusy(''); setPendingCheck(''); }
  }
  async function checkGoogleCloud() {
    setBusy('google'); setError(''); setNotice(''); setPendingCheck('google');
    try {
      const result = await invoke<Pick<RoutingSettings, 'googleCloud' | 'models' | 'credentials'>>({ action: 'checkGoogleCloud' });
      setSettings(previous => previous && { ...previous, ...result });
      const textModels = Object.values(result.models).filter(model => model.provider === 'Google Cloud' && (!model.modality || model.modality === 'text'));
      const passed = textModels.filter(model => model.checkStatus === 'verified' || (!model.checkStatus && model.ready)).length;
      const message = passed === textModels.length && passed > 0 ? 'The Google Cloud text models passed their checks. You can save them now.' : `${passed} of ${textModels.length} text models passed. ${result.googleCloud?.message || 'Expand the models below to see each result.'}`;
      setNotice(message);
      setCheckResults(previous => ({
        ...Object.fromEntries(Object.entries(previous).filter(([id]) => {
          const model = id.startsWith('model:') ? result.models[id.slice(6)] : undefined;
          return !(model?.provider === 'Google Cloud' && (!model.modality || model.modality === 'text'));
        })),
        google: { kind: passed === textModels.length && passed > 0 ? 'success' : passed > 0 ? 'warning' : 'error', message, at: result.googleCloud?.checkedAt || Date.now() },
      }));
    } catch (cause) { setError(errorText(cause)); setCheckResults(previous => ({ ...previous, google: { kind: 'error', message: errorText(cause), at: Date.now() } })); }
    finally { setBusy(''); setPendingCheck(''); }
  }
  async function checkModel(id: string) {
    const checkId = 'model:' + id;
    setBusy(checkId); setError(''); setNotice(''); setPendingCheck(checkId);
    try {
      const result = await invoke<Pick<RoutingSettings, 'googleCloud' | 'models' | 'credentials'>>({ action: 'checkModel', model: id });
      setSettings(previous => previous && { ...previous, ...result });
      const checked = result.models[id];
      const passed = checked?.checkStatus === 'verified' || (!checked?.checkStatus && checked?.ready);
      const message = passed ? modelLabel(id, result.models) + ' passed its check. You can save it now.' : checked?.message || modelLabel(id, result.models) + ' didn’t pass its last check. See its connection status below.';
      setNotice(message);
      setCheckResults(previous => ({ ...previous, [checkId]: { kind: passed ? 'success' : 'error', message, at: checked?.checkedAt || Date.now() } }));
    } catch (cause) { setError(errorText(cause)); setCheckResults(previous => ({ ...previous, [checkId]: { kind: 'error', message: errorText(cause), at: Date.now() } })); }
    finally { setBusy(''); setPendingCheck(''); }
  }
  function checkFeedback(id: string, fallback?: CheckResult) {
    const pending = pendingCheck === id;
    let result = checkResults[id] || fallback;
    if (id.startsWith('model:')) {
      const model = settings?.models[id.slice(6)];
      const keyMissing = model?.requiredKey && !hasKey(settings?.credentials[model.requiredKey]);
      // Another admin may have replaced a key or checked this model since our last click.
      if (keyMissing || (result?.kind === 'success' && (model?.ready === false || model?.checkStatus === 'not_checked' || model?.checkStatus === 'unavailable'))) result = fallback;
      if (fallback && result && fallback.at > result.at) result = fallback;
    }
    if (id.startsWith('provider:')) {
      const credential = settings?.credentials[id.slice(9) as ProviderId];
      if (result?.kind === 'success' && (!hasKey(credential) || credential?.status !== 'verified')) result = fallback;
      if (fallback && result && fallback.at > result.at) result = fallback;
    }
    if (!pending && !result) return null;
    const checkedDate = result && typeof result.at === 'number' ? new Date(result.at) : null;
    const validDate = checkedDate && Number.isFinite(checkedDate.getTime()) ? checkedDate : null;
    return <div className={'routing-check-result is-' + (pending ? 'pending' : result!.kind)} data-check-id={id} role={!pending && result?.kind === 'error' ? 'alert' : 'status'} aria-busy={pending}>
      <strong>{pending ? 'Checking connection…' : result!.kind === 'success' ? 'Check passed' : result!.kind === 'warning' ? 'Check incomplete' : 'Check failed'}</strong>
      <p>{pending ? id.startsWith('provider:') ? 'Contacting the provider. The reply may take a moment.' : 'Running a small sample request. Audio and music checks can take up to two minutes.' : result!.message}</p>
      {!pending && validDate && <time dateTime={validDate.toISOString()}>Checked {validDate.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'medium' })}</time>}
    </div>;
  }
  function modelChecks(provider: string, key?: ProviderId) {
    if (!settings) return null;
    const models = Object.entries(settings.models).filter(([, model]) => model.provider === provider || (key && model.requiredKey === key));
    if (!models.length) return null;
    return <details className="routing-provider-models"><summary><span>{models.length} models</span><span>{models.filter(([, model]) => model.ready !== false).length} ready</span><Chevron /></summary>
      <p>{models.some(([, model]) => model.canCheck || model.requiresCheck) ? 'A check makes a small paid request with sample content. It doesn’t change your saved choices.' : 'These models use the saved provider connection above.'}</p>
      <div>{models.map(([id, model]) => {
        const keyMissing = !!(model.requiredKey && !hasKey(settings.credentials[model.requiredKey]));
        const checkedAt = model.checkedAt || settings.googleCloud?.models?.[id]?.checkedAt;
        const failed = model.checkStatus === 'unavailable';
        return <div className="routing-model-check" key={id}>
          <div className="routing-model-description"><strong>{modelLabel(id, settings.models)}</strong><span>{capabilityLabels[model.modality || 'text'] || model.modality}{model.preview ? ' · Preview' : ''} · {keyMissing ? 'Save an API key first' : failed ? 'Latest check failed' : model.ready !== false ? model.checkStatus === 'verified' ? 'Verified' : 'Ready' : model.message || 'Check connection first'}</span>{model.note && <p className="routing-model-note">{model.note}</p>}</div>
          {(model.canCheck || model.requiresCheck) && <button type="button" className="routing-link" disabled={!!busy || keyMissing} onClick={() => void checkModel(id)} aria-label={'Check ' + modelLabel(id, settings.models)}>{busy === 'model:' + id ? 'Checking…' : 'Check'}</button>}
          {checkFeedback('model:' + id, !keyMissing && checkedAt && (failed || model.checkStatus === 'verified') ? { kind: failed ? 'error' : 'success', message: failed ? model.message || 'The model didn’t pass its last check.' : modelLabel(id, settings.models) + ' passed its check. You can save it now.', at: checkedAt } : undefined)}
        </div>;
      })}</div>
    </details>;
  }

  return <section className="routing-lab" aria-label="AI routing settings">
    <PageHead title="AI models" lede="Choose the AI model for each job. A change is used from the next request." actions={<Link className="btn" to="/admin?tab=ai-keys"><UiIcon name="key" size={15} /> AI keys</Link>} />
    {(error || conflict) && <div role="alert" className="routing-message routing-error"><span>{error || 'The AI settings changed in another session. Reload them before you save.'}</span>{conflict && <button type="button" className="routing-link" disabled={!!busy} onClick={async () => { if (await ask('Reload the latest settings? You’ll lose your unsaved model choices.', { ok: 'Reload settings' })) void load(); }}>Reload latest settings</button>}</div>}
    {notice && <p role="status" className="routing-message routing-notice">{notice}</p>}
    {!settings ? <div className="routing-loading"><p role="status">{busy === 'load' ? 'One moment…' : 'We couldn’t load the AI settings.'}</p>{!busy && <button type="button" className="btn" onClick={() => void load()}>Try again</button>}</div> : <>
      <div className="routing-models">
        <div className="routing-models-head">
          <label className="routing-search"><span className="routing-sr">Search AI jobs</span><UiIcon name="search" size={16} /><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Find a job or a model" /></label>
          <Select value={category} label="Kind of job" options={[{ v: 'all', label: 'Every kind of job' }, ...settings.groups.map(group => ({ v: group.id, label: group.label }))]} onChange={setCategory} search={false} />
        </div>
        <p className="routing-note">Jobs that make, check or correct tasks only offer models that have passed our side-by-side test. A slower model makes single tasks; whole lessons stay on the default.</p>
        <div className="routing-columns" aria-hidden="true"><span>Job</span><span>Provider</span><span>Model</span><span>Thinking</span></div>
        {settings.groups.map(group => {
          const actions = visibleActions.filter(action => action.group === group.id);
          return actions.length > 0 && <section className="routing-action-group" aria-labelledby={'routing-group-' + group.id} key={group.id}>
            <h3 id={'routing-group-' + group.id}>{group.label}</h3>
            {actions.map(action => {
              const selected = settings.models[draft[action.id]];
              const selectedEffort = effortFor(action, selected, draftThinking[action.id]);
              const savedEffort = effortFor(action, settings.models[settings.routes[action.id]], settings.thinking?.[action.id]);
              const changed = draft[action.id] !== settings.routes[action.id] || selectedEffort !== savedEffort;
              const available = action.models.includes(draft[action.id]);
              const provider = browsedProviders[action.id] || selected?.provider || '';
              const browsing = provider !== (selected?.provider || '');
              const providers = [...new Set(action.models.map(id => settings.models[id]?.provider || ''))].filter(Boolean);
              const models = action.models.filter(id => settings.models[id]?.provider === provider);
              const families = [...new Set(models.map(id => settings.models[id]?.family || 'Models'))];
              const renderOption = (id: string) => <option key={id} value={id}>{optionLabel(id, settings.models)}{action.wholeLesson && settings.models[id]?.slow ? ' · Single tasks only' : ''}</option>;
              const fields = <div className={'routing-action-row' + (changed ? ' is-changed' : '')} key={action.id}>
                <div className="routing-action-copy"><label htmlFor={'routing-model-' + action.id}>{action.label}</label><p id={'routing-detail-' + action.id}>{action.detail}</p></div>
                <div className="routing-provider-field"><label className="routing-field-label" htmlFor={'routing-provider-select-' + action.id}>Provider</label><NSelect id={'routing-provider-select-' + action.id} value={provider} disabled={!!busy} aria-label={action.label + ' provider'} aria-describedby={'routing-detail-' + action.id} onChange={event => setBrowsedProviders(previous => ({ ...previous, [action.id]: event.target.value }))}>
                  {!providers.includes(provider) && <option value={provider} disabled>{provider || 'Unavailable'}</option>}
                  {providers.map(name => { const candidates = action.models.map(id => settings.models[id]).filter(model => model?.provider === name); const ready = candidates.some(model => model.ready !== false); const keyNeeded = candidates.some(model => model.status === 'key_required'); return <option key={name} value={name}>{providerLabel(name)}{ready ? '' : keyNeeded ? ' · Add key first' : ' · Check first'}</option>; })}
                </NSelect></div>
                <div className="routing-model-field"><label className="routing-field-label" htmlFor={'routing-model-' + action.id}>Model</label><NSelect id={'routing-model-' + action.id} value={browsing ? '' : draft[action.id] || ''} disabled={!!busy} aria-label={action.label + ' model'} aria-describedby={'routing-detail-' + action.id + ' routing-state-' + action.id} onChange={event => chooseModel(action, event.target.value)}>
                  {browsing ? <option value="" disabled>Browse models…</option> : !available && <option value={draft[action.id] || ''} disabled>{modelLabel(draft[action.id], settings.models) || 'Choose a model'}</option>}
                  {families.length > 1 ? families.map(family => <optgroup key={family} label={family}>{models.filter(id => (settings.models[id]?.family || 'Models') === family).map(renderOption)}</optgroup>) : models.map(renderOption)}
                </NSelect></div>
                <div className="routing-thinking-field">{!browsing && !!selected?.reasoningEfforts?.length && <><label className="routing-field-label" htmlFor={'routing-thinking-' + action.id}>Thinking</label><NSelect id={'routing-thinking-' + action.id} value={selectedEffort} disabled={!!busy} aria-label={action.label + ' thinking effort'} aria-describedby={selected.reasoningNote ? 'routing-thinking-note-' + action.id : undefined} onChange={event => { setDraftThinking(previous => ({ ...previous, [action.id]: event.target.value })); setNotice(''); }}>{selected.reasoningEfforts.map(effort => <option key={effort} value={effort}>{effortLabels[effort] || effort}</option>)}</NSelect></>}</div>
                {action.setAside && !changed && <p className="routing-choice-state needs-check">{modelLabel(action.setAside, settings.models)}, the model you saved here, {(settings.models[action.setAside]?.closesAt ?? 0) <= Date.now() ? 'closed' : 'closes'} on {dayText(settings.models[action.setAside]?.closesAt ?? 0)}. We use {modelLabel(settings.routes[action.id], settings.models)} instead. Choose another model above, or <button type="button" className="routing-link" disabled={!!busy || dirty} onClick={() => void forgetClosed(action)}>keep {modelLabel(settings.routes[action.id], settings.models)}</button></p>}
                {!action.setAside && !browsing && !!selected?.closesAt && <p className="routing-choice-state">{modelLabel(draft[action.id], settings.models)} closes on {dayText(selected.closesAt)}. We stop using it on {dayText(selected.stopsUsingAt ?? selected.closesAt)}.</p>}
                {!browsing && !!selected?.promisedUntil && <p className="routing-choice-state">{modelLabel(draft[action.id], settings.models)} is only promised until {dayText(selected.promisedUntil)}, and may stop after that.</p>}
                {(browsing || changed || selected?.ready === false) ? <p id={'routing-state-' + action.id} className={'routing-choice-state' + (selected?.ready === false ? ' needs-check' : '')}>{browsing ? 'Choose a model to change this job.' : changed ? 'Not saved yet.' : ''}{!browsing && selected?.ready === false ? selected.status === 'key_required' ? ' This model needs a key first.' : ' This model needs a check first.' : ''}{(changed || browsing) && <span className="routing-current-model"> Now: {modelLabel(settings.routes[action.id], settings.models)}{savedEffort ? ', ' + (effortLabels[savedEffort] || savedEffort).toLowerCase() + ' thinking' : ''}.</span>}{!browsing && selected?.reasoningNote && <small className="routing-thinking-note" id={'routing-thinking-note-' + action.id}> {selected.reasoningNote}</small>}</p> : <span id={'routing-state-' + action.id} hidden>In use</span>}
              </div>;
              if (!phone) return fields;
              // On a phone each job is a row, and its choices come up from below.
              const now = [modelLabel(draft[action.id], settings.models), selectedEffort ? (effortLabels[selectedEffort] || selectedEffort).toLowerCase() + ' thinking' : ''].filter(Boolean).join(' · ');
              return <Fragment key={action.id}>
                <button type="button" className="routing-job" aria-haspopup="dialog" onClick={() => setOpenJob(action.id)}><span><b>{action.label}</b><small>{now || 'Choose a model'}</small>{(changed || action.setAside || selected?.ready === false) && <em>{changed ? 'Not saved yet' : 'Look at this'}</em>}</span><Chevron side size={12} /></button>
                {openJob === action.id && <PhoneSheet title={action.label} sub={action.detail} onClose={() => setOpenJob('')}><div className="routing-lab routing-job-sheet">{fields}</div></PhoneSheet>}
              </Fragment>;
            })}
          </section>;
        })}
        {!visibleActions.length && <div className="routing-empty"><strong>No job matches that</strong><p>Try another word, or show every job.</p><button type="button" className="routing-link" onClick={() => { setSearch(''); setCategory('all'); }}>Show every job</button></div>}
      </div>
      {!!selectedChecks.length && <section className="routing-save-checks" aria-labelledby="routing-save-checks-title">
        <h2 id="routing-save-checks-title">{needsCheck ? 'Before you can save' : 'Selected models checked'}</h2>
        <p>Save an API key, then check each model once. The result applies to every job that uses the model. Each check makes a small paid request.</p>
        {selectedChecks.map(id => {
          const model = settings.models[id];
          const keyMissing = model.requiredKey && !hasKey(settings.credentials[model.requiredKey]);
          const actions = changes.filter(action => draft[action.id] === id);
          return <div className="routing-save-check" key={id}>
            <div><strong>{modelLabel(id, settings.models)}</strong><p>{actions.map(action => action.label).join(', ')}</p><span>{keyMissing ? 'Save an API key first.' : model.ready === false ? model.requiredKey ? 'Your key is saved. This model still needs a successful check.' : 'This model needs a successful check using your Google Cloud connection.' : 'Ready to save.'}</span></div>
            {keyMissing ? <button type="button" className="btn" disabled={!!busy} onClick={() => { const input = document.getElementById('routing-key-' + model.requiredKey); input?.scrollIntoView({ block: 'center', behavior: 'smooth' }); input?.focus({ preventScroll: true }); }}>Add {keyProviders.find(provider => provider.id === model.requiredKey)?.name} key</button> : model.ready === false && <button type="button" className="btn" disabled={!!busy} aria-label={'Check selected ' + modelLabel(id, settings.models)} onClick={() => void checkModel(id)}>{busy === 'model:' + id ? 'Checking…' : 'Check model'}</button>}
            {checkFeedback('model:' + id)}
          </div>;
        })}
      </section>}
      {dirty && <div className="routing-savebar has-changes">
        <div aria-live="polite"><strong>{changes.length === 1 ? '1 job changed' : changes.length + ' jobs changed'}</strong><span>{needsCheck ? 'Check ' + uncheckedModels.map(id => modelLabel(id, settings.models)).join(', ') + ' first, above.' : 'Used from the next request.'}</span></div>
        <div className="routing-save-actions"><button type="button" className="btn" disabled={!!busy} onClick={discard}>Discard</button><button type="button" className="btn primary" disabled={!!busy || conflict || needsCheck} onClick={() => void save()}>{busy === 'save' ? 'One moment…' : 'Save'}</button></div>
      </div>}
      <section className="routing-connections" aria-labelledby="routing-connections-title">
        <header className="routing-section-head"><h2 id="routing-connections-title" tabIndex={-1}>AI keys</h2><p>One key for each company whose AI you want to use. Claude, OpenAI and Microsoft Azure Speech are all here.</p></header>
        <div className="routing-key-grid">{keyProviders.map(({ id: provider, name, description, scope, modelProvider, stops }) => {
          const credential = settings.credentials[provider];
          const saved = hasKey(credential);
          const form = !saved || editing[provider], speech = provider === 'azureSpeech';
          return <article className="routing-key-card" aria-labelledby={'routing-provider-' + provider} key={provider}>
            <div className="routing-provider-head"><div><h3 id={'routing-provider-' + provider}>{name}</h3><p>{description}</p></div><span className="routing-state-pill">{saved ? 'Key saved' : 'No key'}</span></div>
            {credentialErrors[provider] && <p role="alert" className="routing-provider-error">{credentialErrors[provider]}</p>}
            {deleteProvider === provider ? <div className="routing-delete-confirm"><strong>Remove the saved {name} key?</strong><p>{stops ?? 'Jobs that use this key will need another model or a new key.'} The key is removed from ELT Suite, but still works in your {name} account.</p><div><button type="button" className="btn routing-danger" disabled={!!busy} onClick={() => void updateCredential(provider, 'deleteCredential')}>{busy === provider ? 'Removing…' : 'Remove key'}</button><button type="button" className="btn" disabled={!!busy} onClick={() => setDeleteProvider(null)}>Cancel</button></div></div> : form ? <form onSubmit={event => { event.preventDefault(); void updateCredential(provider, 'connect'); }}>
              <label htmlFor={'routing-key-' + provider}>{saved ? 'Replacement API key' : 'API key'}</label>
              <input id={'routing-key-' + provider} type="password" autoComplete="new-password" spellCheck={false} value={keys[provider]} placeholder={saved ? 'Paste a new key' : 'Paste API key'} disabled={!!busy} onChange={event => setKeys(previous => ({ ...previous, [provider]: event.target.value }))}/>
              {speech && <SpeechRegion value={region} onChange={setRegion} disabled={!!busy} />}
              <div className="routing-key-form-actions"><button type="submit" className="btn primary" disabled={!!busy || !keys[provider].trim() || speech && !region.trim()}>{busy === provider ? 'Checking…' : saved ? 'Save replacement' : 'Save key'}</button>{saved && <button type="button" className="btn" disabled={!!busy} onClick={() => { setKeys(previous => ({ ...previous, [provider]: '' })); setEditing(previous => ({ ...previous, [provider]: false })); setCredentialErrors(previous => ({ ...previous, [provider]: '' })); }}>Cancel</button>}</div>
              {speech && <SpeechKeyHelp />}
              <p className="routing-key-help">{saved ? 'Your current key stays until the new one passes its check.' : 'Your key is checked before it’s saved. After that, nobody can see it again.'}</p>
            </form> : <div className="routing-saved-key"><span className="routing-lock" aria-hidden="true">••••</span><div><strong>API key stored securely</strong><span>{credentialLabels[credential?.status || ''] || (credential?.connected ? 'Connection verified' : 'Not checked')}{credential?.checkedAt ? ' · ' + dateText(credential.checkedAt) : ''}{speech && credential?.region ? ' · ' + regionLabel(credential.region) : ''}</span></div><div className="routing-key-buttons"><button type="button" className="routing-link" disabled={!!busy} onClick={() => { if (speech) setRegion(credential?.region ?? ''); setEditing(previous => ({ ...previous, [provider]: true })); setKeys(previous => ({ ...previous, [provider]: '' })); }}>Edit</button><button type="button" className="routing-link" disabled={!!busy} onClick={() => { setDeleteProvider(provider); setCredentialErrors(previous => ({ ...previous, [provider]: '' })); }}>Delete</button></div></div>}
            <p className="routing-provider-scope">{scope}</p>
            {speech && <SpeechNow saved={saved} working={credential?.status === 'verified'} />}
            {saved && !form && deleteProvider !== provider && <button type="button" className="routing-link routing-check" disabled={!!busy} onClick={() => void updateCredential(provider, 'check')}>{busy === provider ? 'Checking…' : 'Check connection'}</button>}
            {checkFeedback('provider:' + provider, saved && credential?.checkedAt ? { kind: credential.status === 'verified' ? 'success' : credential.status === 'permissions' ? 'warning' : 'error', message: credentialLabels[credential.status || ''] || 'Review this provider connection.', at: credential.checkedAt } : undefined)}
            {modelChecks(modelProvider || name, provider)}
          </article>;
        })}</div>
        <article className="routing-cloud-card">
          <div className="routing-provider-head"><div><h3>Google Cloud</h3><p>Models run in ELT Suite’s own Google Cloud project</p></div><span className="routing-state-pill">{settings.googleCloud?.status === 'verified' ? 'Verified' : settings.googleCloud?.status === 'partial' ? 'Some models ready' : settings.googleCloud?.status === 'unavailable' ? 'Needs attention' : 'Not checked'}</span></div>
          <div className="routing-cloud-body"><div><strong>Uses your Google Cloud project</strong><p>No API key is needed here. Browse models above, then check your choice before saving. Image and audio models have individual checks below.</p></div><button type="button" className="btn" disabled={!!busy} onClick={() => void checkGoogleCloud()}>{busy === 'google' ? 'Checking text models…' : 'Check text models'}</button></div>
          {checkFeedback('google')}
          {(settings.googleCloud?.project || settings.googleCloud?.authentication) && <dl className="routing-cloud-details">{settings.googleCloud.project && <div><dt>Project</dt><dd>{settings.googleCloud.project}</dd></div>}{settings.googleCloud.region && <div><dt>Region</dt><dd>{settings.googleCloud.region}</dd></div>}{settings.googleCloud.authentication === 'service_account' && <div><dt>Authentication</dt><dd>Attached service account</dd></div>}</dl>}
          {modelChecks('Google Cloud')}
          <footer><span>Text checks use short sample requests. They don’t change your saved choices.</span>{settings.googleCloud?.checkedAt && <span>Last checked {dateText(settings.googleCloud.checkedAt)}</span>}</footer>
        </article>
      </section>
      {!!settings.nonRoutable?.length && <details className="routing-fixed"><summary><span>Other AI services</span><span>{settings.nonRoutable.length} services</span><Chevron /></summary><p>These existing services use fixed integrations. Model selection is not available.</p><div>{settings.nonRoutable.map(service => <article key={service.id}><h3>{service.label}</h3><strong>{service.model}</strong><p>{service.detail}</p></article>)}</div></details>}
    </>}
  </section>;
}
