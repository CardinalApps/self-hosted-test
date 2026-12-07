import * as react from "react";
import { ButtonProps } from "./button.js";
import "class-variance-authority/types";
import "@base-ui/react/button";
import "class-variance-authority";
declare const drawings: {
    replay: react.JSX.Element;
    debug: react.JSX.Element;
    take: react.JSX.Element;
    done: react.JSX.Element;
};
type IconGlyph = keyof typeof drawings;
declare const glyphs: IconGlyph[];
type IconButtonProps = Omit<ButtonProps, "children" | "size" | "aria-label"> & {
    glyph: IconGlyph;
    label: string;
};
declare function IconButton({ glyph, label, intent, className, ...props }: IconButtonProps): react.JSX.Element;
export { IconButton, glyphs };
export type { IconButtonProps, IconGlyph };
