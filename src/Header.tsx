import { useState, type ReactNode } from "react";
import type { Variant } from "./Code";
import { PixelIcon } from "./Pixel";

const REPO = "https://github.com/blueshift-gg/nanobuffer";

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

/** The Blueshift product header: mark on the left, links on the right, a rule underneath. */
export function Header({ variant, current, children }: { variant: Variant; current?: "docs" | "create"; children?: ReactNode }) {
    const link = (page: "docs" | "create", label: string) => (
        <a className={`bar-link${current === page ? " on" : ""}`} href={`/${page}/${programQuery(variant)}`} aria-current={current === page ? "page" : undefined}>{label}</a>
    );
    return (
        <header className={`bar page-${variant}`} id="top">
            <a className="mark" href={`/${programQuery(variant)}`} aria-label={`${variant}buffer home`}>
                <span className="mark-face" key={variant}><PixelIcon name={variant} size={18} />{variant}buffer</span>
            </a>
            <nav className="bar-right">
                {link("docs", "Docs")}
                {link("create", "Create")}
                <a className="bar-link" href={REPO} target="_blank" rel="noopener">GitHub</a>
                {children}
            </nav>
        </header>
    );
}
