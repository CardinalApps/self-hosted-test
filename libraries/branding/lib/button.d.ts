import * as react from "react";
import * as class_variance_authority_types from "class-variance-authority/types";
import { Button as Button$1 } from "@base-ui/react/button";
import { VariantProps } from "class-variance-authority";
declare const pressReach = "relative active:before:absolute active:before:content-[''] active:before:-inset-[calc(var(--cb-rule-row)+var(--cb-space-2xs))]";
declare const buttonShape = "rounded-[calc(infinity*var(--cb-radius-card))]";
declare const buttonVariants: (props?: ({
    intent?: "primary" | "secondary" | "danger" | "green" | "blue" | "orange" | "ghost" | null | undefined;
    size?: "sm" | "md" | "lg" | null | undefined;
    extruded?: boolean | null | undefined;
} & class_variance_authority_types.ClassProp) | undefined) => string;
type ButtonProps = Omit<Button$1.Props, "className"> & Omit<VariantProps<typeof buttonVariants>, "extruded"> & {
    className?: string;
    extruded?: boolean;
};
declare function Button({ className, intent, size, extruded, ...props }: ButtonProps): react.JSX.Element;
export { Button, buttonShape, buttonVariants, pressReach };
export type { ButtonProps };
