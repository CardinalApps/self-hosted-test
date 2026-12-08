import * as react from "react";
import { ReactNode } from "react";
interface ComboboxOption {
    readonly value: string;
    readonly label: string;
    readonly disabled?: boolean;
}
interface ComboboxMessages {
    readonly any: string;
    readonly one: string;
    readonly other: string;
    readonly separator: string;
    readonly atLeast: string;
    readonly atMost: string;
    readonly empty: string;
    readonly remove: string;
}
interface Shared {
    label: ReactNode;
    help?: ReactNode;
    options: readonly ComboboxOption[];
    locale: string;
    messages: ComboboxMessages;
    extruded?: boolean;
    name?: string;
    disabled?: boolean;
    defaultOpen?: boolean;
    className?: string;
}
interface Many extends Shared {
    multiple: true;
    value?: readonly string[];
    defaultValue?: readonly string[];
    onValueChange?: (value: string[]) => void;
    min?: number;
    max?: number;
    compact?: boolean;
}
interface One extends Shared {
    multiple?: false;
    value?: string | null;
    defaultValue?: string | null;
    onValueChange?: (value: string | null) => void;
    min?: never;
    max?: never;
    compact?: never;
}
type ComboboxProps = Many | One;
declare function Combobox(props: ComboboxProps): react.JSX.Element;
export { Combobox };
export type { ComboboxMessages, ComboboxOption, ComboboxProps };
