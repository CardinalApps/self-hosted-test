import * as react from "react";
import { ComponentProps } from "react";
import * as class_variance_authority_types from "class-variance-authority/types";
type BadgeTone = "neutral" | "label" | "good" | "warning" | "bad" | "info";
declare const badgeVariants: (props?: ({
    tone?: "neutral" | "label" | "good" | "warning" | "bad" | "info" | null | undefined;
} & class_variance_authority_types.ClassProp) | undefined) => string;
type NonEmpty<W> = [
    W
] extends [
    ""
] ? never : W;
interface BadgeProps<W extends string = string> extends Omit<ComponentProps<"span">, "children"> {
    tone?: BadgeTone;
    children: NonEmpty<W>;
}
declare function Badge<W extends string>({ tone, className, ...props }: BadgeProps<W>): react.JSX.Element;
export { Badge, badgeVariants };
export type { BadgeProps, BadgeTone };
