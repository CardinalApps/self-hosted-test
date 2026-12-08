import * as react from "react";
import { HTMLAttributes } from "react";
type AvatarKind = "cardinal" | "guest";
type AvatarSize = "sm" | "md" | "lg";
type AvatarProps = Omit<HTMLAttributes<HTMLSpanElement>, "children" | "role" | "aria-label" | "aria-hidden"> & {
    name?: string | null;
    kind?: AvatarKind;
    size?: AvatarSize;
    label: string | null;
};
declare function Avatar({ name, kind, size, label, className, ...props }: AvatarProps): react.JSX.Element;
export { Avatar };
export type { AvatarKind, AvatarProps, AvatarSize };
