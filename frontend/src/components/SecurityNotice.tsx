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
        <div className="security-notice__title">Highest-standard password encryption</div>
        <p className="security-notice__body">
          {compact
            ? "Your password is encrypted with the highest security standard and is never stored as readable text."
            : "Your password is encrypted with the highest security standard before it is saved. Readable passwords are never stored or visible to anyone."}
        </p>
      </div>
    </div>
  );
}
