import * as react from "react";
import { ComponentProps } from "react";
import { Dialog as Dialog$1 } from "@base-ui/react/dialog";
declare const Dialog: <Payload>(props: Dialog$1.Root.Props<Payload>) => react.JSX.Element;
declare function DialogTrigger(props: Dialog$1.Trigger.Props): react.JSX.Element;
declare function DialogClose(props: Dialog$1.Close.Props): react.JSX.Element;
type DialogContentProps = Omit<Dialog$1.Popup.Props, "className" | "render"> & {
    className?: string;
    container?: Dialog$1.Portal.Props["container"];
    extruded?: boolean;
};
declare function DialogContent({ className, container, extruded, ...props }: DialogContentProps): react.JSX.Element;
declare function DialogTitle({ className, ...props }: Omit<Dialog$1.Title.Props, "render">): react.JSX.Element;
declare function DialogDescription({ className, ...props }: Omit<Dialog$1.Description.Props, "render">): react.JSX.Element;
declare function DialogFooter({ className, ...props }: ComponentProps<"div">): react.JSX.Element;
export { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger };
export type { DialogContentProps };
