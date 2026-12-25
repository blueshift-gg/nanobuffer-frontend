export type Variant = "nano" | "sigma";

const KEYWORDS = new Set(
    "use fn let const pub if else return for while loop match struct impl mod crate as mut ref async await import from export type function new while of in".split(" "),
);
const TOKEN = /(\/\/[^\n]*)|("(?:[^"\\]|\\.)*")|(#!?\[[^\]]*\])|\b(\d[\d_]*)\b|([A-Za-z_][A-Za-z0-9_]*!?)/g;

/** A small highlighter: comments, strings, attributes, numbers, keywords, types. */
export function highlight(src: string) {
    const out: React.ReactNode[] = [];
    let last = 0;
    for (const m of src.matchAll(TOKEN)) {
        const [text, comment, str, attr, num, word] = m;
        const at = m.index!;
        if (at > last) out.push(src.slice(last, at));
        const cls = comment ? "t-com" : str ? "t-str" : attr ? "t-attr" : num ? "t-num" : word?.endsWith("!") ? "t-mac" : word && KEYWORDS.has(word) ? "t-key" : word && /^[A-Z]/.test(word) ? "t-type" : "";
        out.push(cls ? <span key={at} className={cls}>{text}</span> : text);
        last = at + text.length;
    }
    out.push(src.slice(last));
    return out;
}
