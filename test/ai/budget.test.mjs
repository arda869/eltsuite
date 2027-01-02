import test from 'node:test';
import assert from 'node:assert/strict';
import { hasAi } from '../../functions/ai/access.js';
import { checkModel, checkRequestSize, reserveBudget, settleBudget, usageCost, RESERVATION_PER_CALL, MONTHLY_LIMIT_MICRO_USD, PRICE_REVIEW_AFTER, MAX_OUTPUT_TOKENS } from '../../functions/ai/budget.js';

test('reserve both plan calls before work and stop at the monthly boundary', () => {
  const r = reserveBudget(MONTHLY_LIMIT_MICRO_USD - 2 * RESERVATION_PER_CALL, 2);
  assert.equal(r.balance, MONTHLY_LIMIT_MICRO_USD);
  assert.throws(() => reserveBudget(r.balance, 1), /US\$20/);
  assert.throws(() => reserveBudget(MONTHLY_LIMIT_MICRO_USD - RESERVATION_PER_CALL, 2));
  for (const bad of [NaN, -1, 1.1, '0']) assert.throws(() => reserveBudget(bad, 1));
});
test('settlement refunds only known usage, preserving other in-flight reservations', () => {
  const a = reserveBudget(0, 1), b = reserveBudget(a.balance, 2);
  const settled = settleBudget(b.balance, a.reserved, [{ inputTokens: 12000, outputTokens: 6000 }]);
  assert.equal(settled.cost, 84000);
  assert.equal(settled.balance, 2 * RESERVATION_PER_CALL + 84000);
  assert.throws(() => settleBudget(settled.balance, b.reserved, [{ inputTokens: undefined, outputTokens: undefined }]));
});
test('invalid or unexpectedly high provider usage fails closed', () => {
  for (const usage of [{}, { inputTokens: -1, outputTokens: 10 }, { inputTokens: 100001, outputTokens: 10 }, { inputTokens: 1, outputTokens: MAX_OUTPUT_TOKENS+1 }, { inputTokens: 1.5, outputTokens: 10 }]) assert.throws(() => usageCost(usage));
  assert.equal(usageCost({ inputTokens: 100000, outputTokens: MAX_OUTPUT_TOKENS }), RESERVATION_PER_CALL);
});
test('unknown models, stale prices and oversized UTF-8 requests cannot generate', () => {
  checkModel('gpt-6.1-sol', PRICE_REVIEW_AFTER - 1);
  assert.throws(() => checkModel('gpt-6-astra', PRICE_REVIEW_AFTER - 1));
  assert.throws(() => checkModel('gpt-6.1-sol', PRICE_REVIEW_AFTER));
  checkRequestSize({ input: 'short' });
  assert.throws(() => checkRequestSize({ input: '字'.repeat(40000) }));
});
test('access is off unless an administrator or the plan gives it', () => {
  for (const enabled of [undefined, null, false, 'true', 1, {}]) for (const plan of [undefined, 'free', 'teacher', 'school']) assert.equal(hasAi({ enabled }, { plan }), false);
  assert.equal(hasAi({ enabled: true }, {}), true); assert.equal(hasAi(undefined, undefined), false); assert.equal(hasAi(undefined, { plan: 'ai' }), true);
});
test('long activity output is fully reserved and unused allowance is returned',()=>{
 const reserved=reserveBudget(0,1);
 const used=usageCost({inputTokens:30000,outputTokens:18000});
 assert.equal(used,240000);assert.ok(reserved.reserved>=used);
 assert.equal(settleBudget(reserved.balance,reserved.reserved,[{inputTokens:30000,outputTokens:18000}]).balance,used);
});

test('every model maximum fits the existing reservation, including large direct DeepSeek schemas', async () => {
  const { TEXT_MODELS } = await import('../../functions/ai/models.js');
  const { modelInputLimit, modelOutputLimit, usageCost, inputBudgetRate, outputBudgetRate } = await import('../../functions/ai/budget.js');
  for (const model of Object.keys(TEXT_MODELS)) {
    const inputTokens = modelInputLimit(model), outputTokens = modelOutputLimit(model);
    assert.ok(usageCost({ model, inputTokens, outputTokens }) <= RESERVATION_PER_CALL, model);
    if (TEXT_MODELS[model].api === 'deepseek') {
      assert.equal(inputTokens, 250000);
      assert.equal(outputTokens, 24000);
      assert.equal(inputBudgetRate(model), TEXT_MODELS[model].input);
      assert.equal(outputBudgetRate(model), TEXT_MODELS[model].output);
      assert.equal(usageCost({ model, inputTokens, outputTokens }), model === 'deepseek-v4-pro' ? 425040 : 103800);
    } else {
      const expectedInput = Math.min(100000, Math.floor(200000 / Math.max(2, TEXT_MODELS[model].input)));
      const expectedOutput = Math.min(24000, TEXT_MODELS[model].maxOutputTokens, Math.floor((440000 - expectedInput * Math.max(2, TEXT_MODELS[model].input)) / Math.max(10, TEXT_MODELS[model].output)));
      assert.equal(inputTokens, expectedInput, model + ' input policy unchanged');
      assert.equal(outputTokens, expectedOutput, model + ' output policy unchanged');
      assert.equal(usageCost({ model, inputTokens, outputTokens }), Math.ceil(inputTokens * Math.max(2, TEXT_MODELS[model].input) + outputTokens * Math.max(10, TEXT_MODELS[model].output)));
    }
  }
});

test('the larger direct allowance requires the reviewed model identity and both exact peak prices', async () => {
  const { TEXT_MODELS } = await import('../../functions/ai/models.js');
  const { modelInputLimit, modelOutputLimit, outputBudgetRate } = await import('../../functions/ai/budget.js');
  const model = TEXT_MODELS['deepseek-v4-pro'], original = { ...model };
  try {
    for (const field of ['input', 'output']) for (const invalid of [0, -1, NaN, Infinity, undefined, original[field] + 0.01, original[field] / 2]) {
      Object.assign(model, original, { [field]: invalid });
      assert.throws(() => modelInputLimit('deepseek-v4-pro'), /prices?/);
      assert.throws(() => modelOutputLimit('deepseek-v4-pro'), /prices?/);
      assert.throws(() => checkModel('deepseek-v4-pro', PRICE_REVIEW_AFTER - 1), /prices?/);
    }
    Object.assign(model, original, { api: 'google-cloud' });
    assert.equal(modelInputLimit('deepseek-v4-pro'), 100000, 'wrong API cannot inherit the direct allowance');
    assert.equal(outputBudgetRate('deepseek-v4-pro'), 10);
    TEXT_MODELS['unreviewed-direct-deepseek'] = { ...original };
    assert.throws(() => modelInputLimit('unreviewed-direct-deepseek'), /prices?/);
    assert.throws(() => modelOutputLimit('unreviewed-direct-deepseek'), /prices?/);
    for (const invalid of [0, -1, NaN, Infinity, undefined, 1.5]) {
      Object.assign(model, original, { maxOutputTokens: invalid });
      assert.throws(() => modelOutputLimit('deepseek-v4-pro'), /output limit/);
      assert.throws(() => checkModel('deepseek-v4-pro', PRICE_REVIEW_AFTER - 1), /output limit/);
    }
  } finally {
    Object.assign(model, original);
    delete TEXT_MODELS['unreviewed-direct-deepseek'];
  }
});

test('invalid price entries fail closed instead of creating unbounded input allowance', async () => {
  const { TEXT_MODELS } = await import('../../functions/ai/models.js');
  const { modelInputLimit, inputBudgetRate } = await import('../../functions/ai/budget.js');
  const model = TEXT_MODELS['deepseek-v4-pro'], original = model.input;
  try {
    for (const invalid of [0, -1, NaN, Infinity, undefined]) {
      model.input = invalid;
      assert.throws(() => inputBudgetRate('deepseek-v4-pro'), /price/);
      assert.throws(() => modelInputLimit('deepseek-v4-pro'), /price/);
    }
  } finally { model.input = original; }
});
