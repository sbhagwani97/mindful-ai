import React from "react";
import { ShieldCheck } from "lucide-react";

interface SecurityNoticeProps {
  compact?: boolean;
}

export function SecurityNotice({ compact = false }: SecurityNoticeProps) {
  return (
    <div className="security-notice" role="note" aria-label="Password security notice">
      <ShieldCheck size={18} className="security-notice__icon" aria-hidden="true" />
      <div>
        <div className="security-notice__title">Highest-standard password protection</div>
        <p className="security-notice__body">
          {compact
            ? "Protected with industry-leading, salted password encryption. Plaintext passwords are never stored."
            : "Your password is protected with the highest industry-standard salted encryption before it is saved. Plaintext passwords are never stored or readable by anyone."}
        </p>
      </div>
    </div>
  );
}
