import type { Register } from 'claude-code'

type Status = 'pending' | 'in_progress' | 'completed'
type Tasks = ReadonlyMap<string, Status>
type Ran = { deny?: string; isError?: boolean }

const PLAN_TOOL = 'mcp__ccd_turn__update_plan'
const WRAP_UP_TOOL = 'mcp__ccd_turn__wrap_up'

const isStatus = (value: unknown): value is Status =>
  value === 'pending' || value === 'in_progress' || value === 'completed'

const isOk = (ran: Ran) => ran.deny === undefined && ran.isError !== true

// Keys are 1-based so update_plan's `done` and `start` numbers index directly.
const fromList = (items: unknown): Tasks | undefined =>
  Array.isArray(items)
    ? new Map(
        items.map((item, i) => [
          String(i + 1),
          isStatus(item?.status) ? item.status : 'pending',
        ]),
      )
    : undefined

const setFirst = (tasks: Tasks, from: Status, to: Status): Tasks => {
  const key = [...tasks].find(([, status]) => status === from)?.[0]

  return key === undefined ? tasks : new Map(tasks).set(key, to)
}

const setKnown = (tasks: Tasks, key: unknown, to: Status): Tasks =>
  tasks.has(String(key)) ? new Map(tasks).set(String(key), to) : tasks

const applyPlan = (tasks: Tasks, input: Record<string, unknown>): Tasks => {
  const listed = fromList(input.items)
  if (listed) {
    return listed
  }

  const advanced =
    input.advance === true
      ? setFirst(setFirst(tasks, 'in_progress', 'completed'), 'pending', 'in_progress')
      : tasks
  const done = Array.isArray(input.done) ? input.done : []
  const finished = done.reduce<Tasks>((acc, n) => setKnown(acc, n, 'completed'), advanced)

  return setKnown(finished, input.start, 'in_progress')
}

const statusLine = (tasks: Tasks, contextPercent?: number) => {
  const done = [...tasks.values()].filter(status => status === 'completed').length
  const parts = [
    tasks.size > 0 && `작업 ${Math.round((done / tasks.size) * 100)}% (${done}/${tasks.size})`,
    contextPercent !== undefined && `컨텍스트 ${contextPercent}%`,
  ].filter(part => part !== false)

  return parts.length > 0 ? parts.join(' · ') : undefined
}

export const register: Register = on => {
  // shortcut: kept in module variables, so the task figure resets when the mod reloads; move to $.state if that matters
  let tasks: Tasks = new Map()
  let contextPercent: number | undefined

  const line = (next: Tasks = tasks) => {
    tasks = next

    return statusLine(tasks, contextPercent)
  }

  on('session.start', async ($, e, next) => {
    contextPercent = (await $.session.usage()).context.percent
    $.ui.status(line())

    return next(e)
  })

  on('session.measure', ($, e, next) => {
    contextPercent = e.context.percent
    $.ui.status(line())

    return next(e)
  })

  // /clear ends the session without a new session.start, so the old figures go here.
  on('session.end', ($, e, next) => {
    contextPercent = undefined
    $.ui.status(line(new Map()))

    return next(e)
  })

  // The desktop app's task list
  on('tool.call', { tool: PLAN_TOOL }, async ($, e, next) => {
    const ran = await next(e)
    if (isOk(ran)) {
      $.ui.status(line(applyPlan(tasks, e)))
    }

    return ran
  })

  on('tool.call', { tool: WRAP_UP_TOOL }, async ($, e, next) => {
    const ran = await next(e)
    // A blocked wrap-up stops mid-plan to wait for the user; the list is not finished.
    if (isOk(ran) && e.blocked !== true) {
      $.ui.status(line(new Map([...tasks.keys()].map(key => [key, 'completed']))))
    }

    return ran
  })

  // The terminal's task list
  on('tool.call', { tool: 'TodoWrite' }, async ($, e, next) => {
    const ran = await next(e)
    // A subagent keeps a todo list of its own; only the main loop's is shown.
    if (isOk(ran) && e.agentId === undefined) {
      $.ui.status(line(fromList(e.todos)))
    }

    return ran
  })

  on('tool.call', { tool: 'TaskCreate' }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny === undefined && ran.isError !== true) {
      $.ui.status(line(new Map(tasks).set(ran.result.task.id, 'pending')))
    }

    return ran
  })

  on('tool.call', { tool: 'TaskUpdate' }, async ($, e, next) => {
    const ran = await next(e)
    // An unknown task id comes back as a plain result with `success: false`.
    if (
      ran.deny !== undefined ||
      ran.isError === true ||
      !ran.result.success ||
      e.status === undefined
    ) {
      return ran
    }

    const rest = new Map(tasks)
    if (e.status === 'deleted') {
      rest.delete(e.taskId)
    } else {
      rest.set(e.taskId, e.status)
    }
    $.ui.status(line(rest))

    return ran
  })
}
