// Unit tests for the dashboard aggregation helpers.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildBalanceSeries,
  detectRecurringPayments,
  fillMonthlySeries,
  resolvePeriod,
  sumMonthly,
} from '../src/dashboard/service.js'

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

test('buildBalanceSeries rolls the balance forward from the opening balance', () => {
  const series = buildBalanceSeries(
    ['2026-01', '2026-02', '2026-03'],
    '1000.00',
    [
      { month: '2025-12', net: '500.00' },
      { month: '2026-01', net: '-100.00' },
      { month: '2026-03', net: '200.00' },
    ],
  )
  assert.deepEqual(series, [
    { month: '2026-01', balance: '1400.00' },
    { month: '2026-02', balance: '1400.00' },
    { month: '2026-03', balance: '1600.00' },
  ])
})

test('buildBalanceSeries keeps months without movement flat', () => {
  const series = buildBalanceSeries(['2026-05', '2026-06'], '250.00', [])
  assert.deepEqual(series, [
    { month: '2026-05', balance: '250.00' },
    { month: '2026-06', balance: '250.00' },
  ])
})

test('buildBalanceSeries returns nothing for an empty period', () => {
  assert.deepEqual(buildBalanceSeries([], '100.00', []), [])
})

test('detectRecurringPayments finds a monthly subscription', () => {
  const recurring = detectRecurringPayments([
    { label: 'Netflix', category: 'Streaming', amount: '-12.99', bookedAt: '2026-01-05' },
    { label: 'Netflix', category: 'Streaming', amount: '-12.99', bookedAt: '2026-02-05' },
    { label: 'Netflix', category: 'Streaming', amount: '-12.99', bookedAt: '2026-03-05' },
  ])
  assert.equal(recurring.length, 1)
  assert.deepEqual(recurring[0], {
    label: 'Netflix',
    category: 'Streaming',
    direction: 'expense',
    averageAmount: '-12.99',
    occurrences: 3,
    months: 3,
    lastAmount: '-12.99',
    lastBookedAt: '2026-03-05',
    cadence: 'monthly',
  })
})

test('detectRecurringPayments returns the largest repeats first and honours the limit', () => {
  const recurring = detectRecurringPayments(
    [
      { label: 'Netflix', category: 'Streaming', amount: '-12.99', bookedAt: '2026-01-05' },
      { label: 'Netflix', category: 'Streaming', amount: '-12.99', bookedAt: '2026-02-05' },
      { label: 'Netflix', category: 'Streaming', amount: '-12.99', bookedAt: '2026-03-05' },
      { label: 'Spotify', category: 'Streaming', amount: '-9.99', bookedAt: '2026-01-08' },
      { label: 'Spotify', category: 'Streaming', amount: '-9.99', bookedAt: '2026-02-08' },
      { label: 'Spotify', category: 'Streaming', amount: '-9.99', bookedAt: '2026-03-08' },
      { label: 'Miete', category: 'Housing', amount: '-800.00', bookedAt: '2026-01-01' },
      { label: 'Miete', category: 'Housing', amount: '-800.00', bookedAt: '2026-02-01' },
      { label: 'Miete', category: 'Housing', amount: '-800.00', bookedAt: '2026-03-01' },
    ],
    2,
  )
  assert.deepEqual(
    recurring.map((payment) => payment.label),
    ['Miete', 'Netflix'],
  )
})

test('detectRecurringPayments ignores payments with unstable amounts', () => {
  const recurring = detectRecurringPayments([
    { label: 'Supermarkt', category: 'Food', amount: '-20.00', bookedAt: '2026-01-09' },
    { label: 'Supermarkt', category: 'Food', amount: '-80.00', bookedAt: '2026-02-09' },
    { label: 'Supermarkt', category: 'Food', amount: '-45.00', bookedAt: '2026-03-09' },
  ])
  assert.deepEqual(recurring, [])
})

test('detectRecurringPayments needs at least three different months', () => {
  const recurring = detectRecurringPayments([
    { label: 'Cafe', category: 'Food', amount: '-3.50', bookedAt: '2026-01-02' },
    { label: 'Cafe', category: 'Food', amount: '-3.50', bookedAt: '2026-01-19' },
    { label: 'Cafe', category: 'Food', amount: '-3.50', bookedAt: '2026-01-27' },
  ])
  assert.deepEqual(recurring, [])
})

test('detectRecurringPayments keeps income apart from expenses and reads a quarterly cadence', () => {
  const recurring = detectRecurringPayments([
    { label: 'Arbeitgeber', category: 'Salary', amount: '2500.00', bookedAt: '2026-01-25' },
    { label: 'Arbeitgeber', category: 'Salary', amount: '2500.00', bookedAt: '2026-02-25' },
    { label: 'Arbeitgeber', category: 'Salary', amount: '2500.00', bookedAt: '2026-03-25' },
    { label: 'Versicherung', category: 'Insurance', amount: '-300.00', bookedAt: '2026-01-15' },
    { label: 'Versicherung', category: 'Insurance', amount: '-300.00', bookedAt: '2026-04-15' },
    { label: 'Versicherung', category: 'Insurance', amount: '-300.00', bookedAt: '2026-07-15' },
  ])
  assert.equal(recurring.length, 2)
  assert.equal(recurring[0]?.label, 'Arbeitgeber')
  assert.equal(recurring[0]?.direction, 'income')
  assert.equal(recurring[0]?.cadence, 'monthly')
  assert.equal(recurring[1]?.label, 'Versicherung')
  assert.equal(recurring[1]?.direction, 'expense')
  assert.equal(recurring[1]?.cadence, 'quarterly')
})

test('detectRecurringPayments groups the same payee written with different spacing', () => {
  const recurring = detectRecurringPayments([
    { label: '  Stadtwerke  AG ', category: 'Utilities', amount: '-55.00', bookedAt: '2026-01-10' },
    { label: 'Stadtwerke AG', category: 'Utilities', amount: '-55.00', bookedAt: '2026-02-10' },
    { label: 'Stadtwerke AG', category: 'Utilities', amount: '-55.00', bookedAt: '2026-03-10' },
  ])
  assert.equal(recurring.length, 1)
  assert.equal(recurring[0]?.label, 'Stadtwerke AG')
  assert.equal(recurring[0]?.occurrences, 3)
})

test('detectRecurringPayments drops bookings without a label', () => {
  const recurring = detectRecurringPayments([
    { label: '', category: null, amount: '-9.99', bookedAt: '2026-01-10' },
    { label: '   ', category: null, amount: '-9.99', bookedAt: '2026-02-10' },
    { label: '', category: null, amount: '-9.99', bookedAt: '2026-03-10' },
  ])
  assert.deepEqual(recurring, [])
})
