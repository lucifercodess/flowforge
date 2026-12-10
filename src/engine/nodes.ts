import type { CompareOp, FlowNode, Item, NodeConfig, NodeKind } from './types'

/** Reads a value by dotted path, e.g. "customer.city". */
export function getPath(item: Item, path: string): unknown {
  let cur: unknown = item
  for (const key of path.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[key]
  }
  return cur
}

/** Writes a value by dotted path, creating objects on the way. Returns a new item. */
export function setPath(item: Item, path: string, value: unknown): Item {
  const keys = path.split('.')
  const root: Item = structuredClone(item)
  let cur: Record<string, unknown> = root
  keys.forEach((key, i) => {
    if (i === keys.length - 1) {
      cur[key] = value
    } else {
      if (typeof cur[key] !== 'object' || cur[key] === null) cur[key] = {}
      cur = cur[key] as Record<string, unknown>
    }
  })
  return root
}

/** Replaces {{path}} placeholders with values from the item. */
export function interpolate(template: string, item: Item): unknown {
  const whole = /^\{\{\s*([\w.]+)\s*\}\}$/.exec(template)
  if (whole) return getPath(item, whole[1]) // keep the original type for a lone placeholder
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, p: string) => {
    const v = getPath(item, p)
    return v === undefined || v === null ? '' : String(v)
  })
}

function operand(raw: string, item: Item): number {
  const t = raw.trim()
  const v = t.startsWith('{{') ? interpolate(t, item) : t
  const n = Number(v)
  if (Number.isNaN(n)) throw new Error(`"${raw}" is not a number`)
  return n
}

export function compare(value: unknown, op: CompareOp, target: string): boolean {
  switch (op) {
    case 'exists':
      return value !== undefined && value !== null && value !== ''
    case 'equals':
      return String(value) === target
    case 'not_equals':
      return String(value) !== target
    case 'contains':
      return String(value ?? '').toLowerCase().includes(target.toLowerCase())
    case 'gt':
    case 'lt': {
      const a = Number(value)
      const b = Number(target)
      if (Number.isNaN(a) || Number.isNaN(b)) return false
      return op === 'gt' ? a > b : a < b
    }
  }
}

type Handler<K extends NodeKind> = (config: NodeConfig[K], items: Item[]) => Record<string, Item[]>

const handlers: { [K in NodeKind]: Handler<K> } = {
  trigger: (config) => {
    let parsed: unknown
    try {
      parsed = JSON.parse(config.items || '[]')
    } catch {
      throw new Error('Trigger data is not valid JSON')
    }
    const list = Array.isArray(parsed) ? parsed : [parsed]
    if (!list.every((x) => x && typeof x === 'object' && !Array.isArray(x))) {
      throw new Error('Trigger data must be an object or a list of objects')
    }
    return { out: list as Item[] }
  },
  set: (config, items) => {
    if (!config.field) throw new Error('Set field needs a field name')
    return { out: items.map((it) => setPath(it, config.field, interpolate(config.value, it))) }
  },
  math: (config, items) => {
    if (!config.field) throw new Error('Math needs a result field')
    return {
      out: items.map((it) => {
        const a = operand(config.left, it)
        const b = operand(config.right, it)
        if (config.op === '/' && b === 0) throw new Error('Division by zero')
        const result = config.op === '+' ? a + b : config.op === '-' ? a - b : config.op === '*' ? a * b : a / b
        return setPath(it, config.field, result)
      }),
    }
  },
  condition: (config, items) => {
    const yes: Item[] = []
    const no: Item[] = []
    for (const it of items) (compare(getPath(it, config.field), config.op, config.value) ? yes : no).push(it)
    return { true: yes, false: no }
  },
  filter: (config, items) => ({
    out: items.filter((it) => compare(getPath(it, config.field), config.op, config.value)),
  }),
  sort: (config, items) => {
    const dir = config.direction === 'desc' ? -1 : 1
    const sorted = [...items].sort((a, b) => {
      const x = getPath(a, config.field)
      const y = getPath(b, config.field)
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir
      return String(x ?? '').localeCompare(String(y ?? '')) * dir
    })
    return { out: sorted }
  },
  log: (_config, items) => ({ out: items }),
}

export function runNode(node: FlowNode, items: Item[]): Record<string, Item[]> {
  const handler = handlers[node.kind] as Handler<NodeKind>
  return handler(node.config, items)
}

export function defaultConfig<K extends NodeKind>(kind: K): NodeConfig[K] {
  const defaults: NodeConfig = {
    trigger: { items: '[{"name": "Example", "amount": 10}]' },
    set: { field: 'status', value: 'new' },
    math: { field: 'total', left: '{{amount}}', op: '*', right: '2' },
    condition: { field: 'amount', op: 'gt', value: '100' },
    filter: { field: 'status', op: 'exists', value: '' },
    sort: { field: 'amount', direction: 'desc' },
    log: { label: 'Output' },
  }
  return defaults[kind]
}
