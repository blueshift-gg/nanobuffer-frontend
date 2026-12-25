import { useState, type ReactNode } from "react";
import type { Variant } from "./Code";
import { PixelIcon } from "./Pixel";

const REPO = "https://github.com/blueshift-gg/nanobuffer";
const NAMES: Record<Variant, string> = { nano: "nano", sigma: "sigma" };

export const programQuery = (v: Variant) => (v === "sigma" ? "?program=sigmabuffer" : "");

/** The chosen program, kept in the URL so it follows you from page to page. */
export function useVariant(): [Variant, (v: Variant) => void] {
    const [variant, set] = useState<Variant>(() => (new URLSearchParams(location.search).get("program") === "sigmabuffer" ? "sigma" : "nano"));
    return [variant, (v) => {
        set(v);
        const url = new URL(location.href);
        if (v === "sigma") url.searchParams.set("program", "sigmabuffer");
        else url.searchParams.delete("program");
        history.replaceState(null, "", url);
    }];
}

/** The site header: the two programs are the brand, and picking one is the switch. */
export function Header({ variant, onVariant, current, children }: { variant: Variant; onVariant: (v: Variant) => void; current?: "docs"; children?: ReactNode }) {
    const onKey = (e: React.KeyboardEvent) => {
        if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
        e.preventDefault();
        const next: Variant = variant === "nano" ? "sigma" : "nano";
        onVariant(next);
        (e.currentTarget.querySelector(`[data-v="${next}"]`) as HTMLElement | null)?.focus();
    };
    return (
        <header className={`bar page-${variant}`} id="top">
            <div className="bar-in">
                <div className="switch" role="radiogroup" aria-label="Program" onKeyDown={onKey}>
                    {(["nano", "sigma"] as const).map((v) => {
                        const on = v === variant;
                        return (
                            <button key={v} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} data-v={v} className={on ? "on" : ""} onClick={() => onVariant(v)} aria-label={`${NAMES[v]}buffer`}>
                                <PixelIcon key={on ? "on" : "off"} name={v} size={16} animate={on} />
                                <span>{NAMES[v]}<span className="tail">buffer</span></span>
                            </button>
                        );
                    })}
                </div>
                <nav className="bar-right">
                    <a className={`bar-link${current === "docs" ? " on" : ""}`} href={`/docs/${programQuery(variant)}`} aria-current={current === "docs" ? "page" : undefined}>Docs</a>
                    <a className="bar-link" href={REPO} target="_blank" rel="noopener">GitHub</a>
                    {children ?? <a className="btn btn-ink" href={`/create/${programQuery(variant)}`}>Create</a>}
                </nav>
            </div>
        </header>
    );
}
