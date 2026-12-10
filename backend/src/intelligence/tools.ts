// Framework for the read-only financial tools of the PAEONIA Financial
// Intelligence.
//
// A tool is the only channel through which the agent may reach financial data.
// Each tool is scoped to the authenticated user, validates its own input and
// returns a controlled payload. No tool writes anything and none of them opens
// a database connection of its own; they delegate to the existing backend
// services. Because every figure is read back from a service, the agent can
// never invent a number it was not given.
import type { Db } from '../common/db.js'
import { AppError } from '../common/errors.js'

// The runtime a tool runs in. The user id always comes from the authenticated
// session and never from the model, so a tool can only ever read the caller's
// own data. `today` is injected as well so period based tools stay
// deterministic in tests.
export interface ToolContext {
  db: Db
  userId: string
  today: Date
}

// One accepted input field. The shape is deliberately small and
// JSON-schema-like so a descriptor can be handed to the agent runtime or the
// UI without any transformation.
export interface ToolField {
  type: 'string' | 'integer' | 'boolean'
  description: string
  required?: boolean
  enum?: readonly string[]
  minimum?: number
  maximum?: number
}

export type ToolInputSchema = Record<string, ToolField>

// The public description of a tool: what it does and which input it accepts.
export interface ToolDescriptor {
  name: string
  description: string
  input: ToolInputSchema
}

// A registered tool: its descriptor, the parser that turns raw input into a
// validated value and the read-only runner.
export interface FinancialTool<Input = unknown, Output = unknown> {
  descriptor: ToolDescriptor
  parse(input: unknown): Input
  run(context: ToolContext, input: Input): Promise<Output>
}

// Raised when a tool call is malformed. It extends `AppError` so a later HTTP
// bridge can map it onto the uniform API envelope without any special casing.
export class ToolError extends AppError {
  constructor(code: string, message: string) {
    super(400, code, message)
    this.name = 'ToolError'
  }
}

export class UnknownToolError extends ToolError {
  constructor(name: string) {
    super('unknown_tool', `The tool "${name}" is not available.`)
    this.name = 'UnknownToolError'
  }
}

// Registry --------------------------------------------------------------------

// Holds the available tools and is the single execution path. The agent runtime
// asks it for the catalogue and calls tools by name; nothing else may run a
// tool directly.
export class ToolRegistry {
  private readonly tools = new Map<string, FinancialTool>()

  constructor(tools: readonly FinancialTool[] = []) {
    for (const tool of tools) {
      this.register(tool)
    }
  }

  register(tool: FinancialTool): void {
    const name = tool.descriptor.name
    if (this.tools.has(name)) {
      throw new Error(`A tool named "${name}" is already registered.`)
    }
    this.tools.set(name, tool)
  }

  // The catalogue the agent runtime and the UI can display.
  list(): ToolDescriptor[] {
    return [...this.tools.values()].map((tool) => tool.descriptor)
  }

  describe(name: string): ToolDescriptor | null {
    return this.tools.get(name)?.descriptor ?? null
  }

  has(name: string): boolean {
    return this.tools.has(name)
  }

  // Validates the raw input and runs the named tool. The generic output type is
  // a caller-side convenience; the registry itself stays type agnostic because
  // it dispatches on the tool name.
  async execute<Output = unknown>(
    context: ToolContext,
    name: string,
    input: unknown,
  ): Promise<Output> {
    const tool = this.tools.get(name)
    if (tool === undefined) {
      throw new UnknownToolError(name)
    }
    const parsed = tool.parse(input)
    return (await tool.run(context, parsed)) as Output
  }
}

// Input helpers ---------------------------------------------------------------
//
// They read values from the untrusted input record the agent supplies and throw
// a `ToolError` with a stable code when a value is missing or malformed, so a
// bad call never reaches a service.

export function asToolInput(input: unknown): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new ToolError('invalid_tool_input', 'Tool input must be a JSON object.')
  }
  return input as Record<string, unknown>
}

function readText(
  record: Record<string, unknown>,
  key: string,
  max: number,
  optional: boolean,
): string | undefined {
  const raw = record[key]
  if (raw === undefined || raw === null) {
    if (optional) return undefined
    throw new ToolError('invalid_tool_input', `"${key}" is required.`)
  }
  if (typeof raw !== 'string') {
    throw new ToolError('invalid_tool_input', `"${key}" must be a string.`)
  }
  const value = raw.trim()
  if (value.length === 0) {
    if (optional) return undefined
    throw new ToolError('invalid_tool_input', `"${key}" must not be empty.`)
  }
  if (value.length > max) {
    throw new ToolError('invalid_tool_input', `"${key}" must be at most ${max} characters long.`)
  }
  return value
}

export function readOptionalString(
  record: Record<string, unknown>,
  key: string,
  max = 200,
): string | undefined {
  return readText(record, key, max, true)
}

export function readRequiredString(
  record: Record<string, unknown>,
  key: string,
  max = 200,
): string {
  const value = readText(record, key, max, false)
  if (value === undefined) {
    // Unreachable: `readText` throws whenever a required value is missing.
    throw new ToolError('invalid_tool_input', `"${key}" is required.`)
  }
  return value
}

// Reads an integer and clamps it into the allowed range. An out-of-range value
// is corrected rather than rejected, so a slightly malformed caller still gets
// a bounded result.
export function readOptionalInteger(
  record: Record<string, unknown>,
  key: string,
  options: { min?: number; max?: number } = {},
): number | undefined {
  const raw = record[key]
  if (raw === undefined || raw === null) return undefined
  const value = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : Number.NaN
  if (!Number.isInteger(value)) {
    throw new ToolError('invalid_tool_input', `"${key}" must be an integer.`)
  }
  const min = options.min ?? Number.MIN_SAFE_INTEGER
  const max = options.max ?? Number.MAX_SAFE_INTEGER
  return Math.min(Math.max(value, min), max)
}

export function readOptionalBoolean(
  record: Record<string, unknown>,
  key: string,
): boolean | undefined {
  const raw = record[key]
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== 'boolean') {
    throw new ToolError('invalid_tool_input', `"${key}" must be a boolean.`)
  }
  return raw
}

export function readOptionalDate(
  record: Record<string, unknown>,
  key: string,
): string | undefined {
  const raw = record[key]
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new ToolError('invalid_tool_input', `"${key}" must be a date in the format YYYY-MM-DD.`)
  }
  return raw
}
