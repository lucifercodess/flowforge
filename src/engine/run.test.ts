import { describe, expect, it } from 'vitest'
import { interpolate, setPath } from './nodes'
import { hasCycle, runWorkflow, validate } from './run'
import type { FlowNode, Workflow } from './types'

const trigger = (items: unknown[]): FlowNode => ({
  id: 't',
  kind: 'trigger',
  name: 'Start',
  x: 0,
  y: 0,
  config: { items: JSON.stringify(items) },
})

function wf(nodes: FlowNode[], edges: [string, string, string?][]): Workflow {
  return {
    id: 'w',
    name: 'test',
    nodes,
    edges: edges.map(([from, to, port], i) => ({ id: `e${i}`, from, to, fromPort: port ?? 'out' })),
  }
}

describe('helpers', () => {
  it('reads and writes nested fields', () => {
    expect(setPath({ a: 1 }, 'b.c', 2)).toEqual({ a: 1, b: { c: 2 } })
    expect(interpolate('Hi {{user.name}}!', { user: { name: 'Sam' } })).toBe('Hi Sam!')
    expect(interpolate('{{n}}', { n: 5 })).toBe(5)
  })
})

describe('runWorkflow', () => {
  it('passes items through a chain', () => {
    const result = runWorkflow(
      wf(
        [
          trigger([{ amount: 2 }, { amount: 5 }]),
          { id: 'm', kind: 'math', name: 'Double', x: 0, y: 0, config: { field: 'total', left: '{{amount}}', op: '*', right: '2' } },
          { id: 's', kind: 'sort', name: 'Sort', x: 0, y: 0, config: { field: 'total', direction: 'desc' } },
        ],
        [
          ['t', 'm'],
          ['m', 's'],
        ],
      ),
    )
    expect(result.ok).toBe(true)
    expect(result.steps.at(-1)!.outputs.out.map((i) => i.total)).toEqual([10, 4])
  })

  it('routes items down both branches of a condition', () => {
    const result = runWorkflow(
      wf(
        [
          trigger([{ v: 1 }, { v: 50 }, { v: 200 }]),
          { id: 'c', kind: 'condition', name: 'Big?', x: 0, y: 0, config: { field: 'v', op: 'gt', value: '10' } },
          { id: 'yes', kind: 'set', name: 'Big', x: 0, y: 0, config: { field: 'size', value: 'big' } },
          { id: 'no', kind: 'set', name: 'Small', x: 0, y: 0, config: { field: 'size', value: 'small' } },
        ],
        [
          ['t', 'c'],
          ['c', 'yes', 'true'],
          ['c', 'no', 'false'],
        ],
      ),
    )
    const byName = Object.fromEntries(result.steps.map((s) => [s.nodeName, s.outputs.out?.length]))
    expect(byName).toMatchObject({ Big: 2, Small: 1 })
  })

  it('stops at a failing step and reports it', () => {
    const result = runWorkflow(
      wf(
        [
          trigger([{ a: 1 }]),
          { id: 'm', kind: 'math', name: 'Divide', x: 0, y: 0, config: { field: 'r', left: '{{a}}', op: '/', right: '0' } },
        ],
        [['t', 'm']],
      ),
    )
    expect(result.ok).toBe(false)
    expect(result.error).toContain('Division by zero')
  })

  it('rejects loops and unconnected steps', () => {
    const looped = wf(
      [
        trigger([{}]),
        { id: 'a', kind: 'log', name: 'A', x: 0, y: 0, config: { label: '' } },
        { id: 'b', kind: 'log', name: 'B', x: 0, y: 0, config: { label: '' } },
      ],
      [
        ['t', 'a'],
        ['a', 'b'],
        ['b', 'a'],
      ],
    )
    expect(hasCycle(looped)).toBe(true)
    expect(runWorkflow(looped).ok).toBe(false)

    const loose = wf([trigger([{}]), { id: 'x', kind: 'log', name: 'Loose', x: 0, y: 0, config: { label: '' } }], [])
    expect(validate(loose).map((i) => i.message)).toContain('"Loose" is not connected to anything before it.')
  })

  it('reports bad trigger JSON', () => {
    const bad: FlowNode = { id: 't', kind: 'trigger', name: 'Start', x: 0, y: 0, config: { items: '{oops' } }
    const w = wf([bad], [])
    expect(runWorkflow(w).error).toContain('not valid JSON')
  })
})
