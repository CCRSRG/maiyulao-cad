import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { JSDOM } from 'jsdom'

// React looks for these when it loads, so everything with React in it is loaded after them.
const { window } = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' })
Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query')
const { useHistory } = await import('./useHistory.ts')
const { useEditing } = await import('./useEditing.ts')
const { I18nContext } = await import('../../i18n/useI18n.ts')
const { en } = await import('../../i18n/en.ts')

const calls: { url: string; answer: (body: object, status?: number) => Promise<void> }[] = []
globalThis.fetch = ((url: string, init: RequestInit) =>
  new Promise((resolve) => calls.push({
    url: `${init?.method ?? 'GET'} ${url}`,
    answer: (body, status = 200) => act(async () => {
      resolve(new Response(JSON.stringify(body), { status }))
      await new Promise((done) => setTimeout(done, 5))
    }),
  }))) as typeof fetch
const edits = () => calls.filter(({ url }) => url.endsWith('/edit'))
const version = (id: string) => ({ doc: { id, name: 'plan.dwg', bytes: 1 }, skipped: [] })

let close = () => {}
afterEach(() => {
  close()
  calls.length = 0
})
async function open() {
  const client = new QueryClient()
  const now: { history: ReturnType<typeof useHistory>; editing: ReturnType<typeof useEditing> } = { history: undefined!, editing: undefined! }
  const said: string[] = []
  const Page = () => {
    now.history = useHistory()
    now.editing = useEditing({ edits: now.history, settling: false, notify: (message) => said.push(message) })
    return null
  }
  const root = createRoot(window.document.getElementById('root')!)
  await act(async () => root.render(createElement(QueryClientProvider, { client }, createElement(I18nContext, { value: { t: en } as never }, createElement(Page)))))
  close = () => {
    act(() => root.unmount())
    client.clear()
  }
  const show = (id: string) => act(async () => now.history.open({ id, name: 'plan.dwg', bytes: 1 }))
  await show('one')
  const draw = () => act(async () => now.editing.change({ action: { op: 'add', layer: '0', shapes: [] } }, []))
  return { now, said, show, draw }
}

test('a change counts as unsaved at once, not only when the CLI is ready with it', async () => {
  const { now, draw } = await open()
  assert.equal(now.history.unsaved, false)
  await draw()
  assert.equal(now.history.unsaved, true)
  await edits()[0]!.answer(version('two'))
  assert.deepEqual([now.history.doc?.id, now.history.unsaved], ['two', true])
})

test('a change that did not work is nothing to save', async () => {
  const { now, said, draw } = await open()
  await draw()
  await edits()[0]!.answer({ code: 'EDIT_XREF', message: '' }, 422)
  assert.deepEqual([now.history.unsaved, said.length], [false, 1])
})

test('saving waits for the changes that are on their way', async () => {
  const { now, draw } = await open()
  await draw()
  await draw()
  void now.history.save().catch(() => {})
  await edits()[0]!.answer(version('two'))
  assert.ok(!calls.some(({ url }) => url.includes('/export')))
  await edits()[1]!.answer(version('three'))
  assert.match(calls.find(({ url }) => url.includes('/export'))!.url, /docs\/three\/export/)
})

test('a change that is still on its way never lands in the next drawing', async () => {
  const { now, said, show, draw } = await open()
  await draw()
  await draw()
  await show('other')
  assert.equal(now.history.unsaved, false)
  await edits()[0]!.answer(version('two'))
  assert.equal(edits().length, 1, 'the second one does not begin any more')
  assert.deepEqual([now.history.doc?.id, now.history.unsaved, said], ['other', false, []])
  await draw()
  await show('last')
  await edits()[1]!.answer({ code: 'DOC_GONE', message: '' }, 404)
  assert.deepEqual([now.history.doc?.id, said], ['last', []])
})
