import * as react from "react";
import { ComponentPropsWithRef } from "react";
import * as class_variance_authority_types from "class-variance-authority/types";
import { useRender } from "@base-ui/react/use-render";
declare const tokenNames: {
    readonly color: readonly [
        "accent",
        "accent-amber",
        "accent-deep",
        "action-blue",
        "action-green",
        "action-orange",
        "data-category-1",
        "data-category-2",
        "data-category-3",
        "data-category-4",
        "data-category-5",
        "data-diverging-1",
        "data-diverging-2",
        "data-diverging-3",
        "data-diverging-4",
        "data-diverging-5",
        "data-diverging-6",
        "data-diverging-7",
        "data-sequential-1",
        "data-sequential-2",
        "data-sequential-3",
        "data-sequential-4",
        "data-sequential-5",
        "data-sequential-6",
        "data-sequential-7",
        "depth",
        "depth-on-accent",
        "disabled",
        "focus",
        "focus-on-accent",
        "glass",
        "glass-strong",
        "glow",
        "ground",
        "ground-low",
        "ink-on-light",
        "label",
        "on-accent",
        "on-action-blue",
        "on-action-green",
        "on-action-orange",
        "on-ink-accent-deep",
        "on-ink-depth",
        "on-ink-focus",
        "on-ink-ground",
        "on-ink-ground-low",
        "on-ink-label",
        "on-ink-rule",
        "on-ink-status-bad",
        "on-ink-status-busy",
        "on-ink-status-good",
        "on-ink-status-info",
        "on-ink-status-warning",
        "on-ink-surface-hover",
        "on-ink-surface-raised",
        "on-ink-text",
        "on-ink-text-body",
        "on-ink-text-soft",
        "rule",
        "scrim",
        "selection",
        "selection-text",
        "solid-circle",
        "solid-square",
        "solid-triangle",
        "status-bad",
        "status-busy",
        "status-good",
        "status-info",
        "status-warning",
        "surface-hover",
        "surface-raised",
        "surface-selected",
        "surface-selected-bar",
        "surface-selected-text",
        "text",
        "text-body",
        "text-soft"
    ];
    readonly font: readonly [
        "display",
        "icon",
        "mono",
        "numeric",
        "text",
        "wordmark"
    ];
    readonly type: readonly [
        "body",
        "body-s",
        "display-l",
        "display-m",
        "display-xl",
        "heading",
        "label",
        "title",
        "wordmark"
    ];
    readonly space: readonly [
        "2xs",
        "l",
        "m",
        "s",
        "xl",
        "xs"
    ];
    readonly size: readonly [
        "dialog",
        "figure-display-m",
        "figure-heading",
        "media-poster",
        "media-square",
        "media-wide",
        "toast"
    ];
    readonly radius: readonly [
        "card",
        "circle",
        "dialog",
        "panel",
        "progress",
        "thumbnail"
    ];
    readonly rule: readonly [
        "bar",
        "heavy",
        "row"
    ];
    readonly depth: readonly [
        "extrude-l",
        "extrude-m",
        "extrude-s",
        "glow-focus",
        "raised-l",
        "raised-m",
        "raised-s",
        "rest-l",
        "rest-m",
        "rest-s",
        "shadow-panel",
        "shadow-raised"
    ];
    readonly motion: readonly [
        "delay-hover",
        "duration-base",
        "duration-fast",
        "duration-slow",
        "easing",
        "properties"
    ];
    readonly interaction: readonly [
        "active",
        "focus",
        "hover",
        "selected"
    ];
};
type TextStep = (typeof tokenNames)["type"][number];
declare const isHeading: {
    readonly "display-xl": true;
    readonly "display-l": true;
    readonly "display-m": true;
    readonly heading: true;
    readonly title: true;
    readonly body: false;
    readonly "body-s": false;
    readonly label: false;
    readonly wordmark: false;
};
type HeadingStep = {
    [S in TextStep]: (typeof isHeading)[S] extends true ? S : never;
}[TextStep];
type RunningStep = Exclude<TextStep, HeadingStep>;
declare const textVariants: (props?: ({
    step?: "label" | "wordmark" | "body" | "body-s" | "display-l" | "display-m" | "display-xl" | "heading" | "title" | null | undefined;
    mono?: boolean | null | undefined;
} & class_variance_authority_types.ClassProp) | undefined) => string;
type HeadingProps = Omit<ComponentPropsWithRef<"h2">, "children"> & {
    step: HeadingStep;
    level: 1 | 2 | 3 | 4 | 5 | 6;
    mono?: never;
    render?: never;
    children?: ComponentPropsWithRef<"h2">["children"];
};
type RunningProps = useRender.ComponentProps<"p"> & {
    step?: RunningStep;
    level?: never;
    mono?: boolean;
};
type TextProps = HeadingProps | RunningProps;
declare function Text(props: TextProps): react.ReactElement<unknown, string | react.JSXElementConstructor<any>>;
export { Text, textVariants };
export type { TextProps, TextStep };
