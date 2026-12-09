import { GenerationError, OutputValidationError, outputValidationUsage, outputValidationDiagnostic } from './errors.js';

// Exactly one repair of structurally complete content. Never retry billing,
// transport, refusal, invalid JSON or failures whose usage may be unknown.
export async function generateChecked({generate, args, decode, check, reserveRepair, deadline, repairTimeoutMs=90000}) {
  let first, validationIssue;
  try { first = await generate(args); } catch (error) {
    const knownUsage = outputValidationUsage(error), diagnostic = outputValidationDiagnostic(error);
    if (!(error instanceof OutputValidationError) || !knownUsage || diagnostic?.kind !== 'schema' || !Object.hasOwn(error, 'candidate')) throw error;
    first = { value: error.candidate, usage: knownUsage };
    const expected = diagnostic.expected;
    const textRequirement = expected?.type === 'string'
      ? ` Expected a JSON string${expected.minLength !== undefined ? ` with at least ${expected.minLength} characters${expected.minimumAfterTrim ? ' after trimming whitespace' : ''}` : ''}${expected.maxLength !== undefined ? ` and at most ${expected.maxLength} characters in total` : ''}.`
      : '';
    validationIssue = new Error(`Schema rule ${diagnostic.rule} failed at ${diagnostic.path}.${textRequirement}`);
  }
  const usage=[first.usage];
  let value;
  try {if(validationIssue)throw validationIssue;value=decode(first.value);check(value);return {value,usage};} catch (issue) {
    const remaining=deadline?deadline-Date.now():repairTimeoutMs;
    if(remaining<1000)throw new GenerationError('timeout');
    await reserveRepair();
    // The complete generated activities already contain their source material.
    // Avoid duplicating the full teaching plan in the bounded repair request.
    const repairInput={...args.input};
    if(repairInput.approvedPlan) repairInput.approvedPlan={title:repairInput.approvedPlan.title,stages:repairInput.approvedStageSlots};
    const remainingAfterReservation=deadline?deadline-Date.now():repairTimeoutMs;
    if(remainingAfterReservation<1000)throw new GenerationError('timeout');
    const repaired=await generate({...args,timeoutMs:Math.min(repairTimeoutMs,remainingAfterReservation),input:{...repairInput,repair:{issue:issue.message,output:first.value}},instructions:args.instructions+' Repair the supplied output to satisfy the reported validation issue. Check the whole candidate for other violations of the same requirement, not only the first reported path. Preserve the approved stages and all otherwise valid content. Return the complete corrected output.'});
    usage.push(repaired.usage);
    try {value=decode(repaired.value);check(value);} catch {throw new GenerationError('content');}
    return {value,usage};
  }
}
