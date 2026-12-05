import { useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function inviteError(error) {
  const status = Number(error?.response?.status ?? error?.status);
  if (status === 401 || status === 403) return "Your admin session could not send this invitation. Sign in as an admin and try again.";
  if (status === 409) return "An account or invitation already exists for this email.";
  if (status === 429) return "Too many invitations. Wait a bit before trying again.";
  return "The invitation could not be confirmed. Check for an existing account or invitation before retrying.";
}

export default function InviteNewUser() {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);
  const inFlight = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (user?.role !== "admin" || inFlight.current) return;
    const recipient = email.trim().toLowerCase();
    if (recipient.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      setNotice({ error: true, text: "Enter a valid email address." });
      return;
    }

    inFlight.current = true;
    setSending(true);
    setNotice(null);
    try {
      // Base44 handles authenticated authorization, email delivery and account setup.
      // Invitations from this screen never grant an administrative role.
      const result = await base44.auth.inviteUser(recipient, "user");
      if (result === false || result?.success === false || result?.error) {
        setNotice({ error: true, text: inviteError(result) });
        return;
      }
      setNotice({ error: false, text: "Invitation sent. The account will be active after the recipient accepts and finishes setup." });
      setEmail("");
    } catch (error) {
      setNotice({ error: true, text: inviteError(error) });
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  if (user?.role !== "admin") return null;
  return (
    <section aria-label="Invite a new user" className="mb-5 rounded-xl border border-border bg-secondary/10 p-4">
      <h3 className="text-base font-semibold">Invite a new user</h3>
      <p className="mt-1 text-xs text-muted-foreground">Send an email invitation for a standard account. The recipient sets up their own sign-in.</p>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={submit}>
        <Input aria-label="New user email" type="email" autoComplete="off" required maxLength={254}
          className="min-w-[180px] flex-1" value={email} disabled={sending}
          onChange={event => { setEmail(event.target.value); setNotice(null); }} />
        <Button type="submit" disabled={sending || !email.trim()}>{sending ? "Sending…" : "Send invitation"}</Button>
      </form>
      {notice && <p role={notice.error ? "alert" : "status"} className={notice.error ? "mt-3 text-sm text-destructive" : "mt-3 text-sm"}>{notice.text}</p>}
    </section>
  );
}
