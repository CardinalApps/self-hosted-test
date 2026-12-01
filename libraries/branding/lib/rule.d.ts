import * as react from "react";
import * as class_variance_authority_types from "class-variance-authority/types";
import { Separator } from "@base-ui/react/separator";
import { VariantProps } from "class-variance-authority";
declare const ruleVariants: (props?: ({
    weight?: "heavy" | "row" | null | undefined;
} & class_variance_authority_types.ClassProp) | undefined) => string;
type RuleProps = Omit<Separator.Props, "orientation" | "className"> & {
    className?: string;
    weight: NonNullable<VariantProps<typeof ruleVariants>["weight"]>;
};
declare function Rule({ weight, className, ...props }: RuleProps): react.JSX.Element;
export { Rule, ruleVariants };
export type { RuleProps };
