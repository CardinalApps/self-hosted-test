import * as react from "react";
import { ComponentProps } from "react";
import { useRender } from "@base-ui/react/use-render";
type CardProps = useRender.ComponentProps<"div"> & {
    extruded?: boolean;
};
declare function Card({ className, render, extruded, ...props }: CardProps): react.ReactElement<unknown, string | react.JSXElementConstructor<any>>;
declare function CardHeader({ className, ...props }: ComponentProps<"div">): react.JSX.Element;
declare function CardBody({ className, ...props }: ComponentProps<"div">): react.JSX.Element;
declare function CardContent({ className, ...props }: ComponentProps<"div">): react.JSX.Element;
declare function CardFooter({ className, ...props }: ComponentProps<"div">): react.JSX.Element;
type CardMediaShape = "wide" | "square" | "poster";
type CardMediaProps = Omit<ComponentProps<"img">, "alt" | "className"> & {
    alt: string;
    shape: CardMediaShape;
    side?: "top" | "start";
    className?: string;
};
declare function CardMedia({ alt, shape, side, className, ...props }: CardMediaProps): react.JSX.Element;
export { Card, CardBody, CardContent, CardFooter, CardHeader, CardMedia };
export type { CardMediaProps, CardMediaShape, CardProps };
