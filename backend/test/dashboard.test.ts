// Unit tests for the dashboard aggregation helpers.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fillMonthlySeries, resolvePeriod, sumMonthly } from '../src/dashboard/service.js'

test('resolvePeriod covers the months ending with the month of the given day', () => {
  const period = resolvePeriod(6, new Date(Date.UTC(2026, 11, 8)))
  assert.equal(period.from, '2026-07-01')
  assert.equal(period.to, '2026-12-08')
  assert.deepEqual(period.months, [
    '2026-07',
    '2026-08',
    '2026-09',
    '2026-10',
    '2026-11',
    '2026-12',
  ])
})

test('resolvePeriod crosses the year boundary', () => {
  const period = resolvePeriod(6, new Date(Date.UTC(2026, 1, 15)))
  assert.equal(period.from, '2025-09-01')
  assert.equal(period.to, '2026-02-15')
  assert.deepEqual(period.months, [
    '2025-09',
    '2025-10',
    '2025-11',
    '2025-12',
    '2026-01',
    '2026-02',
  ])
})

test('resolvePeriod handles a single month', () => {
  const period = resolvePeriod(1, new Date(Date.UTC(2026, 0, 3)))
  assert.equal(period.from, '2026-01-01')
  assert.equal(period.to, '2026-01-03')
  assert.deepEqual(period.months, ['2026-01'])
})

test('fillMonthlySeries fills months without bookings with zeros', () => {
  const series = fillMonthlySeries(
    ['2026-10', '2026-11', '2026-12'],
    [{ month: '2026-11', income: '2500.00', expenses: '1800.50' }],
  )
  assert.deepEqual(series, [
    { month: '2026-10', income: '0.00', expenses: '0.00', net: '0.00' },
    { month: '2026-11', income: '2500.00', expenses: '1800.50', net: '699.50' },
    { month: '2026-12', income: '0.00', expenses: '0.00', net: '0.00' },
  ])
})

test('fillMonthlySeries reports a negative net when expenses exceed income', () => {
  const series = fillMonthlySeries(
    ['2026-12'],
    [{ month: '2026-12', income: '100.00', expenses: '340.75' }],
  )
  assert.deepEqual(series, [
    { month: '2026-12', income: '100.00', expenses: '340.75', net: '-240.75' },
  ])
})

test('sumMonthly adds the series up to the period totals', () => {
  const totals = sumMonthly([
    { month: '2026-11', income: '2500.00', expenses: '1800.50', net: '699.50' },
    { month: '2026-12', income: '1000.00', expenses: '1500.25', net: '-500.25' },
  ])
  assert.deepEqual(totals, { income: '3500.00', expenses: '3300.75', net: '199.25' })
})

test('sumMonthly returns zeros for an empty series', () => {
  assert.deepEqual(sumMonthly([]), { income: '0.00', expenses: '0.00', net: '0.00' })
})
