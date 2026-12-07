import * as react from "react";
import { Tabs as Tabs$1 } from "@base-ui/react/tabs";
type TabsProps = Omit<Tabs$1.Root.Props, "className"> & {
    className?: string;
};
declare function Tabs({ className, ...props }: TabsProps): react.JSX.Element;
type TabsListProps = Omit<Tabs$1.List.Props, "className"> & {
    className?: string;
};
declare function TabsList({ className, activateOnFocus, children, ...props }: TabsListProps): react.JSX.Element;
type TabsTriggerProps = Omit<Tabs$1.Tab.Props, "className"> & {
    className?: string;
};
declare function TabsTrigger({ className, ...props }: TabsTriggerProps): react.JSX.Element;
type TabsContentProps = Omit<Tabs$1.Panel.Props, "className"> & {
    className?: string;
};
declare function TabsContent({ className, keepMounted, ...props }: TabsContentProps): react.JSX.Element;
export { Tabs, TabsContent, TabsList, TabsTrigger };
export type { TabsContentProps, TabsListProps, TabsProps, TabsTriggerProps };
