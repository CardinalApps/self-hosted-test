export const STORE_KEY = 'layout'

export enum PAGE_LAYOUT {
  'standard' = 'standard',
  'thin' = 'thin',
  'full' = 'full',
  'fixed' = 'fixed',
  'files' = 'files',
  'virtual' = 'virtual',
  'procedural' = 'procedural',
}

export type PageBehavior = {
  forceSidebarCollapse: boolean,
  showCollapseControl: boolean,
  showBackground: boolean,
}

export const PAGE_BEHAVIORS = Object.freeze({
  [PAGE_LAYOUT.standard]: Object.freeze({
    forceSidebarCollapse: false,
    showCollapseControl: true,
    showBackground: false,
  }),
  [PAGE_LAYOUT["thin"]]: Object.freeze({
    forceSidebarCollapse: false,
    showCollapseControl: true,
    showBackground: false,
  }),
  [PAGE_LAYOUT["full"]]: Object.freeze({
    forceSidebarCollapse: true,
    showCollapseControl: false,
    showBackground: true,
  }),
  [PAGE_LAYOUT["fixed"]]: Object.freeze({
    forceSidebarCollapse: false,
    showCollapseControl: true,
    showBackground: false,
  }),
  [PAGE_LAYOUT["files"]]: Object.freeze({
    forceSidebarCollapse: true,
    showCollapseControl: false,
    showBackground: true,
  }),
  [PAGE_LAYOUT["virtual"]]: Object.freeze({
    forceSidebarCollapse: false,
    showCollapseControl: true,
    showBackground: false,
  }),
  [PAGE_LAYOUT["procedural"]]: Object.freeze({
    forceSidebarCollapse: false,
    showCollapseControl: true,
    showBackground: false,
  }),
})

// A full-bleed page runs under the sidebar rail the way the full layout does, so the rail is locked shut on its pill
export const FULL_BLEED_BEHAVIOR: PageBehavior = Object.freeze({
  forceSidebarCollapse: true,
  showCollapseControl: false,
  showBackground: true,
})

// The sidebar behavior for a page, which a full-bleed page overrides whatever its layout
export const resolvePageBehavior = (layout: string, fullBleed = false): PageBehavior => {
  return fullBleed ? FULL_BLEED_BEHAVIOR : PAGE_BEHAVIORS[layout]
}

export enum SIDEBAR_MODE {
  'collapsed' = 'collapsed',
  'expanded' = 'expanded',
}

export enum SCROLL_RESTORATION_KEYS {
  'page' = 'page',
  'virtual' = 'virtual',
}
