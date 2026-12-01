import * as react from "react";
import { ComponentProps, ReactNode } from "react";
type SignInState = "idle" | "checking" | "error" | "expired" | "unreachable";
interface SignInWords {
    checking: string;
    error: string;
    expired: string;
    unreachable: (server: string) => string;
    unreachableUnnamed: string;
    tryAgain: string;
    signInAgain: string;
}
type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
interface SignInFrameProps extends Omit<ComponentProps<"div">, "children"> {
    product: {
        name: string;
        logo?: ReactNode;
    };
    state?: SignInState;
    message?: string;
    server?: {
        name: string;
        address?: string;
    };
    onRetry?: () => void;
    onSignInAgain?: () => void;
    footer?: ReactNode;
    backdrop?: ReactNode;
    headingLevel?: HeadingLevel;
    words?: Partial<SignInWords>;
    children?: ReactNode;
}
declare function SignInFrame({ product, state, message, server, onRetry, onSignInAgain, footer, backdrop, headingLevel, words: given, children, className, ...props }: SignInFrameProps): react.JSX.Element;
interface SignInProvider {
    id: string;
    name: string;
    mark?: ReactNode;
}
interface SignInProvidersWords {
    label: (name: string) => string;
    signingIn: string;
}
interface SignInProvidersProps extends Omit<ComponentProps<"div">, "children"> {
    providers: readonly SignInProvider[];
    pending?: string;
    onSignIn: (id: string) => void;
    words?: Partial<SignInProvidersWords>;
}
declare function SignInProviders({ providers, pending, onSignIn, words: given, className, ...props }: SignInProvidersProps): react.JSX.Element;
type LocalNameKind = "username" | "email" | "name";
interface LocalSignInWords {
    username: string;
    email: string;
    name: string;
    password: string;
    staySignedIn: string;
    forgotPassword: string;
    signIn: string;
    signingIn: string;
    signingInTo: (server: string) => string;
}
interface LocalSignInSubmission {
    name: string;
    password: string;
    staySignedIn: boolean;
}
interface LocalSignInProps extends Omit<ComponentProps<"form">, "onSubmit" | "children"> {
    nameKind?: LocalNameKind;
    server?: {
        name: string;
    };
    offerStaySignedIn?: boolean;
    forgotPassword?: {
        href: string;
    };
    defaultName?: string;
    submitting?: boolean;
    error?: string;
    autoFocus?: boolean;
    words?: Partial<LocalSignInWords>;
    onSubmit: (submission: LocalSignInSubmission) => void;
}
declare function LocalSignIn({ nameKind, server, offerStaySignedIn, forgotPassword, defaultName, submitting, error, autoFocus, words: given, onSubmit, className, ...props }: LocalSignInProps): react.JSX.Element;
export { LocalSignIn, SignInFrame, SignInProviders };
export type { LocalNameKind, LocalSignInProps, LocalSignInSubmission, LocalSignInWords, SignInFrameProps, SignInProvider, SignInProvidersProps, SignInProvidersWords, SignInState, SignInWords };
