import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Create } from "./Create";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <Create />
    </StrictMode>,
);
