export type Item = Record<string, unknown>

export type NodeKind = 'trigger' | 'set' | 'math' | 'condition' | 'filter' | 'sort' | 'log'

export interface NodeConfig {
  trigger: { items: string } // JSON array typed by the user
  set: { field: string; value: string } // value may use {{field}} placeholders
  math: { field: string; left: string; op: '+' | '-' | '*' | '/'; right: string }
  condition: { field: string; op: CompareOp; value: string }
  filter: { field: string; op: CompareOp; value: string }
  sort: { field: string; direction: 'asc' | 'desc' }
  log: { label: string }
}

export type CompareOp = 'equals' | 'not_equals' | 'gt' | 'lt' | 'contains' | 'exists'

export type FlowNode = {
  [K in NodeKind]: {
    id: string
    kind: K
    name: string
    x: number
    y: number
    config: NodeConfig[K]
  }
}[NodeKind]

export interface Edge {
  id: string
  from: string
  fromPort: string // "out", or "true" / "false" for conditions
  to: string
}

export interface Workflow {
  id: string
  name: string
  nodes: FlowNode[]
  edges: Edge[]
}

export interface StepLog {
  nodeId: string
  nodeName: string
  kind: NodeKind
  inputCount: number
  outputs: Record<string, Item[]>
  durationMs: number
  error?: string
}

export interface RunResult {
  ok: boolean
  startedAt: number
  finishedAt: number
  steps: StepLog[]
  error?: string
}

export const OUTPUT_PORTS: Record<NodeKind, string[]> = {
  trigger: ['out'],
  set: ['out'],
  math: ['out'],
  condition: ['true', 'false'],
  filter: ['out'],
  sort: ['out'],
  log: ['out'],
}

export const HAS_INPUT: Record<NodeKind, boolean> = {
  trigger: false,
  set: true,
  math: true,
  condition: true,
  filter: true,
  sort: true,
  log: true,
}

export const KIND_LABELS: Record<NodeKind, string> = {
  trigger: 'Manual trigger',
  set: 'Set field',
  math: 'Math',
  condition: 'If / else',
  filter: 'Filter',
  sort: 'Sort',
  log: 'Log',
}
