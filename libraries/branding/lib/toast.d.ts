import * as react from "react";
import { ReactNode } from "react";
import { Toast } from "@base-ui/react/toast";
import { StatusTone } from "./status.js";
import "class-variance-authority/types";
declare const toastLimits: {
    readonly title: 40;
    readonly body: 120;
};
interface ToastCopy {
    title: string;
    body?: string;
}
declare function refuseOverlong({ title, body }: ToastCopy): void;
declare function readingTime({ title, body }: ToastCopy): number;
interface ToastAction {
    label: string;
    onClick?: () => void;
    href?: string;
}
interface ToastOptions extends ToastCopy {
    tone: StatusTone;
    action?: ToastAction;
    timeout?: number;
    id?: string;
}
declare function useToast(): {
    add: ({ tone, title, body, timeout, id, action }: ToastOptions) => string;
    close: (toastId?: string) => void;
};
declare function ToastProvider({ children, limit }: {
    children?: ReactNode;
    limit?: number;
}): react.JSX.Element;
interface ToasterProps {
    container?: Toast.Portal.Props["container"];
    extruded?: boolean;
    dismissLabel?: string;
    className?: string;
}
declare function Toaster({ container, extruded, dismissLabel, className }: ToasterProps): react.JSX.Element;
export { ToastProvider, Toaster, readingTime, refuseOverlong, toastLimits, useToast };
export type { ToastAction, ToastCopy, ToastOptions, ToasterProps };
