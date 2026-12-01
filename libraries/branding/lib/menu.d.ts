import * as react from "react";
import { ReactNode, Ref } from "react";
import { Menu as Menu$1 } from "@base-ui/react/menu";
import { RuleProps } from "./rule.js";
import "class-variance-authority/types";
import "@base-ui/react/separator";
import "class-variance-authority";
type MenuProps<Payload = unknown> = Omit<Menu$1.Root.Props<Payload>, "orientation">;
declare function Menu<Payload>(props: MenuProps<Payload>): react.JSX.Element;
declare function MenuTrigger<Payload>({ ref, ...props }: Menu$1.Trigger.Props<Payload> & {
    ref?: Ref<HTMLElement>;
}): react.JSX.Element;
type MenuContentProps = Omit<Menu$1.Popup.Props, "className" | "render"> & {
    className?: string;
    align?: Menu$1.Positioner.Props["align"];
    side?: Menu$1.Positioner.Props["side"];
    extruded?: boolean;
};
declare function MenuContent({ className, align, side, extruded, ...props }: MenuContentProps): react.JSX.Element;
type MenuGroupProps = Omit<Menu$1.Group.Props, "className" | "render"> & {
    label: ReactNode;
    className?: string;
};
declare function MenuGroup({ label, className, children, ...props }: MenuGroupProps): react.JSX.Element;
type MenuItemProps = Omit<Menu$1.Item.Props, "className"> & {
    className?: string;
};
declare function MenuItem({ className, ...props }: MenuItemProps): react.JSX.Element;
type MenuLinkItemProps = Omit<Menu$1.LinkItem.Props, "className"> & {
    className?: string;
};
declare function MenuLinkItem({ className, closeOnClick, ...props }: MenuLinkItemProps): react.JSX.Element;
type MenuRadioGroupProps = Omit<Menu$1.RadioGroup.Props, "className" | "render"> & {
    label: ReactNode;
    className?: string;
};
declare function MenuRadioGroup({ label, className, children, ...props }: MenuRadioGroupProps): react.JSX.Element;
type MenuRadioItemProps = Omit<Menu$1.RadioItem.Props, "className"> & {
    className?: string;
};
declare function MenuRadioItem({ className, children, ...props }: MenuRadioItemProps): react.JSX.Element;
type MenuSeparatorProps = Omit<RuleProps, "weight">;
declare function MenuSeparator({ className, ...props }: MenuSeparatorProps): react.JSX.Element;
export { Menu, MenuContent, MenuGroup, MenuItem, MenuLinkItem, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger };
export type { MenuContentProps, MenuGroupProps, MenuItemProps, MenuLinkItemProps, MenuProps, MenuRadioGroupProps, MenuRadioItemProps, MenuSeparatorProps };
