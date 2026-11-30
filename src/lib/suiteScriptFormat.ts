import { parseSuiteScript, toSuiteScript, type SuiteScriptTypes } from './suiteScript';
import { parseSuiteScriptBundle, toSuiteScriptBundle } from './suiteScriptBundle';

/** Format only valid scripts and verify that every parsed field stays the same. */
export function formatSuiteScript(source: string, labels: SuiteScriptTypes = {}, scope: 'field' | 'task' | 'activity' = 'field'): string {
  if (scope === 'field') {
    const before = parseSuiteScript(source, labels);
    if (before.errors.length) throw new Error(`Fix the script first: ${before.errors[0]}`);
    const formatted = toSuiteScript(before.content, labels);
    const after = parseSuiteScript(formatted, labels);
    if (after.errors.length || JSON.stringify(after.content) !== JSON.stringify(before.content)) {
      throw new Error('This script cannot be formatted without changing its content. Keep the original and check its native elements.');
    }
    return formatted;
  }
  const before = parseSuiteScriptBundle(source, labels);
  if (before.errors.length || !before.bundle) throw new Error(`Fix the script first: ${before.errors[0] ?? 'A complete task or activity is required.'}`);
  if (before.bundle.kind !== scope) throw new Error(`This editor needs a ${scope} script.`);
  const formatted = toSuiteScriptBundle(before.bundle, labels);
  const after = parseSuiteScriptBundle(formatted, labels);
  if (after.errors.length || JSON.stringify(after.bundle) !== JSON.stringify(before.bundle)) {
    throw new Error('This script cannot be formatted without changing its task settings or content. Keep the original.');
  }
  return formatted;
}
