import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collection, matchesPlot } from '../src/gallery.js';

const tower = {
  id: 'p004',
  title: 'Original brief',
  built: true,
  tier: 'standard',
  part: { title: 'Amber Pavilion' },
  builder: '~studio',
  preview: 'tower.jpg',
};
const lot = { id: 'p007', title: 'Market', built: false, tier: 'starter', preview: 'slot.svg' };

test('tour uses installed photographs once and adapts to a missing featured plot', () => {
  const featured = { ...tower, id: 'p003' };
  assert.deepEqual(collection([lot, tower, featured, { ...tower, preview: 'sketch.svg' }]), [featured, tower]);
  assert.deepEqual(collection([lot]), []);
});

test('title, maker and plot searches respect the selected availability or tier', () => {
  assert.ok(matchesPlot(tower, 'built', '  amber '));
  assert.ok(matchesPlot(tower, 'all', 'P004'));
  assert.ok(matchesPlot(tower, 'standard', 'STUDIO'));
  assert.ok(matchesPlot(lot, 'open', 'market'));
  assert.equal(matchesPlot(tower, 'open', 'amber'), false);
  assert.equal(matchesPlot(lot, 'standard', ''), false);
});
