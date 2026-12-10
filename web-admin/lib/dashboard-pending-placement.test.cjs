const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const ts = require('typescript');
const compiled = ts.transpileModule(readFileSync(`${__dirname}/dashboard-pending-placement.ts`, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});
const loaded = {};
new Function('exports', compiled.outputText)(loaded);
const { isPendingDashboardPlacement: pending } = loaded;
const today = '2026-12-10';
const placement = { lifecycle_stage: 'scheduled', date_removed: null, active_start: '2026-12-09', active_end: '2027-02-08' };
const flock = { date_placed: '2026-12-09', max_date: '2027-02-08', is_complete: false };

test('W1 arrival remains visible the day after its scheduled date', () => {
  assert.equal(pending(placement, flock, today), true);
});
test('future and same-day arrivals remain visible', () => {
  for (const active_start of ['2026-12-10', '2026-12-16']) {
    assert.equal(pending({ ...placement, active_start }, flock, today), true);
  }
});
test('expired legacy schedule cannot replace the current W1 arrival', () => {
  assert.equal(pending({ ...placement, active_start: '2025-12-01', active_end: '2026-02-01' }, flock, today), false);
});
test('completed, removed, canceled, queued and growing records are excluded', () => {
  assert.equal(pending(placement, { ...flock, is_complete: true }, today), false);
  assert.equal(pending({ ...placement, date_removed: '2026-12-09' }, flock, today), false);
  for (const lifecycle_stage of ['canceled', 'unassigned', 'in_barn_growing', 'archived', 'waiting_closeout']) {
    assert.equal(pending({ ...placement, lifecycle_stage }, flock, today), false);
  }
});
test('awaiting-arrival records appear in Next Placements until arrival', () => {
  assert.equal(pending({ ...placement, lifecycle_stage: 'awaiting_arrival' }, flock, today), true);
});
test('flock dates supply missing placement dates; unknown dates do not qualify', () => {
  assert.equal(pending({ ...placement, active_start: null, active_end: null }, flock, today), true);
  assert.equal(pending({ ...placement, active_start: null, active_end: null }, undefined, today), false);
});
