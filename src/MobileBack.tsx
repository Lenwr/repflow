import { createContext, useContext } from "react";
import { ArrowLeft } from "lucide-react";
import "./mobile-back.css";

export const PageBack = createContext<(() => void) | null>(null);

export function MobileBack() {
  const back = useContext(PageBack);
  if (!back) return null;
  return (
    <button type="button" className="mobile-title-back" aria-label="Retour" onClick={back}>
      <ArrowLeft size={24} aria-hidden="true" />
    </button>
  );
}
