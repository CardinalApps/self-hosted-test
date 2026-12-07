import * as react from "react";
import { ComponentProps } from "react";
import { Dialog } from "@base-ui/react/dialog";
type SheetSide = "auto" | "bottom" | "end";
declare const Sheet: <Payload>(props: Dialog.Root.Props<Payload>) => react.JSX.Element;
declare function SheetTrigger(props: Dialog.Trigger.Props): react.JSX.Element;
declare function SheetClose(props: Dialog.Close.Props): react.JSX.Element;
type SheetContentProps = Omit<Dialog.Popup.Props, "className" | "render"> & {
    className?: string;
    side?: SheetSide;
    container?: Dialog.Portal.Props["container"];
};
declare function SheetContent({ className, side, container, ...props }: SheetContentProps): react.JSX.Element;
declare function SheetHeader({ className, ...props }: ComponentProps<"div">): react.JSX.Element;
declare function SheetTitle({ className, ...props }: Omit<Dialog.Title.Props, "render">): react.JSX.Element;
declare function SheetDescription({ className, ...props }: Omit<Dialog.Description.Props, "render">): react.JSX.Element;
export { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger };
export type { SheetContentProps, SheetSide };
