// The sample page of every part and of the states of DESIGN 3.3 (UX-1). Dev server only: /dev/ui.html.
// The build takes index.html only, so none of this reaches dist.
import { type CSSProperties, type ReactNode, StrictMode, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import '../src/styles/tokens.css'
import '../src/styles/base.css'
import '../src/styles/ui.css'
import '../src/styles/shell.css'
import '../src/styles/chat.css'
import './ui.css'
import { Composer } from '../src/components/chat/composer'
import { ComposerNotice } from '../src/components/chat/composer-notice'
import { JumpToLatest } from '../src/components/chat/jump-to-latest'
import { MessageView } from '../src/components/chat/message-view'
import { PendingAnswer } from '../src/components/chat/pending-answer'
import { ScreenBoundary } from '../src/components/shell/screen-boundary'
import { Button } from '../src/components/ui/button'
import { ConfirmDialog } from '../src/components/ui/confirm-dialog'
import { Dialog } from '../src/components/ui/dialog'
import { IconButton } from '../src/components/ui/icon-button'
import { MoreIcon, PlusIcon, SidebarIcon } from '../src/components/ui/icons'
import { Menu } from '../src/components/ui/menu'
import { ResizeHandle } from '../src/components/ui/resize-handle'
import { Skeleton } from '../src/components/ui/skeleton'
import { Spinner } from '../src/components/ui/spinner'
import { ToastProvider, useToast } from '../src/components/ui/toast'
import { Tooltip } from '../src/components/ui/tooltip'

const LONG_TITLE = 'Plan a three-day trip to Jeju with a rainy-day option, a rental car and the quiet beaches that are worth the drive today'
const LONG_WORD = 'https://example.com/aVeryLongPathWithoutAnySpaceThatWouldPushItsBoxWiderThanTheColumnItSitsIn0123456789'
const LONG_NAME = 'Alexandria Cassandra Montgomery-Smythe K'

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="sample" data-section={id} aria-label={title}>
      <h2>{title}</h2>
      {children}
    </section>
  )
}

function TypeScale() {
  return (
    <Section id="type" title="Type, space and radius">
      {[1, 2, 3, 4, 5].map((step) => (
        <p key={step} style={{ fontSize: `var(--font-size-${step})` }}>
          Font size {step}: The quick brown fox. 다람쥐 헌 쳇바퀴
        </p>
      ))}
      {[1, 2, 3, 4, 5, 6, 7].map((step) => (
        <div key={step} className="sample__scale">
          <span>Space {step}</span>
          <span className="sample__bar" style={{ width: `var(--space-${step})` }} />
        </div>
      ))}
      <div className="sample__row">
        {[1, 2, 3].map((step) => (
          <span key={step} className="sample__box" style={{ borderRadius: `var(--radius-${step})` }} title={`Radius ${step}`} />
        ))}
      </div>
    </Section>
  )
}

function Buttons() {
  const variants = ['primary', 'secondary', 'danger'] as const
  return (
    <Section id="buttons" title="Buttons">
      {[false, true].map((disabled) => (
        <div key={String(disabled)} className="sample__row">
          {variants.map((variant) => (
            <Button key={variant} variant={variant} disabled={disabled}>
              {disabled ? `Disabled ${variant}` : `A ${variant} button`}
            </Button>
          ))}
          <IconButton label={disabled ? 'Disabled add' : 'Add'} disabled={disabled}>
            <PlusIcon />
          </IconButton>
        </div>
      ))}
    </Section>
  )
}

function MenuAndDialogs({ action, report }: { action: string; report: (action: string) => void }) {
  const [dialog, setDialog] = useState<'rename' | 'vanish' | 'confirm' | null>(null)
  const [removed, setRemoved] = useState(false)
  const [mounted, setMounted] = useState(false)
  const close = () => setDialog(null)
  const item = (label: string, extra: { disabled?: boolean; danger?: boolean } = {}) => ({
    id: label,
    label,
    onSelect: () => report(label),
    ...extra,
  })

  return (
    <Section id="menu" title="Menu and dialogs">
      <div className="sample__row sample__row--tall">
        <Menu
          label="Chat actions"
          icon={<MoreIcon />}
          items={[item('Rename'), item('Pin'), item('Archive', { disabled: true }), item('Delete', { danger: true })]}
        />
        <input className="field sample__field" aria-label="Field beside the menu" />
      </div>
      <p>Last action: {action}</p>
      <div className="sample__row">
        <Button onClick={() => setDialog('rename')}>Open dialog</Button>
        <Button onClick={() => setDialog('confirm')}>Open confirm dialog</Button>
        {!removed && <Button onClick={() => setDialog('vanish')}>Open dialog and remove opener</Button>}
        <Button onClick={() => setMounted(true)}>Open mounted dialog</Button>
      </div>

      <Dialog open={dialog === 'rename'} title="Rename chat" onClose={close}>
        <input className="field" aria-label="Chat name" defaultValue="A long enough name to drag across" />
        <div className="dialog__actions">
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" onClick={close}>
            Save
          </Button>
        </div>
      </Dialog>
      <ConfirmDialog
        open={dialog === 'confirm'}
        title="Delete chat?"
        description="This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        danger
        onConfirm={() => {
          report('Confirmed')
          close()
        }}
        onCancel={close}
      />
      <Dialog open={dialog === 'vanish'} title="Remove the opener" onClose={close}>
        <Button
          onClick={() => {
            setRemoved(true)
            close()
          }}
        >
          Remove and close
        </Button>
      </Dialog>
      {mounted && (
        <Dialog open title="Mounted dialog" onClose={() => setMounted(false)}>
          <Button onClick={() => setMounted(false)}>Close</Button>
        </Dialog>
      )}
    </Section>
  )
}

function Tooltips() {
  return (
    <Section id="tooltip" title="Tooltip">
      <div className="sample__row sample__row--tall">
        <input className="field sample__field" aria-label="Field before the tooltip" />
        <Tooltip text="Show more options">
          <IconButton label="More options">
            <MoreIcon />
          </IconButton>
        </Tooltip>
        <Tooltip text="Collapse sidebar (Ctrl+\)" side="right">
          <IconButton label="Sidebar sample">
            <SidebarIcon />
          </IconButton>
        </Tooltip>
      </div>
    </Section>
  )
}

function Feedback() {
  const toast = useToast()
  return (
    <Section id="feedback" title="Toast, spinner and skeleton">
      <div className="sample__row">
        <Button onClick={() => toast({ message: 'Chat renamed' })}>Show toast</Button>
        <Button onClick={() => toast({ message: "Couldn't pin this chat", tone: 'error' })}>Show error toast</Button>
        <Spinner label="Loading" />
      </div>
      <Skeleton />
      <Skeleton shape="message" />
    </Section>
  )
}

function Resize() {
  const [saved, setSaved] = useState({ width: 260, saves: 0 })
  const rowRef = useRef<HTMLDivElement>(null)
  return (
    <Section id="resize" title="Resize handle">
      <div ref={rowRef} className="sample__resize" style={{ '--panel-width': `${saved.width}px` } as CSSProperties}>
        <div className="sample__panel">A panel</div>
        <ResizeHandle
          label="Resize sample panel"
          value={saved.width}
          min={200}
          max={400}
          onPreview={(width) => rowRef.current?.style.setProperty('--panel-width', `${width}px`)}
          onCommit={(width) => setSaved((now) => ({ width, saves: now.saves + 1 }))}
        />
      </div>
      <p>
        Saved width: {saved.width}px, saves: {saved.saves}
      </p>
    </Section>
  )
}

function Throws(): never {
  throw new Error('A sample screen that fails while rendering.')
}

/** The states of DESIGN 3.3. Each later step turns its sample into the real screen. */
function States() {
  return (
    <Section id="states" title="Screen states">
      <h3>Chat list loading</h3>
      <div className="sample__narrow" aria-busy="true">
        {[1, 2, 3, 4, 5].map((row) => (
          <Skeleton key={row} />
        ))}
      </div>
      <h3>Chat list empty</h3>
      <div className="sample__narrow">
        <p className="sample__muted">No chats yet</p>
      </div>
      <h3>Next page failed</h3>
      <div className="sample__narrow">
        <p className="sample__muted">Couldn't load more</p>
        <Button>Retry</Button>
      </div>
      <h3>Chat loading</h3>
      <div aria-busy="true" className="sample">
        <Skeleton shape="message" />
        <Skeleton shape="message" />
      </div>
      <h3>Chat failed to open</h3>
      <div className="sample__row">
        <p>Couldn't open this chat</p>
        <Button>Try again</Button>
      </div>
      <h3>Message not sent</h3>
      <p className="sample__muted">See Conversation below.</p>
      <h3>A screen that failed</h3>
      <div className="sample__error">
        <ScreenBoundary onReload={() => {}}>
          <Throws />
        </ScreenBoundary>
      </div>
    </Section>
  )
}

const sample = (id: string, status: 'completed' | 'incomplete' | 'failed', content: string, role: 'user' | 'assistant' = 'assistant') => ({
  id,
  chatId: 'sample',
  role,
  content,
  status,
  createdAt: '2026-11-18T09:00:00.000Z',
  clientMessageId: role === 'user' ? id : null,
})
const ANSWER = [
  '## A heading',
  'Text with **bold**, *italic*, `code` and a [link](https://example.com).',
  '- one\n- two',
  '| A | B |\n| - | - |\n| 1 | 2 |',
  '```ts\nconst a = 1\n```',
].join('\n\n')

function Conversation() {
  const [text, setText] = useState('')
  return (
    <Section id="conversation" title="Conversation">
      <MessageView message={sample('q', 'completed', ['A question', 'in two lines'].join('\n'), 'user')} />
      <MessageView message={sample('a', 'completed', ANSWER)} />
      <h3>Waiting for the first piece</h3>
      <PendingAnswer text="" />
      <h3>Answering</h3>
      <PendingAnswer text="The answer so far" />
      <h3>Stopped</h3>
      <MessageView message={sample('s', 'incomplete', 'Half an answer')} />
      <h3>Failed, with the notice above the input</h3>
      <MessageView message={sample('f', 'failed', 'Half an answer')} />
      <ComposerNotice error={{ kind: 'answer', reference: 'req_abcdefghij234567klmn' }} />
      <ComposerNotice error={{ kind: 'send', problem: { kind: 'network', code: null, reference: null } }} />
      <h3>Jump to latest</h3>
      <div className="messages-frame sample__jump">
        <JumpToLatest onClick={() => {}} />
      </div>
      <h3>The input</h3>
      <Composer value={text} onChange={setText} onSend={() => setText('')} onStop={() => {}} answering={false} stopping={false} />
      <h3>The input while answering</h3>
      <Composer value="" onChange={() => {}} onSend={() => {}} onStop={() => {}} answering stopping={false} />
    </Section>
  )
}

function LongValues() {
  return (
    <Section id="long" title="Long values">
      <div className="sample__narrow">
        <span className="truncate" data-sample="long">
          {LONG_TITLE}
        </span>
      </div>
      <div className="sample__narrow">
        <p className="wrap-anywhere" data-sample="long">
          {LONG_WORD}
        </p>
      </div>
      <div className="sample__narrow">
        <span className="truncate" data-sample="long">
          {LONG_NAME}
        </span>
      </div>
    </Section>
  )
}

function Samples() {
  const [action, setAction] = useState('none')
  const theme = (name: 'light' | 'dark') => (document.documentElement.dataset.theme = name)
  return (
    <main className="sample-page">
      <h1>UI parts</h1>
      <div className="sample__row">
        <Button onClick={() => theme('light')}>Use light theme</Button>
        <Button onClick={() => theme('dark')}>Use dark theme</Button>
      </div>
      <TypeScale />
      <Buttons />
      <MenuAndDialogs action={action} report={setAction} />
      <Tooltips />
      <Feedback />
      <Resize />
      <States />
      <Conversation />
      <LongValues />
    </main>
  )
}

const root = document.getElementById('root')
if (!root) throw new Error('The page has no #root element.')

createRoot(root).render(
  <StrictMode>
    <ToastProvider dismissLabel="Dismiss">
      <Samples />
    </ToastProvider>
  </StrictMode>,
)
