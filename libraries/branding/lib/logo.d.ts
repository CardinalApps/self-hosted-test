import * as react from "react";
import { ComponentProps } from "react";
import * as class_variance_authority_types from "class-variance-authority/types";
type LogoSize = "s" | "l";
type LogoProps = Omit<ComponentProps<"span">, "children"> & {
    size?: LogoSize;
    wordmark?: boolean | string;
    alt?: string;
};
declare const logoVariants: (props?: ({
    size?: "s" | "l" | null | undefined;
} & class_variance_authority_types.ClassProp) | undefined) => string;
declare function Logo({ size, wordmark, alt, className, ...props }: LogoProps): react.JSX.Element;
export { Logo, logoVariants };
export type { LogoProps, LogoSize };
