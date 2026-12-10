import { useEffect, useRef, useState } from 'react'
import { defaultConfig } from './engine/nodes'
import { runWorkflow, validate } from './engine/run'
import { HAS_INPUT, KIND_LABELS, OUTPUT_PORTS, type FlowNode, type NodeKind, type RunResult, type Workflow } from './engine/types'
import { Inspector } from './Inspector'
import { loadWorkflow, saveWorkflow, sampleWorkflow } from './storage'

const NODE_W = 160
const NODE_H = 64

let seq = 0
const uid = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`

function portPos(node: FlowNode, port: string | null): { x: number; y: number } {
  if (port === null) return { x: node.x, y: node.y + NODE_H / 2 }
  const ports = OUTPUT_PORTS[node.kind]
  const i = ports.indexOf(port)
  return { x: node.x + NODE_W, y: node.y + (NODE_H * (i + 1)) / (ports.length + 1) }
}

function curve(a: { x: number; y: number }, b: { x: number; y: number }) {
  const dx = Math.max(40, Math.abs(b.x - a.x) / 2)
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`
}

export default function App() {
  const [wf, setWf] = useState<Workflow>(loadWorkflow)
  const [selected, setSelected] = useState<string | null>(null)
  const [pending, setPending] = useState<{ from: string; port: string } | null>(null)
  const [mouse, setMouse] = useState({ x: 0, y: 0 })
  const [run, setRun] = useState<RunResult | null>(null)
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null)
  const canvasRef = useRef<HTMLDivElement>(null)

  useEffect(() => saveWorkflow(wf), [wf])

  const issues = validate(wf)
  const selectedNode = wf.nodes.find((n) => n.id === selected) ?? null
  const stepFor = (id: string) => run?.steps.find((s) => s.nodeId === id)

  function toCanvas(e: { clientX: number; clientY: number }) {
    const r = canvasRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left + canvasRef.current!.scrollLeft, y: e.clientY - r.top + canvasRef.current!.scrollTop }
  }

  function addNode(kind: NodeKind) {
    if (kind === 'trigger' && wf.nodes.some((n) => n.kind === 'trigger')) {
      alert('A workflow can only have one trigger.')
      return
    }
    const node = {
      id: uid('n'),
      kind,
      name: KIND_LABELS[kind],
      x: 80 + (wf.nodes.length % 5) * 40,
      y: 380 + (wf.nodes.length % 5) * 30,
      config: defaultConfig(kind),
    } as FlowNode
    setWf((w) => ({ ...w, nodes: [...w.nodes, node] }))
    setSelected(node.id)
  }

  function connect(to: string) {
    if (!pending || pending.from === to) return setPending(null)
    setWf((w) => {
      const exists = w.edges.some((e) => e.from === pending.from && e.fromPort === pending.port && e.to === to)
      if (exists) return w
      return { ...w, edges: [...w.edges, { id: uid('e'), from: pending.from, fromPort: pending.port, to }] }
    })
    setPending(null)
  }

  function updateNode(node: FlowNode) {
    setWf((w) => ({ ...w, nodes: w.nodes.map((n) => (n.id === node.id ? node : n)) }))
  }

  function deleteNode(id: string) {
    setWf((w) => ({ ...w, nodes: w.nodes.filter((n) => n.id !== id), edges: w.edges.filter((e) => e.from !== id && e.to !== id) }))
    setSelected(null)
  }

  return (
    <div className="app">
      <header className="toolbar">
        <strong>Flowforge</strong>
        <input className="wf-name" value={wf.name} onChange={(e) => setWf({ ...wf, name: e.target.value })} />
        <div className="add">
          {(Object.keys(KIND_LABELS) as NodeKind[]).map((k) => (
            <button key={k} onClick={() => addNode(k)}>
              + {KIND_LABELS[k]}
            </button>
          ))}
        </div>
        <button className="primary" onClick={() => setRun(runWorkflow(wf))}>
          ▶ Run
        </button>
        <button
          onClick={() => {
            if (confirm('Replace this workflow with the sample?')) {
              setWf(sampleWorkflow())
              setRun(null)
            }
          }}
        >
          Reset
        </button>
      </header>

      <div className="main">
        <div
          className="canvas"
          ref={canvasRef}
          onPointerMove={(e) => {
            const p = toCanvas(e)
            setMouse(p)
            if (drag.current) {
              const { id, dx, dy } = drag.current
              setWf((w) => ({
                ...w,
                nodes: w.nodes.map((n) => (n.id === id ? { ...n, x: Math.max(0, p.x - dx), y: Math.max(0, p.y - dy) } : n)),
              }))
            }
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) {
              setSelected(null)
              setPending(null)
            }
          }}
        >
          <svg className="wires">
            {wf.edges.map((e) => {
              const a = wf.nodes.find((n) => n.id === e.from)
              const b = wf.nodes.find((n) => n.id === e.to)
              if (!a || !b) return null
              return (
                <g key={e.id} className="wire" onClick={() => setWf((w) => ({ ...w, edges: w.edges.filter((x) => x.id !== e.id) }))}>
                  <path d={curve(portPos(a, e.fromPort), portPos(b, null))} className="hit" />
                  <path d={curve(portPos(a, e.fromPort), portPos(b, null))} />
                </g>
              )
            })}
            {pending &&
              (() => {
                const a = wf.nodes.find((n) => n.id === pending.from)
                return a ? <path className="pending" d={curve(portPos(a, pending.port), mouse)} /> : null
              })()}
          </svg>

          {wf.nodes.map((n) => {
            const step = stepFor(n.id)
            const hasIssue = issues.some((i) => i.nodeId === n.id)
            return (
              <div
                key={n.id}
                className={['node', `kind-${n.kind}`, selected === n.id ? 'selected' : '', step?.error ? 'failed' : step ? 'ran' : '', hasIssue ? 'warn' : ''].join(' ')}
                style={{ left: n.x, top: n.y, width: NODE_W, height: NODE_H }}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  setSelected(n.id)
                  const p = toCanvas(e)
                  drag.current = { id: n.id, dx: p.x - n.x, dy: p.y - n.y }
                }}
              >
                {HAS_INPUT[n.kind] && (
                  <button
                    className={`port in ${pending ? 'armed' : ''}`}
                    title="Input"
                    onPointerDown={(e) => {
                      e.stopPropagation()
                      connect(n.id)
                    }}
                  />
                )}
                <div className="node-kind">{KIND_LABELS[n.kind]}</div>
                <div className="node-name">{n.name}</div>
                {step && !step.error && (
                  <div className="node-count">
                    {Object.entries(step.outputs)
                      .map(([p, items]) => (OUTPUT_PORTS[n.kind].length > 1 ? `${p}: ${items.length}` : `${items.length} ${items.length === 1 ? 'item' : 'items'}`))
                      .join(' · ')}
                  </div>
                )}
                {OUTPUT_PORTS[n.kind].map((port, i, all) => (
                  <button
                    key={port}
                    className={`port out port-${port}`}
                    title={`Output: ${port}`}
                    style={{ top: (NODE_H * (i + 1)) / (all.length + 1) - 6 }}
                    onPointerDown={(e) => {
                      e.stopPropagation()
                      setPending({ from: n.id, port })
                    }}
                  >
                    {all.length > 1 ? <span>{port}</span> : null}
                  </button>
                ))}
              </div>
            )
          })}
          {pending && <div className="hint-bar">Click a step's left dot to connect, or click empty space to cancel.</div>}
        </div>

        <aside className="side">
          {selectedNode ? (
            <Inspector node={selectedNode} onChange={updateNode} onDelete={() => deleteNode(selectedNode.id)} />
          ) : (
            <p className="muted">Select a step to edit it. Drag from a right dot to a left dot to connect steps. Click a connection to remove it.</p>
          )}

          {issues.length > 0 && (
            <div className="issues">
              <h3>Problems</h3>
              <ul>
                {issues.map((i, k) => (
                  <li key={k}>{i.message}</li>
                ))}
              </ul>
            </div>
          )}

          {run && (
            <div className="run">
              <h3>
                Last run: {run.ok ? 'succeeded' : 'failed'} in {run.finishedAt - run.startedAt} ms
              </h3>
              {run.error && <p className="error">{run.error}</p>}
              {run.steps.map((s) => (
                <details key={s.nodeId} open={s.nodeId === selected}>
                  <summary>
                    {s.error ? '✕' : '✓'} {s.nodeName} <span className="muted">({s.inputCount} in)</span>
                  </summary>
                  {s.error ? <p className="error">{s.error}</p> : <pre>{JSON.stringify(s.outputs, null, 2)}</pre>}
                </details>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
