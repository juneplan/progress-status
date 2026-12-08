import { expect, test } from 'claude-code/testing'

const PLAN = 'mcp__ccd_turn__update_plan'
const step = (status: string) => ({ content: 'step', status })

test('the plan tool moves the task percentage', async ($, on) => {
  const seen: (string | undefined)[] = []
  on('ui.status', (_, e) => {
    seen.push(e.text)

    return { value: undefined }
  })
  on('tool.call', () => ({ result: 'ok' }))

  await $.tool.call({
    tool: PLAN,
    items: [step('in_progress'), step('pending'), step('pending'), step('pending')],
  })
  await $.tool.call({ tool: PLAN, advance: true })
  await $.tool.call({ tool: PLAN, done: [2], start: 3 })
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'done' })

  expect(seen.map(text => text?.split(' · ')[0])).toEqual([
    '작업 0% (0/4)',
    '작업 25% (1/4)',
    '작업 50% (2/4)',
    '작업 100% (4/4)',
  ])
})

test('the terminal task tools move the task percentage', async ($, on) => {
  const seen: (string | undefined)[] = []
  on('ui.status', (_, e) => {
    seen.push(e.text)

    return { value: undefined }
  })
  let created = 0
  on('tool.call', (_, e) => {
    if (e.tool === 'TaskCreate') {
      created += 1

      return { result: { task: { id: String(created), subject: e.subject } } }
    }
    if (e.tool === 'TaskUpdate') {
      return {
        result: { success: e.taskId !== '99', taskId: e.taskId, updatedFields: [] },
      }
    }

    return { result: { oldTodos: [], newTodos: [] } }
  })

  await $.tool.call({ tool: 'TaskCreate', subject: 'a', description: 'a' })
  await $.tool.call({ tool: 'TaskCreate', subject: 'b', description: 'b' })
  await $.tool.call({ tool: 'TaskUpdate', taskId: '1', status: 'completed' })
  // A failed update and a subagent's own todo list change nothing.
  await $.tool.call({ tool: 'TaskUpdate', taskId: '99', status: 'completed' })
  await $.tool.call({
    tool: 'TodoWrite',
    agentId: 'a1',
    todos: [{ content: 'x', status: 'pending', activeForm: 'x' }],
  })
  await $.tool.call({ tool: 'TaskUpdate', taskId: '2', status: 'deleted' })

  expect(seen).toEqual([
    '작업 0% (0/1)',
    '작업 0% (0/2)',
    '작업 50% (1/2)',
    '작업 100% (1/1)',
  ])
})

test('a blocked wrap-up keeps the figure and /clear removes it', async ($, on) => {
  const seen: (string | undefined)[] = []
  on('ui.status', (_, e) => {
    seen.push(e.text)

    return { value: undefined }
  })
  on('tool.call', () => ({ result: 'ok' }))
  on('session.end', () => ({ sessionId: 's' }))

  await $.tool.call({ tool: PLAN, items: [step('completed'), step('in_progress')] })
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'waiting', blocked: true })
  await $.session.end({ reason: 'clear', sessionId: 's', resume: { id: 's' } })

  expect(seen).toEqual(['작업 50% (1/2)', undefined])
})
