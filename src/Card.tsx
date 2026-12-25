/** One stage of the flow: what it is, where it stands, and its controls. */
export function Card({ title, text, badge, state, children }: { title: string; text?: string; badge: string; state?: "ok" | "busy" | "no"; children: React.ReactNode }) {
    return (
        <section className={`card ${state ?? ""}`}>
            <header className="card-head">
                <div>
                    <h2>{title}</h2>
                    {text && <p>{text}</p>}
                </div>
                <span className="badge">{badge}</span>
            </header>
            <div className="card-body">{children}</div>
        </section>
    );
}
