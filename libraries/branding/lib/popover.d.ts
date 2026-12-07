import * as react from "react";
import { Popover as Popover$1 } from "@base-ui/react/popover";
declare function Popover<Payload>(props: Omit<Popover$1.Root.Props<Payload>, "modal">): react.JSX.Element;
declare function PopoverTrigger<Payload>({ ref, ...props }: Popover$1.Trigger.Props<Payload>): react.JSX.Element;
type PopoverContentProps = Omit<Popover$1.Popup.Props, "className" | "render"> & {
    className?: string;
    side?: Popover$1.Positioner.Props["side"];
    align?: Popover$1.Positioner.Props["align"];
    extruded?: boolean;
};
declare function PopoverContent({ className, side, align, extruded, ...props }: PopoverContentProps): react.JSX.Element;
declare function PopoverTitle({ className, ...props }: Omit<Popover$1.Title.Props, "render">): react.JSX.Element;
declare function PopoverDescription({ className, ...props }: Omit<Popover$1.Description.Props, "render">): react.JSX.Element;
declare function PopoverClose(props: Popover$1.Close.Props): react.JSX.Element;
export { Popover, PopoverClose, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger };
export type { PopoverContentProps };
