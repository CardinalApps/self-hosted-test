import * as react from "react";
import { useRender } from "@base-ui/react/use-render";
type LabelProps = useRender.ComponentProps<"span">;
declare function Label({ render, className, ...props }: LabelProps): react.ReactElement<unknown, string | react.JSXElementConstructor<any>>;
export { Label };
export type { LabelProps };
