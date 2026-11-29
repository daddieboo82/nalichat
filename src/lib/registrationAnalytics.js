// Use the authenticated account creation date, never a client-provided identity.
export function consumeRegistrationIntent(user, storage, now = Date.now()) {
  if (!user?.id || !storage) return null;
  try {
    const method = storage.getItem("registration_pending_method");
    const raw = storage.getItem("registration_pending_at");
    storage.removeItem("registration_pending_method");
    storage.removeItem("registration_pending_at");
    if (!["google", "email_otp"].includes(method) || !raw) return null;
    const started = Number(raw);
    const date = String(user.created_date || "");
    const created = Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(date) ? date : date + "Z");
    if (!Number.isFinite(created) || !Number.isFinite(started) || started > now || now - started > 86400000 || created < started - 300000 || created > now + 60000) return null;
    return { source: method === "google" ? "google_oauth" : "email_otp", userId: user.id };
  } catch { return null; }
}
