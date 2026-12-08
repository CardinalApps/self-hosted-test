import * as react from "react";
import { ComponentProps } from "react";
type SkeletonProps = Omit<ComponentProps<"span">, "children">;
declare function Skeleton({ className, ...props }: SkeletonProps): react.JSX.Element;
export { Skeleton };
export type { SkeletonProps };
