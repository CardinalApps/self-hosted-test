import * as react from "react";
import { ComponentProps } from "react";
import * as class_variance_authority_types from "class-variance-authority/types";
type StatusTone = "good" | "warning" | "bad" | "info" | "busy";
declare const statusVariants: (props?: ({
    tone?: "good" | "warning" | "bad" | "info" | "busy" | null | undefined;
} & class_variance_authority_types.ClassProp) | undefined) => string;
type StatusWord = string | readonly (string | number)[];
type NonEmpty<W> = [
    W
] extends [
    ""
] ? never : W;
interface StatusProps<W extends StatusWord = StatusWord> extends Omit<ComponentProps<"span">, "children"> {
    tone: StatusTone;
    children: NonEmpty<W>;
}
declare function Status<W extends StatusWord>({ tone, children, className, ...props }: StatusProps<W>): react.JSX.Element;
export { Status, statusVariants };
export type { StatusProps, StatusTone, StatusWord };
