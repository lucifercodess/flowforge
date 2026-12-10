import { runNode } from './nodes'
import { HAS_INPUT, type FlowNode, type Item, type RunResult, type StepLog, type Workflow } from './types'

export interface ValidationIssue {
  nodeId?: string
  message: string
}

/** Checks the graph before running: one trigger, no cycles, no dangling inputs. */
export function validate(wf: Workflow): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const triggers = wf.nodes.filter((n) => n.kind === 'trigger')
  if (triggers.length === 0) issues.push({ message: 'Add a trigger to start the workflow.' })
  if (triggers.length > 1) issues.push({ message: 'A workflow can only have one trigger.' })

  const ids = new Set(wf.nodes.map((n) => n.id))
  for (const e of wf.edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) issues.push({ message: `Connection ${e.id} points to a missing step.` })
  }
  for (const n of wf.nodes) {
    if (HAS_INPUT[n.kind] && !wf.edges.some((e) => e.to === n.id)) {
      issues.push({ nodeId: n.id, message: `"${n.name}" is not connected to anything before it.` })
    }
  }
  if (hasCycle(wf)) issues.push({ message: 'The workflow has a loop. Loops are not supported yet.' })
  return issues
}

export function hasCycle(wf: Workflow): boolean {
  const state = new Map<string, 'visiting' | 'done'>()
  const visit = (id: string): boolean => {
    const s = state.get(id)
    if (s === 'visiting') return true
    if (s === 'done') return false
    state.set(id, 'visiting')
    for (const e of wf.edges) if (e.from === id && visit(e.to)) return true
    state.set(id, 'done')
    return false
  }
  return wf.nodes.some((n) => visit(n.id))
}

/** Orders nodes so every node comes after the nodes that feed it (Kahn's algorithm). */
export function topoOrder(wf: Workflow): FlowNode[] {
  const indegree = new Map(wf.nodes.map((n) => [n.id, 0]))
  for (const e of wf.edges) indegree.set(e.to, (indegree.get(e.to) ?? 0) + 1)
  const queue = wf.nodes.filter((n) => indegree.get(n.id) === 0)
  const order: FlowNode[] = []
  while (queue.length) {
    const n = queue.shift()!
    order.push(n)
    for (const e of wf.edges.filter((x) => x.from === n.id)) {
      const d = indegree.get(e.to)! - 1
      indegree.set(e.to, d)
      if (d === 0) queue.push(wf.nodes.find((x) => x.id === e.to)!)
    }
  }
  return order
}

/**
 * Runs the workflow once. Items flow along connections; a step with several
 * incoming connections receives all of their items joined together.
 * The run stops at the first step that throws.
 */
export function runWorkflow(wf: Workflow): RunResult {
  const startedAt = Date.now()
  const issues = validate(wf)
  if (issues.length) {
    return { ok: false, startedAt, finishedAt: Date.now(), steps: [], error: issues.map((i) => i.message).join(' ') }
  }

  const outputs = new Map<string, Record<string, Item[]>>()
  const steps: StepLog[] = []

  for (const node of topoOrder(wf)) {
    const incoming = wf.edges.filter((e) => e.to === node.id)
    const input = incoming.flatMap((e) => outputs.get(e.from)?.[e.fromPort] ?? [])
    // Skip steps on a branch that received nothing, except the trigger.
    if (node.kind !== 'trigger' && input.length === 0) {
      outputs.set(node.id, {})
      continue
    }
    const t0 = performance.now()
    try {
      const out = runNode(node, input)
      outputs.set(node.id, out)
      steps.push({
        nodeId: node.id,
        nodeName: node.name,
        kind: node.kind,
        inputCount: input.length,
        outputs: out,
        durationMs: performance.now() - t0,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      steps.push({
        nodeId: node.id,
        nodeName: node.name,
        kind: node.kind,
        inputCount: input.length,
        outputs: {},
        durationMs: performance.now() - t0,
        error: message,
      })
      return { ok: false, startedAt, finishedAt: Date.now(), steps, error: `"${node.name}" failed: ${message}` }
    }
  }
  return { ok: true, startedAt, finishedAt: Date.now(), steps }
}
