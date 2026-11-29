import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";

export default function PayPalReconciliationHistory() {
  const { user } = useAuth();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const load = async () => {
    if (user?.role !== "admin" || loading) return;
    setLoading(true); setError(false); setReport(null);
    try {
      const rows = await base44.entities.PayPalReconciliationSummary.list("-finished_at", 1);
      if (!Array.isArray(rows)) throw new Error("Unavailable");
      setReport({ owner: user.id, latest: rows[0] || null });
    } catch { setError(true); } finally { setLoading(false); }
  };
  if (user?.role !== "admin") return null;
  const row = report?.owner === user.id ? report.latest : null;
  const metrics = [["checked","Agreements checked"],["updated","Status changes"],["activated","Activated records"],["awaiting_approval","Awaiting approval"],["lookup_failed","Provider lookup failures"],["not_found","HTTP 404 lookups"],["identity_review","Identity review"],["check_failed","Other check failures"],["missing_id","Missing agreement IDs"],["other_unchanged","Other unchanged"],["payment_observed","Provider last-payment evidence"]];
  return <section className="mb-4 rounded-lg border border-border p-4">
    <h3 className="font-semibold">Scheduled PayPal reconciliation results</h3>
    <p className="mt-1 text-sm text-muted-foreground">Latest recorded run, not unique customers or proof of collected revenue. Refresh only reads the log.</p>
    <Button variant="outline" className="mt-3 min-h-11" onClick={load} disabled={loading}>{loading ? "Loading..." : "Refresh reconciliation summary"}</Button>
    {error && <p role="alert" className="mt-2 text-sm">Reconciliation history is unavailable.</p>}
    {report?.owner === user.id && !row && <p role="status" className="mt-2 text-sm">No recorded run yet.</p>}
    {row && <div role="status" className="mt-3 space-y-2 text-sm">
      <p>Last recorded run: {row.finished_at ? new Date(row.finished_at).toLocaleString() : "Unknown"} · {row.source} · {row.outcome}</p>
      {row.outcome === "completed" ? <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">{metrics.map(([key,label]) => <div key={key}><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold">{Number.isSafeInteger(row[key]) ? row[key] : "Unknown"}</dd></div>)}</dl> : <p>Run failed before a complete summary could be recorded.</p>}
      <p className="text-muted-foreground">An active agreement or last-payment timestamp does not independently establish settlement. HTTP 404 is not proof of cancellation.</p>
    </div>}
  </section>;
}
