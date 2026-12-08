export const CARDINAL_SITE_URL = 'https://cardinalapps.io'

export const CardinalSiteLink = () => (
  <a
    href={CARDINAL_SITE_URL}
    target="_blank"
    rel="noreferrer"
    className="type-body-s text-text-soft underline-offset-4 hover:text-text hover:underline focus-visible:text-text focus-visible:underline"
    data-testid="cardinal-site-link"
  >
    cardinalapps.io
  </a>
)
