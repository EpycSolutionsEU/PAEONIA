// The controlled answer format of the PAEONIA Financial Agent.
//
// An answer is text plus optional structured blocks (metrics, a table, chart
// data). It is deliberately NOT arbitrary markup: the interface renders from
// this shape, so neither a model nor imported content can inject HTML. Every
// figure inside the blocks is placed there by the runtime from a tool result,
// never typed by a model.
export interface AgentMetric {
  label: string
  value: string
  // Optional unit or currency shown next to the value (e.g. "EUR").
  unit?: string
}

export interface AgentTable {
  columns: string[]
  rows: string[][]
}

export interface AgentChartPoint {
  label: string
  value: string
}

export interface AgentChartSeries {
  name: string
  points: AgentChartPoint[]
}

export interface AgentChart {
  type: 'line' | 'bar'
  title?: string
  series: AgentChartSeries[]
}

export interface AgentAnswer {
  text: string
  metrics?: AgentMetric[]
  table?: AgentTable
  chart?: AgentChart
}
