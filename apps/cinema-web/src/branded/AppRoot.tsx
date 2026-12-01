import { Button } from '@cardinalapps/branding/button'
import { appBrand } from '@cardinalapps/products/src/brands'
import { BrandProvider } from '@cardinalapps/ui/shell/BrandProvider'

/*
  A placeholder until the branded login and shell are wired in.
*/
const AppRoot = () => (
  <BrandProvider brand={appBrand('cinema')}>
    <main className="flex min-h-dvh flex-col items-center justify-center gap-m p-xl" data-testid="branded-root">
      <h1 className="type-display-m text-text">Cardinal Cinema</h1>
      <p className="type-body text-text-soft">Branded root</p>
      <Button intent="primary">Continue</Button>
    </main>
  </BrandProvider>
)

export default AppRoot
