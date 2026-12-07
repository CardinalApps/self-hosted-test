import * as react from "react";
import { ComponentProps, ReactElement, ReactNode } from "react";
import { StatusProps, Status } from "./status.js";
import "class-variance-authority/types";
interface FigureWords {
    of: string;
    asOf: string;
    staleAsOf: string;
}
interface FigureProps extends Omit<ComponentProps<"div">, "children"> {
    name: string;
    value: string;
    unit?: string;
    of?: string;
    asOf: string;
    dateTime?: string;
    stale?: boolean;
    words?: FigureWords;
}
type TileFigures = readonly [
    FigureProps
] | readonly [
    FigureProps,
    FigureProps
] | readonly [
    FigureProps,
    FigureProps,
    FigureProps
];
interface TileProps extends Omit<ComponentProps<"a">, "children"> {
    name: string;
    href: string;
    figures: TileFigures;
    status?: ReactElement<StatusProps, typeof Status>;
    extruded?: boolean;
    children?: ReactNode;
}
declare function Tile({ name, href, figures, status, extruded, className, children, ...props }: TileProps): react.JSX.Element;
declare function TileRow({ className, children, ...props }: ComponentProps<"div">): react.JSX.Element;
export { Tile, TileRow };
export type { TileFigures, TileProps };
