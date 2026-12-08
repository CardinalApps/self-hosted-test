import * as react from "react";
import { ReactNode } from "react";
import { Select as Select$1 } from "@base-ui/react/select";
interface SelectOption {
    readonly value: string;
    readonly label: string;
    readonly disabled?: boolean;
}
type SelectProps = Omit<Select$1.Root.Props<string>, "items" | "multiple" | "children" | "itemToStringLabel" | "itemToStringValue" | "isItemEqualToValue"> & {
    label: ReactNode;
    help?: ReactNode;
    placeholder?: ReactNode;
    options: readonly SelectOption[];
    extruded?: boolean;
    className?: string;
};
declare function Select({ label, help, placeholder, options, extruded, className, disabled, ...props }: SelectProps): react.JSX.Element;
export { Select };
export type { SelectOption, SelectProps };
