import type { Meta, StoryObj } from '@storybook/react'
import { MemoryRouter } from 'react-router-dom'
import { Avatar } from '@cardinalapps/branding/avatar'
import { ArrowClockwiseIcon, FilmSlateIcon, HouseIcon, TelevisionIcon } from '@cardinalapps/branding/icon'

import { PosterCard } from '../../media/PosterCard'
import { fakeArt, titles } from '../../media/PosterCard/fixtures'
import { Shelf } from '../../media/Shelf'
import { QueueIcon } from '../Glyphs'
import { gutter } from '../Layout'
import { UserMenu } from '../UserMenu'
import { AppShell } from './AppShell'
import { HeaderButton, LibraryMenu } from './header'

const nav = (active: string) => [
  { id: 'watch-now', label: 'Watch Now', to: '/', icon: HouseIcon },
  { id: 'movies', label: 'Movies', to: '/movies', icon: FilmSlateIcon },
  { id: 'tv', label: 'TV', to: '/tv', icon: TelevisionIcon },
  { id: 'history', label: 'History', to: '/history', icon: ArrowClockwiseIcon },
].map((item) => ({ ...item, active: item.id === active, atRoot: item.id === active }))

const Frame = ({ active }: { active: string }) => (
  <AppShell
    brand={<span className="flex flex-col font-wordmark leading-[0.9] text-text"><span className="text-(length:--cb-type-display-m-font-size)">Cardinal</span><span className="text-(length:--cb-type-title-font-size)">Cinema</span></span>}
    aside={<Avatar name="Brian" size="md" label={null} />}
    nav={nav(active)}
    navLabel="Sections"
  >
    <div className={`flex flex-col gap-l ${gutter}`}>
      <Shelf title="Continue Watching" shape="landscape">
        {titles.slice(0, 5).map((title, i) => <PosterCard key={title} shape="landscape" title={title} subtitle={String(2006 + i)} art={fakeArt(title, 'landscape', i * 40)} progress={0.3} to="/" />)}
      </Shelf>
      <Shelf title="Recently Added Movies" shape="portrait">
        {titles.map((title, i) => <PosterCard key={title} shape="portrait" title={title} art={fakeArt(title, 'portrait', i * 30)} to="/" />)}
      </Shelf>
    </div>
  </AppShell>
)

const meta = {
  title: 'Branded/Shell/App shell',
  component: Frame,
  parameters: { layout: 'fullscreen' },
  decorators: [(Story) => <MemoryRouter><Story /></MemoryRouter>],
} satisfies Meta<typeof Frame>

export default meta

export const WatchNow: StoryObj<typeof meta> = { args: { active: 'watch-now' } }

export const Movies: StoryObj<typeof meta> = { args: { active: 'movies' } }

const SidebarFrame = ({ collapsed, menuOpen }: { collapsed: boolean, menuOpen: boolean }) => (
  <AppShell
    layout="sidebar"
    brand={<span className="font-wordmark text-(length:--cb-type-wordmark-font-size) text-text">Cardinal Music</span>}
    aside={(
      <>
        <LibraryMenu />
        <HeaderButton icon={QueueIcon} label="Show the queue" aria-pressed={false} />
        <UserMenu layout="quiet" appName="Cardinal Music" version="1.0.0" switchUserLabel="Switch user" onWhosWatching={() => {}} defaultOpen={menuOpen} />
      </>
    )}
    nav={nav('watch-now')}
    navLabel="Sections"
    navCollapsed={collapsed}
    onToggleNav={() => {}}
  >
    <div className={`flex flex-col gap-l ${gutter}`}>
      <p className="m-0 type-body">A page.</p>
    </div>
  </AppShell>
)

export const Sidebar: StoryObj<typeof SidebarFrame> = { render: () => <SidebarFrame collapsed={false} menuOpen={false} /> }

export const SidebarCollapsed: StoryObj<typeof SidebarFrame> = { render: () => <SidebarFrame collapsed menuOpen={false} /> }

export const QuietUserMenu: StoryObj<typeof SidebarFrame> = { render: () => <SidebarFrame collapsed={false} menuOpen /> }
