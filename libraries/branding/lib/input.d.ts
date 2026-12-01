import * as react from "react";
import { ReactNode } from "react";
import { Field } from "@base-ui/react/field";
type InputProps = Omit<Field.Control.Props, "className" | "render"> & {
    label: ReactNode;
    help?: ReactNode;
    error?: ReactNode;
    extruded?: boolean;
    className?: string;
};
declare function Input({ label, help, error, className, disabled, extruded, ...props }: InputProps): react.JSX.Element;
export { Input };
export type { InputProps };
