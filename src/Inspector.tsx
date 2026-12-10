import type { CompareOp, FlowNode } from './engine/types'
import { KIND_LABELS } from './engine/types'

const OPS: [CompareOp, string][] = [
  ['equals', 'equals'],
  ['not_equals', 'does not equal'],
  ['gt', 'is greater than'],
  ['lt', 'is less than'],
  ['contains', 'contains'],
  ['exists', 'is not empty'],
]

interface Props {
  node: FlowNode
  onChange: (node: FlowNode) => void
  onDelete: () => void
}

function Field(props: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{props.label}</span>
      {props.children}
    </label>
  )
}

export function Inspector({ node, onChange, onDelete }: Props) {
  // Each branch narrows the node type, so config updates stay type-safe.
  const body = (() => {
    switch (node.kind) {
      case 'trigger':
        return (
          <Field label="Input items (JSON)">
            <textarea
              rows={10}
              value={node.config.items}
              onChange={(e) => onChange({ ...node, config: { items: e.target.value } })}
            />
          </Field>
        )
      case 'set':
        return (
          <>
            <Field label="Field">
              <input value={node.config.field} onChange={(e) => onChange({ ...node, config: { ...node.config, field: e.target.value } })} />
            </Field>
            <Field label="Value (use {{field}} to copy values)">
              <input value={node.config.value} onChange={(e) => onChange({ ...node, config: { ...node.config, value: e.target.value } })} />
            </Field>
          </>
        )
      case 'math':
        return (
          <>
            <Field label="Result field">
              <input value={node.config.field} onChange={(e) => onChange({ ...node, config: { ...node.config, field: e.target.value } })} />
            </Field>
            <div className="row">
              <input value={node.config.left} onChange={(e) => onChange({ ...node, config: { ...node.config, left: e.target.value } })} />
              <select
                value={node.config.op}
                onChange={(e) => onChange({ ...node, config: { ...node.config, op: e.target.value as '+' | '-' | '*' | '/' } })}
              >
                {['+', '-', '*', '/'].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
              <input value={node.config.right} onChange={(e) => onChange({ ...node, config: { ...node.config, right: e.target.value } })} />
            </div>
          </>
        )
      case 'condition':
      case 'filter': {
        const c = node.config
        const set = (patch: Partial<typeof c>) => onChange({ ...node, config: { ...c, ...patch } } as FlowNode)
        return (
          <>
            <Field label="Field">
              <input value={c.field} onChange={(e) => set({ field: e.target.value })} />
            </Field>
            <Field label="Rule">
              <select value={c.op} onChange={(e) => set({ op: e.target.value as CompareOp })}>
                {OPS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            {c.op !== 'exists' && (
              <Field label="Value">
                <input value={c.value} onChange={(e) => set({ value: e.target.value })} />
              </Field>
            )}
          </>
        )
      }
      case 'sort':
        return (
          <>
            <Field label="Field">
              <input value={node.config.field} onChange={(e) => onChange({ ...node, config: { ...node.config, field: e.target.value } })} />
            </Field>
            <Field label="Direction">
              <select
                value={node.config.direction}
                onChange={(e) => onChange({ ...node, config: { ...node.config, direction: e.target.value as 'asc' | 'desc' } })}
              >
                <option value="asc">Ascending</option>
                <option value="desc">Descending</option>
              </select>
            </Field>
          </>
        )
      case 'log':
        return (
          <Field label="Label">
            <input value={node.config.label} onChange={(e) => onChange({ ...node, config: { label: e.target.value } })} />
          </Field>
        )
    }
  })()

  return (
    <div className="inspector">
      <div className="inspector-kind">{KIND_LABELS[node.kind]}</div>
      <Field label="Step name">
        <input value={node.name} onChange={(e) => onChange({ ...node, name: e.target.value })} />
      </Field>
      {body}
      <button className="danger" onClick={onDelete}>
        Delete step
      </button>
    </div>
  )
}
