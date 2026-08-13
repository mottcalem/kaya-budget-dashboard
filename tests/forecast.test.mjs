import assert from "node:assert/strict";
import test from "node:test";
import { forecastCampaign, monthlyBudgetCapacity } from "../app/forecast.ts";

test("new Kaya Istanbul campaign uses daily capacity instead of month average", () => {
  const result = forecastCampaign({
    spend: 696,
    reportDay: 13,
    daysInMonth: 31,
    startDay: 13,
    dailyBudget: 1500,
  });

  assert.equal(result.method, "capacity");
  assert.equal(result.activeDays, 1);
  assert.equal(result.forecastDaily, 1500);
  assert.equal(result.projected, 27696);
  assert.notEqual(Math.round(result.projected), Math.round(696 / 13 * 31));
});

test("daily forecast never exceeds defined daily budget", () => {
  const result = forecastCampaign({ spend: 12000, reportDay: 6, daysInMonth: 31, startDay: 2, dailyBudget: 1500 });
  assert.equal(result.method, "paced");
  assert.ok(result.forecastDaily <= 1500);
});

test("missing campaign metadata preserves month-average fallback", () => {
  const result = forecastCampaign({ spend: 696, reportDay: 13, daysInMonth: 31 });
  assert.equal(result.method, "month-average");
  assert.equal(Math.round(result.projected), Math.round(696 / 13 * 31));
});

test("daily budget without a start date does not assume full remaining capacity", () => {
  const result = forecastCampaign({ spend: 54857, reportDay: 13, daysInMonth: 31, dailyBudget: 28400 });
  assert.equal(result.method, "paced");
  assert.ok(result.projected < 566057);
  assert.ok(result.forecastDaily <= 28400);
});

test("a campaign observed since month start follows actual pace after one week", () => {
  const result = forecastCampaign({ spend: 54857, reportDay: 13, daysInMonth: 31, startDay: 1, dailyBudget: 28400 });
  assert.equal(result.method, "paced");
  assert.equal(Math.round(result.projected), Math.round(54857 / 13 * 31));
  assert.ok(result.projected < 150000);
});

test("monthly campaign cost capacity is daily budget times total month days", () => {
  assert.equal(monthlyBudgetCapacity(1500, 31), 46500);
});
