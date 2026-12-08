/**
 * @file The complete vocabulary of client side telemetry. Anything not
 * enumerated here cannot be captured, which is what keeps user data out of the
 * payload by construction rather than by review.
 */

export enum TelemetryEventType {
  PAGE_VIEW = 'page_view',
  SESSION_ENDED = 'session_ended',
  FEATURE_USED = 'feature_used',
}

/**
 * Interactions that only the browser can observe. Deliberately short, and
 * limited to what is actually reported today: a member that nothing emits is
 * a claim the code does not back up.
 */
export enum TelemetryFeature {
  SEARCH = 'search',
  KEYBOARD_SHORTCUT_USED = 'keyboard_shortcut_used',
  CONTEXT_MENU_OPENED = 'context_menu_opened',
}

/**
 * Props are always a closed set of enumerated or bucketed values. The type is
 * intentionally not widened to `unknown`, so a free text value cannot be
 * passed without changing this file.
 */
export type TelemetryEventProps =
  | { route: string }
  | { feature: TelemetryFeature }
  | { duration: string }

export type TelemetryEvent = {
  type: TelemetryEventType,
  props?: TelemetryEventProps,
}
