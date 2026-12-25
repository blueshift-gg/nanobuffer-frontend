import { useState } from "react";
import type { Variant } from "./Code";
import { LangIcon } from "./LangIcon";

/** The two install commands: the SDK for your app, the crate for your program. */
export function Install({ variant }: { variant: Variant }) {
    const INSTALL: { lang: "ts" | "rust"; cmd: string }[] = [
        { lang: "ts", cmd: `npm i @blueshift-gg/${variant === "nano" ? "nanobuffer" : "sigmabuffer"}` },
        { lang: "rust", cmd: `cargo add ${variant === "nano" ? "nanobuffer" : "sigmabuffer"}` },
    ];
    const [copied, setCopied] = useState("");
    const copy = (cmd: string) => {
        navigator.clipboard?.writeText(cmd);
        setCopied(cmd);
        setTimeout(() => setCopied((c) => (c === cmd ? "" : c)), 1500);
    };
    return (
        <div className="install">
            {INSTALL.map(({ lang, cmd }) => (
                <button key={cmd} type="button" className="install-line" onClick={() => copy(cmd)} aria-label={`Copy ${cmd}`}>
                    <LangIcon lang={lang} size={16} />
                    <code>{cmd}</code>
                    <span className="install-copy">{copied === cmd ? "Copied" : "Copy"}</span>
                </button>
            ))}
        </div>
    );
}
