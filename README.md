# Flowforge

A visual workflow builder for the browser, in the style of n8n or Zapier. Built with React, TypeScript and Vite.

## What works today

- A canvas where you add steps, drag them around and connect them with wires
- Step types: manual trigger with JSON input, set field, math, if / else (two outputs), filter, sort and log
- `{{field}}` placeholders and dotted paths (`customer.city`) in step settings
- Checks before running: exactly one trigger, every step connected, no loops
- An execution engine (`src/engine`) that orders steps topologically, passes items along each wire, merges items where wires join and stops at the first failing step
- A run log with each step's input count, output items and errors
- The workflow is saved in `localStorage`, and a sample "order triage" workflow loads the first time

## Run it

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # engine tests
npm run build
```

## Project layout

```
src/
  engine/
    types.ts     workflow, step and run types
    nodes.ts     what each step type does
    run.ts       validation, ordering and execution
  Inspector.tsx  settings panel for the selected step
  App.tsx        canvas, wiring and run log
  storage.ts     persistence and the sample workflow
```

## Known limits

- Runs happen once, on demand, in the browser. There is no scheduling, webhooks or background running.
- No retries, loops or error branches.
- No undo, zoom or multi-select on the canvas.
- Only one workflow at a time, and no run history beyond the last run.
