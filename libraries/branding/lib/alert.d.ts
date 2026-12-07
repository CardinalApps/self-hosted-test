import * as react from "react";
import { ComponentProps, ReactNode } from "react";
import * as class_variance_authority_types from "class-variance-authority/types";
import { StatusWord } from "./status.js";
type AlertTone = "good" | "warning" | "bad" | "info";
declare const alertVariants: (props?: ({
    tone?: "good" | "warning" | "bad" | "info" | null | undefined;
} & class_variance_authority_types.ClassProp) | undefined) => string;
interface AlertProps extends Omit<ComponentProps<"div">, "title" | "role"> {
    tone: AlertTone;
    title: StatusWord;
    children?: ReactNode;
    actions?: ReactNode;
}
declare function Alert({ tone, title, children, actions, className, ...props }: AlertProps): react.JSX.Element;
export { Alert, alertVariants };
export type { AlertProps, AlertTone };
