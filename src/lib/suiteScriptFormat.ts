import { parseSuiteScript, type SuiteScriptTypes } from './suiteScript';
import { parseSuiteScriptBundle } from './suiteScriptBundle';
import { prettySuiteScript } from './suiteScriptPretty';

/**
 * Format, as in a code editor: lay out every command on readable, indented lines and keep the
 * teacher's own way of writing (prompts, options and answers stay as typed; nothing turns into raw data).
 * Only the spaces and line breaks between the parts of a command change, and the result is checked:
 * it must read back to exactly the same content (and task settings) as before.
 */
export function formatSuiteScript(source: string, labels: SuiteScriptTypes = {}, scope: 'field' | 'task' | 'activity' = 'field'): string {
  const formatted = prettySuiteScript(source);
  if (scope === 'field') {
    const before = parseSuiteScript(source, labels);
    if (before.errors.length) throw new Error(`Fix the script first: ${before.errors[0]}`);
    const after = parseSuiteScript(formatted, labels);
    if (after.errors.length || JSON.stringify(after.content) !== JSON.stringify(before.content)) {
      throw new Error('This script cannot be formatted without changing its content. Keep the original and check its native elements.');
    }
    return formatted;
  }
  const before = parseSuiteScriptBundle(source, labels);
  if (before.errors.length || !before.bundle) throw new Error(`Fix the script first: ${before.errors[0] ?? 'A complete task or activity is required.'}`);
  if (before.bundle.kind !== scope) throw new Error(`This editor needs a ${scope} script.`);
  const after = parseSuiteScriptBundle(formatted, labels);
  if (after.errors.length || JSON.stringify(after.bundle) !== JSON.stringify(before.bundle)) {
    throw new Error('This script cannot be formatted without changing its task settings or content. Keep the original.');
  }
  return formatted;
}
