import { useMemo } from 'react'

import useWindowSize from '../../../hooks/useWindowSize'
import { useAppSelector } from '../../../hooks/useAppSelector'
import { settingsSelectors } from '../../../store/slices/settings'
import { videoSelectors } from '../../../store/slices/video'

import PipWindow from './PipWindow'
import useVideoShortcuts from './useVideoShortcuts'

import './VideoPlayer.css'

/**
 * Every open player outside of a theater, each in its own picture-in-picture window. There is no
 * route behind any of them, on purpose: watching is not a place you navigate to.
 */
const PipLayer = () => {
  const players = useAppSelector(videoSelectors.playerList)
  const { freeform_pip } = useAppSelector(settingsSelectors.current) as { freeform_pip?: boolean }
  const { width = 0, height = 0 } = useWindowSize()
  const viewport = useMemo(() => ({ width, height }), [width, height])

  useVideoShortcuts()

  // Windows that share a corner are cascaded in the order they were opened
  const cascades = useMemo(() => {
    const seen: Record<string, number> = {}
    const result: Record<string, number> = {}

    players.forEach((player) => {
      const key = player.pip.corner ?? 'free'

      result[player.id] = player.pip.corner ? seen[key] ?? 0 : 0
      seen[key] = (seen[key] ?? 0) + 1
    })

    return result
  }, [players])

  // The most recently focused window is drawn on top
  const stacking = useMemo(() => (
    [...players].sort((a, b) => a.focusedAt - b.focusedAt).map((player) => player.id)
  ), [players])

  if (!players.length || !width || !height) {
    return null
  }

  return (
    <div className="pip-layer">
      {players.map((player) => (
        <PipWindow
          key={player.id}
          playerId={player.id}
          viewport={viewport}
          freeform={!!freeform_pip}
          cascade={cascades[player.id]}
          zIndex={1 + stacking.indexOf(player.id)}
          isFront={stacking[stacking.length - 1] === player.id}
        />
      ))}
    </div>
  )
}

export default PipLayer
