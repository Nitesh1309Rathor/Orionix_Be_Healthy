"use client";

import { useEffect, useRef } from "react";
import { Check, Gift, Sparkles, X } from "lucide-react";
import { formatPrice } from "@/lib/api";

export function WelcomeOfferPopup({ discount, onClose }: { discount: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (dialog.current && !dialog.current.open) dialog.current.showModal(); }, []);
  return <dialog ref={dialog} className="welcome-popup" aria-labelledby="welcome-title" onClose={onClose}>
    <button type="button" className="welcome-popup-close" aria-label="Close offer" onClick={() => dialog.current?.close()}><X size={20} /></button>
    <div className="welcome-popup-icon"><Gift size={32} aria-hidden="true" /><Sparkles size={19} className="welcome-popup-sparkle" aria-hidden="true" /></div>
    <span className="welcome-popup-label">A LITTLE SOMETHING FOR YOU</span>
    <h2 id="welcome-title">Your welcome offer is here!</h2>
    <p>We’ve applied <strong>{formatPrice(discount)} off</strong> to your order automatically.</p>
    <div className="welcome-popup-ticket"><span>WELCOME OFFER</span><strong><Check size={16} aria-hidden="true" /> Applied</strong></div>
    <button type="button" className="welcome-popup-button" onClick={() => dialog.current?.close()}>Great, continue to checkout</button>
  </dialog>;
}
