import React, { useEffect, useRef } from 'react'
import type { Preview } from "@storybook/react"
import { useDispatch } from 'react-redux'

import { store } from '../src/store'
import { settingsActions } from '../src/store/slices/settings'
import useAppliedTheme from '../src/hooks/useAppliedTheme'
import ProviderWrapper from './Provider'
import { BrandedFrame, isBrandedStory } from './BrandedFrame'
import { BrandProvider } from '../src/branded/shell/BrandProvider'
import { Toasts } from '../src/branded/feedback/Toasts'
import { BRANDS, type Brand } from '@cardinalapps/products/src/brands'

import '../public/styles/global.css'
import '../public/styles/fonts.css'
import '../public/styles/reset.css'
import '../public/styles/themes.css'
import '../public/styles/forms.css'
import '../public/styles/themes/Light.css'
import '../public/styles/themes/Dark.css'
import '../public/fonts/FontAwesome/css/all.css'

// Mirrors AppBase: the settings store decides data-theme and the applied theme
// variables, so store-dispatched theme changes (eg. the theme editor's switcher)
// live-preview in stories. Toolbar picks are forwarded into the store.
const ThemedStoryFrame = ({ toolbarTheme, children }: { toolbarTheme?: string, children: React.ReactNode }) => {
  const dispatch = useDispatch()
  const frameRef = useRef<HTMLDivElement>(null)
  const { resolvedBaseTheme } = useAppliedTheme(frameRef)

  useEffect(() => {
    if (toolbarTheme) {
      dispatch(settingsActions.set({ key: 'theme', value: toolbarTheme }))
    }
  }, [toolbarTheme])

  return (
    <div ref={frameRef} className="app" data-theme={resolvedBaseTheme || 'light'}>
      {children}
    </div>
  )
}

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
  globalTypes: {
    cardinalTheme: {
      description: 'Cardinal app theme',
      toolbar: {
        title: 'Theme',
        icon: 'paintbrush',
        items: ['light', 'dark'],
        dynamicTitle: true,
      },
    },
    brand: {
      description: 'The brand Branded/ stories wear',
      toolbar: {
        title: 'Brand',
        icon: 'starhollow',
        items: BRANDS.map((brand) => ({ value: brand, title: brand[0].toUpperCase() + brand.slice(1) })),
        dynamicTitle: true,
      },
    },
    mode: {
      description: 'Light or dark, for Branded/ stories',
      toolbar: {
        title: 'Mode',
        icon: 'contrast',
        items: [{ value: 'light', title: 'Light' }, { value: 'dark', title: 'Dark' }],
        dynamicTitle: true,
      },
    },
    glass: {
      description: 'Glass, for Branded/ stories',
      toolbar: {
        title: 'Glass',
        icon: 'mirror',
        items: [{ value: 'off', title: 'Glass off' }, { value: 'on', title: 'Glass on' }],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: 'light',
    brand: 'theater',
    mode: 'light',
    glass: 'off',
  },
  decorators: [
    (Story, { context, title, globals }) => {
      if (isBrandedStory(title)) {
        const brand: Brand = BRANDS.find((id) => id === globals.brand) ?? 'theater'

        return (
          <ProviderWrapper store={store}>
            <BrandedFrame mode={globals.mode === 'dark' ? 'dark' : 'light'} glass={globals.glass === 'on'}>
              <BrandProvider brand={brand}>
                <Toasts>
                  <Story />
                </Toasts>
              </BrandProvider>
            </BrandedFrame>
          </ProviderWrapper>
        )
      }

      return (
        <ProviderWrapper store={store}>
          <ThemedStoryFrame toolbarTheme={context?.globals?.cardinalTheme}>
            <Story />
          </ThemedStoryFrame>
        </ProviderWrapper>
      )
    },
  ],
}

export default preview
