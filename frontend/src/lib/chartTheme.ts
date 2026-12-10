// Chart colours resolved from the design tokens.
//
// Recharts draws with SVG attributes, where a `var(--token)` reference does not
// resolve, so charts need concrete colour values. This hook reads the themed
// `--chart-*` tokens from the document and hands them to the chart, which keeps
// every graphic inside the same colour system as the rest of the interface.
import { useTheme } from './theme'

export interface ChartTheme {
  // Categorical palette, in the order categories are assigned.
  series: string[]
  income: string
  expense: string
  net: string
  grid: string
  axis: string
}

// Mirrors the light theme in index.css and is used only as a safety net if a
// token cannot be read from the document.
const FALLBACK: ChartTheme = {
  series: ['#9d4edd', '#64b5f6', '#00c2a8', '#ffb86b', '#ff6b8a', '#c77dff'],
  income: '#00c2a8',
  expense: '#ff6b8a',
  net: '#9d4edd',
  grid: 'rgb(43 37 64 / 0.08)',
  axis: '#918aa8',
}

function readToken(styles: CSSStyleDeclaration, token: string, fallback: string): string {
  const value = styles.getPropertyValue(token).trim()
  return value === '' ? fallback : value
}

function readChartTheme(): ChartTheme {
  const styles = getComputedStyle(document.documentElement)
  return {
    series: FALLBACK.series.map((fallback, index) =>
      readToken(styles, `--chart-${index + 1}`, fallback),
    ),
    income: readToken(styles, '--chart-income', FALLBACK.income),
    expense: readToken(styles, '--chart-expense', FALLBACK.expense),
    net: readToken(styles, '--chart-net', FALLBACK.net),
    grid: readToken(styles, '--chart-grid', FALLBACK.grid),
    axis: readToken(styles, '--chart-axis', FALLBACK.axis),
  }
}

// Reads the chart palette for the active theme.
//
// The concrete colours live on the document, so they are read during render.
// Subscribing to the theme makes the component re-read the tokens whenever the
// user switches between light and dark.
export function useChartTheme(): ChartTheme {
  useTheme()
  return readChartTheme()
}
