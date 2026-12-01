import * as react from "react";
import { ReactNode } from "react";
import { Tooltip as Tooltip$1 } from "@base-ui/react/tooltip";
declare function TooltipProvider(props: Tooltip$1.Provider.Props): react.JSX.Element;
declare function Tooltip({ open, defaultOpen, onOpenChange, ...props }: Tooltip$1.Root.Props): react.JSX.Element;
declare function TooltipTrigger({ ref, delay, ...props }: Tooltip$1.Trigger.Props): react.JSX.Element;
type TooltipContentProps = Omit<Tooltip$1.Popup.Props, "className" | "id" | "role"> & {
    className?: string;
    shortcut?: ReactNode;
    side?: Tooltip$1.Positioner.Props["side"];
    extruded?: boolean;
};
declare function TooltipContent({ className, children, shortcut, side, extruded, ...props }: TooltipContentProps): react.JSX.Element;
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
export type { TooltipContentProps };
