import * as react from "react";
import { ComponentProps } from "react";
type SpinnerProps = Omit<ComponentProps<"span">, "children" | "aria-label"> & {
    label: string | null;
};
declare function Spinner({ label, className, ...props }: SpinnerProps): react.JSX.Element;
export { Spinner };
export type { SpinnerProps };
