import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

// Hourly lifecycle emails (pg_cron "workout-nudge-hourly"):
//   first_workout_24h       signed up 24h to 14d ago, no workout yet
//   first_workout_congrats  first workout 1h to 72h ago: congrats + coin update
//   lapse_4d                trained before, nothing in 4+ days
//   referral_paid           a friend you invited logged their first verified
//                           workout and you were paid the referral bonus
//                           (get_pending_referral_emails(); one email per
//                           referral, marked in referrals.referrer_notified_at)
// get_pending_nudges() picks recipients and skips Strava/Garmin placeholder
// addresses. Each send is recorded in email_nudges so nobody gets one twice.
//
// POST {"dry_run": true, "user_id": "<uuid>", "nudge_type": "..."} with the
// service role key renders an email without sending or recording it.

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const FROM_ADDRESS = Deno.env.get("NUDGE_FROM") ?? "COUNT <onboarding@resend.dev>";
const REPLY_TO = Deno.env.get("NUDGE_REPLY_TO") ?? "jpanepinto23@gmail.com";
const APP_URL = Deno.env.get("APP_URL") ?? "https://countfitness.app";

const VERIFIED_POINTS = 500;
const UNVERIFIED_POINTS = 200;

type Nudge = { id: string; email: string; name: string | null; nudge_type: string };

type ReferralEmail = {
  referral_id: string;
  email: string;
  name: string | null;
  friend_name: string | null;
  bonus: number;
  balance: number;
};

type CoinUpdate = {
  earned: number;
  inviteBonus: number;
  verified: boolean;
  workoutName: string;
  balance: number;
  unlocked: { brand: string; product: string; cost: number }[];
  next: { brand: string; product: string; cost: number } | null;
};

async function coinUpdate(supabase: SupabaseClient, userId: string): Promise<CoinUpdate | null> {
  const [{ data: user }, { data: first }, { data: rewards }, { data: invite }] = await Promise.all([
    supabase.from("users").select("points_balance").eq("id", userId).single(),
    supabase.from("workouts")
      .select("type, custom_name, verified, total_points_earned")
      .eq("user_id", userId).order("logged_at", { ascending: true }).limit(1).maybeSingle(),
    supabase.from("rewards")
      .select("brand_name, product_name, point_cost")
      .eq("is_active", true).order("point_cost", { ascending: true }),
    supabase.from("referrals")
      .select("bonus_points, referrer_held_reason")
      .eq("referred_id", userId).eq("bonus_awarded", true).maybeSingle(),
  ]);
  if (!user || !first) return null;

  const balance = user.points_balance ?? 0;
  const seen = new Set<string>();
  const list = (rewards ?? [])
    .map((r) => ({ brand: r.brand_name as string, product: r.product_name as string, cost: r.point_cost as number }))
    .filter((r) => { const k = `${r.brand}|${r.product}`; if (seen.has(k)) return false; seen.add(k); return true; });

  // Best things they can already afford (priciest first), and the next one up.
  const unlocked = list.filter((r) => r.cost <= balance).sort((a, b) => b.cost - a.cost).slice(0, 3);
  const next = list.find((r) => r.cost > balance) ?? null;

  const typeLabel: Record<string, string> = {
    push: "Push", pull: "Pull", legs: "Legs", upper: "Upper body", lower: "Lower body",
    full_body: "Full body", cardio: "Cardio", hiit: "HIIT", custom: "Workout",
  };
  return {
    earned: first.total_points_earned ?? 0,
    inviteBonus: invite && invite.referrer_held_reason !== "same_person" ? (invite.bonus_points ?? 0) : 0,
    verified: !!first.verified,
    workoutName: first.custom_name || typeLabel[first.type] || "Workout",
    balance,
    unlocked,
    next,
  };
}

function emailFor(n: Nudge, c: CoinUpdate | null): { subject: string; html: string } {
  const first = escapeHtml((n.name ?? "").split(" ")[0] || "there");
  const btn = (label: string) =>
    `<p style="margin:28px 0;"><a href="${APP_URL}" style="background:#1a1a1a;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">${label}</a></p>`;
  const wrap = (inner: string) =>
    `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;color:#1a1a1a;line-height:1.5;">` +
    `<p style="margin:0 0 24px;"><a href="${APP_URL}"><img src="${APP_URL}/email-logo.png" width="152" height="48" alt="COUNT" style="display:block;border:0;"/></a></p>` +
    `${inner}<p>Joe<br/>Founder, COUNT</p></div>`;

  switch (n.nudge_type) {
    case "first_workout_congrats": {
      if (!c) {
        return {
          subject: "First workout logged. Your coins are live.",
          html: wrap(`<p>Hey ${first},</p><p>You logged your first workout. That's the hardest one, and your coins are on the board now.</p>${btn("Open COUNT")}<p>Anything confusing so far? Just reply. I read everything.</p>`),
        };
      }
      const row = (label: string, value: string) =>
        `<tr><td style="padding:6px 0;color:#6b6b6b;">${label}</td><td style="padding:6px 0;text-align:right;font-weight:600;">${value}</td></tr>`;
      const table = `<div style="margin:20px 0;padding:10px 16px;border:1px solid #e5e5e5;border-radius:10px;"><table style="width:100%;border-collapse:collapse;">
        ${row(escapeHtml(c.workoutName), `+${c.earned.toLocaleString()} coins`)}
        ${c.inviteBonus ? row("Invite bonus", `+${c.inviteBonus.toLocaleString()} coins`) : ""}
        ${row("Your balance", `${c.balance.toLocaleString()} coins`)}
      </table></div>`;

      const unlockedLine = c.unlocked.length
        ? `<p><strong>You can already redeem:</strong></p><ul style="padding-left:18px;margin-top:4px;">${c.unlocked.map((r) => `<li>${escapeHtml(r.product)}${r.product.toLowerCase().includes(r.brand.toLowerCase()) ? "" : ` (${escapeHtml(r.brand)})`}</li>`).join("")}</ul>`
        : "";
      const perWorkout = VERIFIED_POINTS;
      const nextLine = c.next
        ? (() => {
            const gap = c.next.cost - c.balance;
            const workouts = Math.max(1, Math.ceil(gap / perWorkout));
            return `<p><strong>Next up:</strong> ${escapeHtml(c.next.product)}${c.next.product.toLowerCase().includes(c.next.brand.toLowerCase()) ? "" : ` from ${escapeHtml(c.next.brand)}`} at ${c.next.cost.toLocaleString()} coins. That's ${workouts === 1 ? "one more verified workout" : `${workouts} more verified workouts`}.</p>`;
          })()
        : "";
      const verifyLine = c.verified
        ? `<p>This one was verified, so it paid the full ${VERIFIED_POINTS}. Keep a 7 day streak going and every workout pays 50% more.</p>`
        : `<p>This one was logged manually, which pays ${UNVERIFIED_POINTS}. Connect Garmin or Strava and every workout verifies itself and pays ${VERIFIED_POINTS}. Keep a 7 day streak going and it pays 50% more on top.</p>`;

      return {
        subject: `First workout logged: +${c.earned.toLocaleString()} coins`,
        html: wrap(`
          <p>Hey ${first},</p>
          <p>Your first workout is in. That's the hardest one.</p>
          ${table}
          ${unlockedLine}
          ${nextLine}
          ${verifyLine}
          ${btn(c.unlocked.length ? "See your rewards" : "Log workout #2")}
          <p>Anything confusing so far? Just reply. I read everything.</p>
        `),
      };
    }
    case "lapse_4d":
      return {
        subject: "Your streak misses you",
        html: wrap(`
          <p>Hey ${first},</p>
          <p>It's been a few days since your last logged workout. No guilt, life happens. But your coins only grow when the work gets logged.</p>
          <p>One session today puts you back on the board. It takes twenty seconds to log, or connect Garmin or Strava and it logs itself.</p>
          ${btn("Log a workout")}
          <p>If something about the app made you stop, reply and tell me. That's more valuable to me than the workout.</p>
        `),
      };
    default:
      return {
        subject: "Your first workout is waiting",
        html: wrap(`
          <p>Hey ${first},</p>
          <p>You created your COUNT account but haven't logged a workout yet. The whole point is that your workouts start earning you something.</p>
          <p>Log your first one and you earn ${UNVERIFIED_POINTS} coins. Connect Garmin or Strava and it verifies itself and pays ${VERIFIED_POINTS}.</p>
          ${btn("Log my first workout")}
          <p>Hit reply if anything got in your way. I read every response.</p>
        `),
      };
  }
}

function referralEmail(r: ReferralEmail): { subject: string; html: string } {
  const first = escapeHtml((r.name ?? "").split(" ")[0] || "there");
  const friend = escapeHtml(r.friend_name || "Your friend");
  const bonus = (r.bonus ?? 500).toLocaleString();
  const html =
    `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;color:#1a1a1a;line-height:1.5;">` +
    `<p style="margin:0 0 24px;"><a href="${APP_URL}"><img src="${APP_URL}/email-logo.png" width="152" height="48" alt="COUNT" style="display:block;border:0;"/></a></p>` +
    `<p>Hey ${first},</p>` +
    `<p>${friend} just logged their first verified workout on COUNT, so you both got ${bonus} bonus coins. Your balance is now ${(r.balance ?? 0).toLocaleString()} coins.</p>` +
    `<p>Every friend you invite pays the same way. Your invite link is on your Home screen and on the Invite page.</p>` +
    `<p style="margin:28px 0;"><a href="${APP_URL}/invite" style="background:#1a1a1a;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">Invite another friend</a></p>` +
    `<p>Joe<br/>Founder, COUNT</p></div>`;
  return { subject: `${r.friend_name || "Your friend"} just earned you ${bonus} coins`, html };
}

Deno.serve(async (req: Request) => {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Preview mode: render one email, send nothing.
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* cron sends an empty body */ }
  if (body.dry_run) {
    // Preview exposes a user's email and balance: service role only.
    const auth = req.headers.get("Authorization") ?? "";
    if (auth !== `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`) return json({ error: "forbidden" }, 403);
    const userId = String(body.user_id ?? "");
    const type = String(body.nudge_type ?? "first_workout_congrats");
    const { data: u } = await supabase.from("users").select("id, email, name").eq("id", userId).single();
    if (!u) return json({ error: "user not found" }, 404);
    const n: Nudge = { ...u, nudge_type: type };
    const c = type === "first_workout_congrats" ? await coinUpdate(supabase, userId) : null;
    return json({ to: u.email, ...emailFor(n, c) });
  }

  if (!RESEND_API_KEY) return json({ error: "RESEND_API_KEY not set" }, 500);

  const { data: nudges, error } = await supabase.rpc("get_pending_nudges");
  if (error) return json({ error: error.message }, 500);

  const results: { email: string; type: string; ok: boolean; detail?: string }[] = [];

  // Referral payouts: one email per paid referral, then mark it so it never repeats.
  const { data: referrals, error: refErr } = await supabase.rpc("get_pending_referral_emails");
  if (refErr) results.push({ email: "-", type: "referral_paid", ok: false, detail: refErr.message });
  for (const r of (referrals ?? []) as ReferralEmail[]) {
    const { subject, html } = referralEmail(r);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM_ADDRESS, to: [r.email], reply_to: REPLY_TO, subject, html }),
    });
    if (res.ok) {
      const { error: markErr } = await supabase.from("referrals")
        .update({ referrer_notified_at: new Date().toISOString() }).eq("id", r.referral_id);
      results.push({ email: r.email, type: "referral_paid", ok: true, detail: markErr?.message });
    } else {
      results.push({ email: r.email, type: "referral_paid", ok: false, detail: await res.text() });
    }
  }

  if ((!nudges || nudges.length === 0) && results.length === 0) return json({ sent: 0, message: "No pending nudges" });

  for (const n of (nudges ?? []) as Nudge[]) {
    const c = n.nudge_type === "first_workout_congrats" ? await coinUpdate(supabase, n.id) : null;
    const { subject, html } = emailFor(n, c);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM_ADDRESS, to: [n.email], reply_to: REPLY_TO, subject, html }),
    });

    if (res.ok) {
      const { error: insertErr } = await supabase.from("email_nudges").insert({ user_id: n.id, nudge_type: n.nudge_type });
      results.push({ email: n.email, type: n.nudge_type, ok: true, detail: insertErr?.message });
    } else {
      results.push({ email: n.email, type: n.nudge_type, ok: false, detail: await res.text() });
    }
  }

  return json({ sent: results.filter((r) => r.ok).length, results });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!)
  );
}
