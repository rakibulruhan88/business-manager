import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CheckCircle2, Mail, Save, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { MailSenderSettings } from "@versity/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getMailSender, removeMailSender, saveMailSender, testMailSender } from "@/lib/api";
import { PasswordInput } from "./account-settings";
import { SettingsField, SettingsLoading, SettingsPanel, SettingsRetry } from "./settings-components";

type Draft = { fromEmail: string; appPassword: string; smtpHost: string; smtpPort: string };
const blank = (saved?: MailSenderSettings): Draft => {
  const stored = saved?.source === "store";
  return { fromEmail: stored ? saved.fromEmail ?? "" : "", appPassword: "", smtpHost: stored ? saved.smtpHost : "smtp.gmail.com", smtpPort: String(stored ? saved.smtpPort : 465) };
};
export function MailSenderSettingsPanel({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["settings", "mail-sender"], queryFn: getMailSender });
  const [draft, setDraft] = useState<Draft>(blank());
  const [error, setError] = useState("");
  useEffect(() => { if (query.data) setDraft(blank(query.data)); }, [query.data]);
  const saved = query.data;
  const dirty = !!saved && JSON.stringify(draft) !== JSON.stringify(blank(saved));
  useEffect(() => { onDirtyChange(dirty); return () => onDirtyChange(false); }, [dirty, onDirtyChange]);
  const settle = (value: MailSenderSettings) => { qc.setQueryData(["settings", "mail-sender"], value); setDraft(blank(value)); };
  const save = useMutation({
    mutationFn: () => {
      const fromEmail = draft.fromEmail.trim().toLowerCase();
      // App passwords are shown in groups of four; the spaces are not part of the password.
      const appPassword = draft.appPassword.replace(/\s+/g, "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)) throw new Error("Enter the email address that sends invoices.");
      if (!appPassword && !(saved?.source === "store" && saved.fromEmail === fromEmail)) throw new Error("Enter the app password for this email account.");
      const port = Number(draft.smtpPort);
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Enter a mail server port, such as 465.");
      return saveMailSender({ fromEmail, ...(appPassword ? { appPassword } : {}), smtpHost: draft.smtpHost.trim().toLowerCase() || "smtp.gmail.com", smtpPort: port });
    },
    onSuccess: (value) => { settle(value); setError(""); toast.success("Invoice email sender saved. Send a test email to check it."); },
    onError: (e: Error) => setError(e.message),
  });
  const test = useMutation({ mutationFn: testMailSender, onSuccess: (r) => { setError(""); toast.success(`Test email sent to ${r.recipient}`); }, onError: (e: Error) => setError(e.message) });
  const remove = useMutation({ mutationFn: removeMailSender, onSuccess: (value) => { settle(value); setError(""); toast.success("Invoice email sender removed"); }, onError: (e: Error) => setError(e.message) });
  if (query.isError) return <SettingsRetry message={query.error.message} retry={() => void query.refetch()} busy={query.isFetching} />;
  if (!saved) return <SettingsLoading />;
  const stored = saved.source === "store";
  const sameAddress = stored && draft.fromEmail.trim().toLowerCase() === saved.fromEmail;
  const busy = save.isPending || test.isPending || remove.isPending;
  const update = (change: Partial<Draft>) => { setDraft((d) => ({ ...d, ...change })); setError(""); };
  return <SettingsPanel title="Invoice email" description="The email account that sends invoices to customers who have an email address. Only the Owner can change it." tag={stored ? "Saved" : saved.source === "environment" ? "Server setting" : "Off"}>
    <p className="settings-hint" style={{ display: "flex", gap: 8, alignItems: "center" }}>{saved.source === "none" ? <Mail size={15} aria-hidden="true" /> : <CheckCircle2 size={15} aria-hidden="true" />}
      {stored ? `Sending from ${saved.fromEmail} (${saved.smtpHost}:${saved.smtpPort}).` : saved.source === "environment" ? `Using ${saved.fromEmail} from the server setting. Save a sender here to replace it.` : "Invoice email is off. Save a sender to turn it on."}</p>
    <form noValidate onSubmit={(event) => { event.preventDefault(); if (!busy && dirty) save.mutate(); }}><fieldset disabled={busy}><div className="settings-form-grid">
      <SettingsField id="mail-from" label="Send invoices from" required className="full"><Input id="mail-from" type="email" autoComplete="email" placeholder="yourstore@gmail.com" value={draft.fromEmail} onChange={(e) => update({ fromEmail: e.target.value })} /></SettingsField>
      <SettingsField id="mail-password" label="App password" required={!sameAddress} className="full" hint={sameAddress ? "Leave blank to keep the saved app password." : "For Gmail: turn on 2-Step Verification, then create an app password under Google Account, Security, App passwords. Use it here, not your normal password."}>
        <PasswordInput id="mail-password" autoComplete="new-password" placeholder="16-letter app password" value={draft.appPassword} onChange={(e) => update({ appPassword: e.target.value })} /></SettingsField>
      <SettingsField id="mail-host" label="Mail server" hint="smtp.gmail.com for Gmail."><Input id="mail-host" value={draft.smtpHost} onChange={(e) => update({ smtpHost: e.target.value })} /></SettingsField>
      <SettingsField id="mail-port" label="Port" hint="465 for Gmail."><Input id="mail-port" inputMode="numeric" value={draft.smtpPort} onChange={(e) => update({ smtpPort: e.target.value })} /></SettingsField>
    </div>
    {error && <p className="settings-field-error" role="alert">{error}</p>}
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
      <Button type="submit" disabled={!dirty || busy}><Save size={15} aria-hidden="true" />{save.isPending ? "Saving…" : "Save sender"}</Button>
      {saved.source !== "none" && <Button type="button" variant="outline" disabled={dirty || busy} onClick={() => test.mutate()}><Send size={14} aria-hidden="true" />{test.isPending ? "Sending…" : "Send test email"}</Button>}
      {stored && <Button type="button" variant="outline" disabled={busy} onClick={() => { if (window.confirm("Remove the saved invoice email sender? Its app password will be deleted.")) remove.mutate(); }}><Trash2 size={14} aria-hidden="true" />Remove</Button>}
    </div></fieldset></form>
  </SettingsPanel>;
}
