import test from 'node:test';
import assert from 'node:assert/strict';
import { checkModel, checkRequestSize, isPilotTeacher, reserveBudget, settleBudget, usageCost, RESERVATION_PER_CALL, MONTHLY_LIMIT_MICRO_USD, PRICE_REVIEW_AFTER, MAX_OUTPUT_TOKENS } from '../../functions/ai/budget.js';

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
test('access is off unless explicitly enabled by an administrator', () => {
  for (const value of [undefined, null, false, 'true', 1, {}]) assert.equal(isPilotTeacher(value), false);
  assert.equal(isPilotTeacher(true), true);
});
test('long activity output is fully reserved and unused allowance is returned',()=>{
 const reserved=reserveBudget(0,1);
 const used=usageCost({inputTokens:30000,outputTokens:18000});
 assert.equal(used,240000);assert.ok(reserved.reserved>=used);
 assert.equal(settleBudget(reserved.balance,reserved.reserved,[{inputTokens:30000,outputTokens:18000}]).balance,used);
});

test('every model maximum fits the existing reservation, including large direct DeepSeek schemas', async () => {
  const { TEXT_MODELS } = await import('../../functions/ai/models.js');
  const { modelInputLimit, modelOutputLimit, usageCost, inputBudgetRate } = await import('../../functions/ai/budget.js');
  for (const model of Object.keys(TEXT_MODELS)) {
    const inputTokens = modelInputLimit(model), outputTokens = modelOutputLimit(model);
    assert.ok(usageCost({ model, inputTokens, outputTokens }) <= RESERVATION_PER_CALL, model);
    if (TEXT_MODELS[model].api === 'deepseek') {
      assert.equal(inputTokens, 150000);
      assert.equal(outputTokens, 24000);
      assert.ok(inputTokens * inputBudgetRate(model) <= 200000);
      assert.equal(inputBudgetRate(model), TEXT_MODELS[model].input);
    }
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
