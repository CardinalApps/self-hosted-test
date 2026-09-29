import TheaterCard from '@cardinalapps/ui/src/components/interaction/TheaterCard'

import HeroSpotlight from './HeroSpotlight'
import TopPicks from './TopPicks'
import useHeroPicks from './useHeroPicks'

import './WatchNowHero.css'

/*
  The above-the-fold stage of Watch Now: a few spotlight picks over their backdrops, the theaters floating
  middle-right, and a row of top picks along the foot. It is dark in every theme on purpose, so its colours
  are its own rather than the theme's, and it hands over to the themed page below through a short fade.
*/
function WatchNowHero() {
  const { spotlights, topPicks } = useHeroPicks()

  return (
    <>
      <section className="watch-now-hero" data-testid="watch-now-hero">
        {!!spotlights.length && <HeroSpotlight picks={spotlights} />}
        <div className="watch-now-theaters">
          <TheaterCard empty />
        </div>
        {!!topPicks.length && (
          <div className="watch-now-top-picks">
            <TopPicks picks={topPicks} />
          </div>
        )}
      </section>
      <div className="watch-now-hero-fade" />
    </>
  )
}

export default WatchNowHero
