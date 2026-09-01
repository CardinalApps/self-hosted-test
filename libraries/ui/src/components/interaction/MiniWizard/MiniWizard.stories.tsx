import { useEffect, useState } from 'react'
import type { Meta } from '@storybook/react'
import type { ReactNode } from 'react'

import MiniWizard from './MiniWizard'
import type { MiniWizardOption, MiniWizardStep } from './types'

const meta = {
  title: 'Interaction/MiniWizard',
  component: MiniWizard,
  argTypes: {},
} satisfies Meta<typeof MiniWizard>

const SERVERS: MiniWizardOption[] = [
  { id: 'server-1', label: 'Server 1', meta: '[Active now]' },
  { id: 'server-2', label: 'Server 2', meta: '[Last seen 4 days ago, Aug 20]' },
  { id: 'server-3', label: 'Server 3', meta: '[Last seen 6 days ago, Aug 16]' },
  { id: 'server-4', label: 'Server 4', meta: '[Last seen 10 days ago, Aug 10]' },
]

/**
 * Every story explains itself above the wizard it is showing, and keeps the
 * wizard on a narrow column so the tree reads the way it would in an app.
 */
const Stage = ({ title, note, children }: { title: string, note: ReactNode, children: ReactNode }) => (
  <div style={{ maxWidth: 620 }}>
    <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>{title}</h3>
    <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-color-3)', marginBottom: 26 }}>{note}</p>
    {children}
  </div>
)

const Replay = ({ onClick }: { onClick: () => void }) => (
  <p style={{ marginTop: 30 }}>
    <button type="button" onClick={onClick}>Start over</button>
  </p>
)

/**
 * The reference figure: a completed login, a server selection in progress, and
 * a step that has not been reached. Arrow up and down to move the marker, then
 * press Enter - nothing advances here, the confirmation is only reported below.
 */
export const TheFigure = () => {
  const [selected, setSelected] = useState('server-1')
  const [confirmed, setConfirmed] = useState<string>()

  const steps: MiniWizardStep[] = [
    {
      id: 'login',
      title: 'Login',
      status: 'complete',
      summary: 'Success: brian@cardinalapps.io',
    },
    {
      id: 'server',
      title: 'Server Selection',
      status: 'current',
      options: SERVERS,
      selectedOptionId: selected,
    },
    {
      id: 'connect',
      title: 'Establish Connection',
    },
  ]

  return (
    <Stage
      title="The figure"
      note="Login is done and collapsed to its summary. Server Selection is the current step, expanded, with the marker on the selected row. Establish Connection is upcoming: a title and nothing else. Arrow up and down to move the marker and press Enter to confirm - from anywhere on the page, not only from inside the wizard. Nothing advances here, so the confirmation is only reported below."
    >
      <MiniWizard
        steps={steps}
        onSelect={(option) => setSelected(option.id)}
        onConfirm={(option) => setConfirmed(option.label)}
      />
      <p style={{ marginTop: 30, fontSize: 13, color: 'var(--text-color-3)' }}>
        Selected: <strong>{selected}</strong> &nbsp;&middot;&nbsp; Last confirmed: <strong>{confirmed ?? '(nothing yet)'}</strong>
      </p>
    </Stage>
  )
}

/**
 * The whole walkthrough, driven by the keyboard alone. Each confirmation
 * completes a step and opens the next one, and `onStepActivate` reopens one the
 * user has already been through - exactly as a consumer would wire both.
 */
export const AdvancingThroughEveryStep = () => {
  const [account, setAccount] = useState('cloud')
  const [server, setServer] = useState('server-1')
  const [phase, setPhase] = useState<'login' | 'servers' | 'connecting' | 'done'>('login')

  useEffect(() => {
    if (phase !== 'connecting') return
    const timer = setTimeout(() => setPhase('done'), 2200)
    return () => clearTimeout(timer)
  }, [phase])

  const accounts: MiniWizardOption[] = [
    { id: 'cloud', label: 'Sign in with Cardinal Cloud', meta: '[brian@cardinalapps.io]' },
    { id: 'local', label: 'Use an account on the server' },
    { id: 'guest', label: 'Continue as guest' },
  ]

  const chosenAccount = accounts.find((option) => option.id === account)
  const chosenServer = SERVERS.find((option) => option.id === server)

  const steps: MiniWizardStep[] = [
    {
      id: 'login',
      title: 'Login',
      status: phase === 'login' ? 'current' : 'complete',
      options: phase === 'login' ? accounts : undefined,
      selectedOptionId: account,
      summary: `Success: ${chosenAccount?.label}`,
    },
    {
      id: 'server',
      title: 'Server Selection',
      status: phase === 'login' ? 'upcoming' : phase === 'servers' ? 'current' : 'complete',
      options: phase === 'servers' ? SERVERS : undefined,
      selectedOptionId: server,
      summary: `Chose ${chosenServer?.label}`,
    },
    {
      id: 'connect',
      title: 'Establish Connection',
      status: phase === 'connecting' ? 'pending' : phase === 'done' ? 'complete' : 'upcoming',
      pendingLabel: `Connecting to ${chosenServer?.label}...`,
      summary: `Connected. 4,182 tracks and 26,470 photos available.`,
    },
  ]

  // Going back only rewinds the phase. Every answer the user has already given
  // is held in its own state, so a step they return to still has theirs, and
  // the steps after it fall back to upcoming with theirs kept for when they
  // arrive again.
  const goBackTo = (id: string) => setPhase(id === 'login' ? 'login' : id === 'server' ? 'servers' : 'connecting')

  return (
    <Stage
      title="Advancing through every step"
      note="Arrow keys move the marker, Enter confirms, and a click does both. The wizard never advances itself: this story watches onConfirm and rewrites the steps array. The connection step sits in its pending state for a couple of seconds before completing. To go back, click a finished step's title, or press the left arrow and pick one with the up and down arrows and Enter."
    >
      <MiniWizard
        steps={steps}
        onSelect={(option, step) => (step.id === 'login' ? setAccount(option.id) : setServer(option.id))}
        onConfirm={(_option, step) => setPhase(step.id === 'login' ? 'servers' : 'connecting')}
        onStepActivate={(step) => goBackTo(step.id)}
      />
      <Replay onClick={() => setPhase('login')} />
    </Stage>
  )
}

/**
 * Going back, on its own, opened on the second step so both ways in are one
 * gesture away.
 */
export const SteppingBackToAnEarlierStep = () => {
  const [server, setServer] = useState('server-2')
  const [account, setAccount] = useState('cloud')
  const [onLogin, setOnLogin] = useState(false)
  const [wentBack, setWentBack] = useState<string>()

  const accounts: MiniWizardOption[] = [
    { id: 'cloud', label: 'Sign in with Cardinal Cloud', meta: '[brian@cardinalapps.io]' },
    { id: 'local', label: 'Use an account on the server' },
    { id: 'guest', label: 'Continue as guest' },
  ]

  return (
    <Stage
      title="Stepping back to an earlier step"
      note="Login is finished, so its title is a button: hover it and the arrow surfaces, click it and the wizard reopens it. From the keyboard, press the left arrow to move onto the step list - the arrow leads the way and the step you came from keeps a dimmed one - then the up and down arrows walk the steps you have been through and Enter reopens one. Establish Connection is never reachable: you cannot skip forward over work you have not done. The right arrow or Escape leaves the step list with nothing changed."
    >
      <MiniWizard
        steps={[
          {
            id: 'login',
            title: 'Login',
            status: onLogin ? 'current' : 'complete',
            options: onLogin ? accounts : undefined,
            selectedOptionId: account,
            summary: `Success: ${accounts.find((option) => option.id === account)?.label}`,
          },
          {
            id: 'server',
            title: 'Server Selection',
            status: onLogin ? 'upcoming' : 'current',
            options: onLogin ? undefined : SERVERS,
            selectedOptionId: server,
          },
          { id: 'connect', title: 'Establish Connection' },
        ]}
        onSelect={(option, step) => (step.id === 'login' ? setAccount(option.id) : setServer(option.id))}
        onConfirm={(_option, step) => step.id === 'login' && setOnLogin(false)}
        onStepActivate={(step) => { setOnLogin(step.id === 'login'); setWentBack(step.title) }}
      />
      <p style={{ marginTop: 30, fontSize: 13, color: 'var(--text-color-3)' }}>
        Last reopened: <strong>{wentBack ?? '(nothing yet)'}</strong>
        &nbsp;&middot;&nbsp; Server still selected: <strong>{server}</strong>
      </p>
    </Stage>
  )
}

/**
 * The marker travels one row per tick, so a long list is where the movement is
 * easiest to read. End then Home covers the whole list in one keystroke each.
 */
export const ALongOptionList = () => {
  const options: MiniWizardOption[] = Array.from({ length: 16 }, (_, index) => ({
    id: `library-${index}`,
    label: `Library volume ${String(index + 1).padStart(2, '0')}`,
    meta: `[${(index + 1) * 137} GB]`,
  }))
  const [selected, setSelected] = useState(options[0].id)

  return (
    <Stage
      title="A long option list"
      note="Press End, then Home. The marker steps through every row it passes rather than jumping, and holding an arrow key still keeps up."
    >
      <MiniWizard
        steps={[
          { id: 'scan', title: 'Scan Storage', status: 'complete', summary: '16 volumes found' },
          {
            id: 'pick',
            title: 'Choose a Volume',
            status: 'current',
            options,
            selectedOptionId: selected,
          },
          { id: 'index', title: 'Build Index' },
        ]}
        onSelect={(option) => setSelected(option.id)}
      />
    </Stage>
  )
}

/**
 * A step does not have to be a selection. `content` takes anything, and the
 * consumer completes the step whenever its own control says so.
 */
export const StepsWithArbitraryContent = () => {
  const [name, setName] = useState('')
  const [done, setDone] = useState(false)

  return (
    <Stage
      title="Steps with arbitrary content"
      note="The current step renders a form instead of a list. The wizard asks for focus on mount, but it never takes focus away from a field the user is already typing in."
    >
      <MiniWizard
        steps={[
          { id: 'detect', title: 'Detect Server', status: 'complete', summary: 'Found cardinal.local on port 24900' },
          {
            id: 'name',
            title: 'Name This Server',
            status: done ? 'complete' : 'current',
            summary: `Named "${name}"`,
            content: (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="text"
                  value={name}
                  placeholder="Living room"
                  onChange={(event) => setName(event.target.value)}
                />
                <button type="button" disabled={!name} onClick={() => setDone(true)}>Save</button>
              </div>
            ),
          },
          { id: 'finish', title: 'Finish Setup', status: done ? 'current' : 'upcoming', content: <p style={{ fontSize: 13 }}>Everything is ready.</p> },
        ]}
      />
      <Replay onClick={() => { setDone(false); setName('') }} />
    </Stage>
  )
}

/**
 * Nothing is current, so nothing is expanded and nothing is interactive.
 */
export const ACompletedWizard = () => (
  <Stage
    title="A completed wizard"
    note="Every step is complete, so the whole wizard is a record of what happened: one title and one summary line each, and no focusable element anywhere in it."
  >
    <MiniWizard
      steps={[
        { id: 'login', title: 'Login', status: 'complete', summary: 'Success: brian@cardinalapps.io' },
        { id: 'server', title: 'Server Selection', status: 'complete', summary: 'Chose Server 2' },
        { id: 'connect', title: 'Establish Connection', status: 'complete', summary: 'Connected in 340ms' },
      ]}
    />
  </Stage>
)

/**
 * The pending state, held open so it can be looked at.
 */
export const APendingStep = () => (
  <Stage
    title="A pending step"
    note="A pending step is the current step, busy. It keeps its expanded content and adds a line that pulses while the work runs; assistive technology hears the step as busy and the line as a status."
  >
    <MiniWizard
      steps={[
        { id: 'login', title: 'Login', status: 'complete', summary: 'Success: brian@cardinalapps.io' },
        { id: 'server', title: 'Server Selection', status: 'complete', summary: 'Chose Server 2' },
        {
          id: 'connect',
          title: 'Establish Connection',
          status: 'pending',
          pendingLabel: 'Reaching Server 2 over the local network...',
        },
      ]}
    />
  </Stage>
)

/**
 * One row of an open list is working, rather than the whole step. Confirming a
 * row puts its marker to work for a couple of seconds; the list stays where it
 * is the whole time.
 */
export const ABusyOption = () => {
  const [selected, setSelected] = useState('server-1')
  const [busy, setBusy] = useState<string>()

  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => setBusy(undefined), 2600)
    return () => clearTimeout(timer)
  }, [busy])

  return (
    <Stage
      title="A busy option"
      note="Arrow to a row and press Enter, or click one. The marker on it turns over like a clock hand - eight held positions and a thud as it lands on each, never a smooth sweep - and settles back once the work is done. A step whose whole work the user is waiting on has the pending status for that; this is for work that belongs to one row, where collapsing the list would throw away the row the user is watching. Under a prefers-reduced-motion setting the hand does not turn at all: the marker sits back instead, and either way the row is busy to assistive technology."
    >
      <MiniWizard
        steps={[
          { id: 'login', title: 'Login', status: 'complete', summary: 'Success: brian@cardinalapps.io' },
          {
            id: 'server',
            title: 'Server Selection',
            status: 'current',
            options: SERVERS,
            selectedOptionId: selected,
            busyOptionId: busy,
          },
          { id: 'connect', title: 'Establish Connection' },
        ]}
        onSelect={(option) => setSelected(option.id)}
        onConfirm={(option) => setBusy(option.id)}
      />
      <p style={{ marginTop: 30, fontSize: 13, color: 'var(--text-color-3)' }}>
        Working on: <strong>{busy ?? '(nothing)'}</strong>
      </p>
    </Stage>
  )
}

/**
 * Rows can be present but unavailable, and a step can find nothing at all.
 */
export const UnavailableAndEmptyOptions = () => {
  const [selected, setSelected] = useState('server-1')

  return (
    <Stage
      title="Unavailable and empty options"
      note="Disabled rows are dimmed and passed over by the arrow keys, which is why arrowing down from Server 1 lands on Server 4. The second wizard shows a step whose option list came back empty."
    >
      <MiniWizard
        steps={[
          {
            id: 'server',
            title: 'Server Selection',
            status: 'current',
            options: [
              { id: 'server-1', label: 'Server 1', meta: '[Active now]' },
              { id: 'server-2', label: 'Server 2', meta: '[Unreachable]', disabled: true },
              { id: 'server-3', label: 'Server 3', meta: '[Unreachable]', disabled: true },
              { id: 'server-4', label: 'Server 4', meta: '[Last seen 10 days ago, Aug 10]' },
            ],
            selectedOptionId: selected,
          },
          { id: 'connect', title: 'Establish Connection' },
        ]}
        onSelect={(option) => setSelected(option.id)}
      />
      <div style={{ marginTop: 40 }}>
        <MiniWizard
          autoFocus={false}
          steps={[
            { id: 'scan', title: 'Scan the Network', status: 'complete', summary: 'Searched for 8 seconds' },
            {
              id: 'server',
              title: 'Server Selection',
              status: 'current',
              options: [],
              emptyLabel: 'No servers answered on this network',
            },
            { id: 'connect', title: 'Establish Connection' },
          ]}
        />
      </div>
    </Stage>
  )
}

/**
 * The tick speed, side by side, plus the setting that turns it off.
 */
export const MarkerMotion = () => {
  const [fast, setFast] = useState('row-0')
  const [slow, setSlow] = useState('row-0')
  const [none, setNone] = useState('row-0')

  const rows: MiniWizardOption[] = Array.from({ length: 8 }, (_, index) => ({
    id: `row-${index}`,
    label: `Row ${index + 1}`,
  }))

  // Global capture would send every arrow key to the first column, which would
  // make three columns pointless to compare.
  const wizard = (selected: string, setSelected: (id: string) => void, tickMs: number, title: string) => (
    <div style={{ flex: 1 }}>
      <MiniWizard
        autoFocus={false}
        captureKeys={false}
        label={title}
        tickMs={tickMs}
        steps={[{ id: 'pick', title, status: 'current', options: rows, selectedOptionId: selected }]}
        onSelect={(option) => setSelected(option.id)}
      />
    </div>
  )

  return (
    <Stage
      title="Marker motion"
      note="Click Row 1 in a column to put focus there, then press End and watch the marker cross the list. The default spends 70ms on each row; a slower tick makes the mechanism obvious; zero moves the marker in one jump, which is also what a prefers-reduced-motion setting does to all three of these."
    >
      <div style={{ display: 'flex', gap: 40 }}>
        {wizard(fast, setFast, 70, 'Default, 70ms')}
        {wizard(slow, setSlow, 220, 'Slow, 220ms')}
        {wizard(none, setNone, 0, 'Off, 0ms')}
      </div>
    </Stage>
  )
}

/**
 * The two ways a selection can arrive, in one list.
 */
export const ClicksSnapAndKeysTick = () => {
  const options: MiniWizardOption[] = Array.from({ length: 14 }, (_, index) => ({
    id: `row-${index}`,
    label: `Row ${String(index + 1).padStart(2, '0')}`,
  }))
  const [selected, setSelected] = useState(options[0].id)

  return (
    <Stage
      title="Clicks snap, keys tick"
      note="From Row 01, click Row 14: the marker is simply there. Now press Home, then End: the same distance, and this time the marker walks it. A pointer has already said where the selection is going, so travelling there would only make the list feel slow; a keystroke has not, so the travel is what shows the user how far they moved. Home and End are the two keys the wizard only answers while one of its rows holds focus - taking those page-wide would swallow scrolling."
    >
      <MiniWizard
        steps={[
          { id: 'pick', title: 'Choose a Row', status: 'current', options, selectedOptionId: selected },
          { id: 'next', title: 'Next Step' },
        ]}
        onSelect={(option) => setSelected(option.id)}
      />
    </Stage>
  )
}

/**
 * Two pointer behaviours, so the consumer can pick the one their flow wants.
 */
export const ClickToSelectWithoutConfirming = () => {
  const [selected, setSelected] = useState('server-1')
  const [confirmed, setConfirmed] = useState<string>()

  return (
    <Stage
      title="Click to select, without confirming"
      note="By default a click both selects a row and commits to it, because a pointer user has no Enter key in the flow. With confirmOnClick turned off a click only moves the marker, and the commitment still has to come from Enter or from a control of the consumer's own."
    >
      <MiniWizard
        confirmOnClick={false}
        steps={[
          {
            id: 'server',
            title: 'Server Selection',
            status: 'current',
            options: SERVERS,
            selectedOptionId: selected,
          },
          { id: 'connect', title: 'Establish Connection' },
        ]}
        onSelect={(option) => setSelected(option.id)}
        onConfirm={(option) => setConfirmed(option.label)}
      />
      <p style={{ marginTop: 30, fontSize: 13, color: 'var(--text-color-3)' }}>
        Selected: <strong>{selected}</strong> &nbsp;&middot;&nbsp; Last confirmed: <strong>{confirmed ?? '(nothing yet)'}</strong>
      </p>
    </Stage>
  )
}

/**
 * The page-wide capture, with the things it must not interfere with sitting
 * right next to it.
 */
export const GlobalKeyCapture = () => {
  const [selected, setSelected] = useState('server-1')
  const [confirmed, setConfirmed] = useState<string>()
  const [buttonPresses, setButtonPresses] = useState(0)
  const [text, setText] = useState('')

  return (
    <Stage
      title="Global key capture"
      note="Click anywhere on the empty page background, then press the arrow keys and Enter: the wizard responds even though nothing in it is focused. Now click into the text field and do the same: the arrows move the caret, Enter does what the field does, and the wizard does not move at all. Finally tab to the button and press Enter - the wizard takes it. That last one is the aggressive part, and it is why captureKeys can be turned off."
    >
      <MiniWizard
        steps={[
          {
            id: 'server',
            title: 'Server Selection',
            status: 'current',
            options: SERVERS,
            selectedOptionId: selected,
          },
          { id: 'connect', title: 'Establish Connection' },
        ]}
        onSelect={(option) => setSelected(option.id)}
        onConfirm={(option) => setConfirmed(option.label)}
      />
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 26 }}>
        <input
          type="text"
          value={text}
          placeholder="Type here, use the arrows"
          onChange={(event) => setText(event.target.value)}
          style={{ width: 220 }}
        />
        <textarea placeholder="Or here" rows={2} style={{ width: 220 }} />
        <select defaultValue="b">
          <option value="a">A native select</option>
          <option value="b">Its arrows still work</option>
          <option value="c">And so does Enter</option>
        </select>
        <button type="button" onClick={() => setButtonPresses((count) => count + 1)}>
          An ordinary button
        </button>
      </div>
      <p style={{ marginTop: 20, fontSize: 13, color: 'var(--text-color-3)' }}>
        Selected: <strong>{selected}</strong>
        &nbsp;&middot;&nbsp; Last confirmed: <strong>{confirmed ?? '(nothing yet)'}</strong>
        &nbsp;&middot;&nbsp; Button activations: <strong>{buttonPresses}</strong>
      </p>
    </Stage>
  )
}

/**
 * Two capture-enabled wizards on one page, which a consumer should avoid but
 * must not be broken by.
 */
export const TwoWizardsOnOnePage = () => {
  const [first, setFirst] = useState('server-1')
  const [second, setSecond] = useState('server-1')

  return (
    <Stage
      title="Two wizards on one page"
      note="Both are capturing the same three keys. One press moves one marker, never both: whichever wizard mounted first claims the keystroke, and the second sees a key that has already been claimed and leaves it alone. Arrow around and watch only the top list move. This is a guard against a broken page, not a layout to design for - a page with two live walkthroughs on it has a bigger problem than its arrow keys."
    >
      <MiniWizard
        label="First wizard"
        steps={[
          { id: 'a', title: 'First Wizard', status: 'current', options: SERVERS, selectedOptionId: first },
          { id: 'a2', title: 'Next Step' },
        ]}
        onSelect={(option) => setFirst(option.id)}
      />
      <div style={{ marginTop: 20 }}>
        <MiniWizard
          label="Second wizard"
          autoFocus={false}
          steps={[
            { id: 'b', title: 'Second Wizard', status: 'current', options: SERVERS, selectedOptionId: second },
            { id: 'b2', title: 'Next Step' },
          ]}
          onSelect={(option) => setSecond(option.id)}
        />
      </div>
      <p style={{ marginTop: 20, fontSize: 13, color: 'var(--text-color-3)' }}>
        First: <strong>{first}</strong> &nbsp;&middot;&nbsp; Second: <strong>{second}</strong>
      </p>
    </Stage>
  )
}

/**
 * The same page with the capture turned off, for comparison.
 */
export const WithoutGlobalKeyCapture = () => {
  const [selected, setSelected] = useState('server-1')

  return (
    <Stage
      title="Without global key capture"
      note="captureKeys is off, so the wizard only answers the keyboard while one of its own rows holds focus. Click the page background and the arrows do nothing; tab back into the list and they work again. Enter on the button activates the button."
    >
      <MiniWizard
        captureKeys={false}
        steps={[
          {
            id: 'server',
            title: 'Server Selection',
            status: 'current',
            options: SERVERS,
            selectedOptionId: selected,
          },
          { id: 'connect', title: 'Establish Connection' },
        ]}
        onSelect={(option) => setSelected(option.id)}
      />
      <p style={{ marginTop: 26 }}>
        <button type="button">An ordinary button</button>
      </p>
    </Stage>
  )
}

/**
 * The two characters the tree does not draw itself are the consumer's to choose.
 */
export const CustomGlyphs = () => {
  const [selected, setSelected] = useState('server-2')

  return (
    <Stage
      title="Custom glyphs"
      note="The branches are dotted CSS rules, but the marker and the arrow on the current step are ordinary text in their own elements, so they can be swapped for anything - and the marker keeps its ticking travel whatever it is drawn as."
    >
      <MiniWizard
        glyphs={{ marker: '>', arrow: '<--' }}
        steps={[
          { id: 'login', title: 'Login', status: 'complete', summary: 'Success: brian@cardinalapps.io' },
          {
            id: 'server',
            title: 'Server Selection',
            status: 'current',
            options: SERVERS,
            selectedOptionId: selected,
          },
          { id: 'connect', title: 'Establish Connection' },
        ]}
        onSelect={(option) => setSelected(option.id)}
      />
    </Stage>
  )
}

/**
 * Nothing is selected until the user picks something.
 */
export const NoSelectionYet = () => {
  const [selected, setSelected] = useState<string>()

  return (
    <Stage
      title="No selection yet"
      note="Leaving selectedOptionId undefined opens the step with no marker at all. The list still holds a tab stop, and the first arrow key puts the marker on the near end of the list rather than travelling to it."
    >
      <MiniWizard
        steps={[
          {
            id: 'server',
            title: 'Server Selection',
            status: 'current',
            options: SERVERS,
            selectedOptionId: selected,
          },
          { id: 'connect', title: 'Establish Connection' },
        ]}
        onSelect={(option) => setSelected(option.id)}
      />
    </Stage>
  )
}

export default meta
