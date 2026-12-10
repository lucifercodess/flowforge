import type { Workflow } from './engine/types'

const KEY = 'flowforge:workflow:v1'

export function loadWorkflow(): Workflow {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const wf = JSON.parse(raw) as Workflow
      if (Array.isArray(wf.nodes) && Array.isArray(wf.edges)) return wf
    }
  } catch {
    // Fall back to the sample below.
  }
  return sampleWorkflow()
}

export function saveWorkflow(wf: Workflow) {
  try {
    localStorage.setItem(KEY, JSON.stringify(wf))
  } catch {
    // Ignore storage errors; the workflow stays in memory.
  }
}

export function sampleWorkflow(): Workflow {
  return {
    id: 'sample',
    name: 'Order triage',
    nodes: [
      {
        id: 'n1',
        kind: 'trigger',
        name: 'New orders',
        x: 20,
        y: 160,
        config: {
          items: JSON.stringify(
            [
              { order: 'A-100', qty: 2, price: 30 },
              { order: 'A-101', qty: 10, price: 25 },
              { order: 'A-102', qty: 1, price: 12 },
            ],
            null,
            2,
          ),
        },
      },
      { id: 'n2', kind: 'math', name: 'Order total', x: 215, y: 160, config: { field: 'total', left: '{{qty}}', op: '*', right: '{{price}}' } },
      { id: 'n3', kind: 'condition', name: 'Large order?', x: 410, y: 160, config: { field: 'total', op: 'gt', value: '100' } },
      { id: 'n4', kind: 'set', name: 'Flag for review', x: 605, y: 60, config: { field: 'status', value: 'review {{order}}' } },
      { id: 'n5', kind: 'set', name: 'Auto approve', x: 605, y: 260, config: { field: 'status', value: 'approved' } },
      { id: 'n6', kind: 'sort', name: 'Biggest first', x: 800, y: 160, config: { field: 'total', direction: 'desc' } },
    ],
    edges: [
      { id: 'e1', from: 'n1', fromPort: 'out', to: 'n2' },
      { id: 'e2', from: 'n2', fromPort: 'out', to: 'n3' },
      { id: 'e3', from: 'n3', fromPort: 'true', to: 'n4' },
      { id: 'e4', from: 'n3', fromPort: 'false', to: 'n5' },
      { id: 'e5', from: 'n4', fromPort: 'out', to: 'n6' },
      { id: 'e6', from: 'n5', fromPort: 'out', to: 'n6' },
    ],
  }
}
