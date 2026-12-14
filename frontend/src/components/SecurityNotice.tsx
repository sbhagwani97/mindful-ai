import React from "react";
import { ShieldCheck } from "lucide-react";

interface SecurityNoticeProps {
  compact?: boolean;
}

export function SecurityNotice({ compact = false }: SecurityNoticeProps) {
  return (
    <div className="security-notice" role="note" aria-label="Password encryption standard">
      <ShieldCheck size={18} className="security-notice__icon" aria-hidden="true" />
      <div>
        <div className="security-notice__title">Argon2id password encryption</div>
        <p className="security-notice__body">
          {compact
            ? "Protected with OWASP-standard Argon2id salted memory-hard hashing in Supabase PostgreSQL."
            : "Encrypted with Argon2id (OWASP gold standard: 64 MiB memory-hard salted hashing) before storage in Supabase PostgreSQL. Plaintext passwords are never stored."}
        </p>
      </div>
    </div>
  );
}
