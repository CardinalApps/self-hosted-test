import { useEffect, useRef, useState } from 'react'
import type { PropsWithChildren, ReactNode } from 'react'
import { motion } from 'framer-motion'

import AnimatedGradient from '../../layout/AnimatedGradient'
import BrandLogo from '../../layout/BrandLogo'
import type { BrandLogoIcon } from '../../layout/BrandLogo/BrandLogo'
import Card from '../../layout/Card'
import H2 from '../../typography/H2'
import { Toaster } from '../../interaction/Toast'
import useAppliedTheme from '../../../hooks/useAppliedTheme'
import { useAppIconColors } from '../../../hooks/useAppIconColors'
import type { CardinalApp } from '../../../lib/env/cardinal'

type GateShellProps = {
  app: CardinalApp,
  icon: BrandLogoIcon,
  appName: string,
  iconSrc?: string,
  palette?: string[],
  statusIndicator?: ReactNode,
}

/**
 * The branded frame every CloudGate screen sits in, so the app's identity is on
 * screen from the first paint rather than appearing once a server answers. It
 * carries the theme itself: AppBase, which normally owns that, has not mounted.
 *
 * The layout is LoginScreen's — the same offset column, the same card — because
 * this is the same moment in the same product, reached from a browser instead of
 * from a server. What differs is the backdrop: LoginScreen has a photograph it
 * can ship next to itself, and a cloud-hosted app reaching a server it has not
 * found yet has only its own icon to take a color from.
 */
function GateShell({ app, icon, appName, iconSrc, palette, statusIndicator, children }: PropsWithChildren<GateShellProps>) {
  const shellRef = useRef(null)
  const brandRef = useRef<HTMLElement>(null)
  const { resolvedBaseTheme } = useAppliedTheme(shellRef)
  const sampled = useAppIconColors(app, brandRef, iconSrc)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  return (
    <div className="cloud-gate" ref={shellRef} data-theme={resolvedBaseTheme}>
      <div className="cloud-gate-bg" aria-hidden="true">
        {/*
          Sized to overlap: three blotches have to reach every corner of a viewport, and a background
          that leaves the edges on the flat base color looks like a rendering fault rather than a
          design. Without `dance` the gradient settles after its opening transition and never
          repaints again, which is what reduced motion should get.
        */}
        <AnimatedGradient
          values={palette ?? sampled}
          dance={!reducedMotion}
          sizeMin={65}
          sizeMax={105}
          transitionDuration={4000}
          huePull={0.35}
          hueNoise={10}
          satPull={0.25}
          satNoise={6}
          lightPull={0.25}
          lightNoise={6}
          burstChance={0}
          driftMin={9000}
          driftMax={18000}
        />
        <div className="cloud-gate-bg-cover" />
      </div>
      <motion.div
        className="cloud-gate-panel"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.4 } }}
      >
        <Card className="cloud-gate-card" shadow={2} border={3} bg={1}>
          <header className="cloud-gate-brand" ref={brandRef}>
            <BrandLogo icon={icon} size="s" border={true} />
            <H2 className="cloud-gate-title">{appName}</H2>
          </header>
          <div className="cloud-gate-body">
            {children}
          </div>
          {!!statusIndicator && <div className="cloud-gate-status">{statusIndicator}</div>}
        </Card>
      </motion.div>
      {/* The app's own Toaster is not mounted while the gate is up, and the queue is store-backed */}
      <Toaster className="toaster" />
    </div>
  )
}

export default GateShell
