import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { z } from "zod";
import { getStripe } from "@/lib/stripe";
import { checkRateLimit, tooManyRequests } from "@/lib/ratelimit";
import { schoolBillingComplete } from "@/lib/billing-validation";
import { captureException } from "@/lib/observability";

const bodySchema = z.object({ package_id: z.string().uuid() });

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "not configured" }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  // 5 checkout attempts per user per hour — prevents Stripe session flooding
  const rl = await checkRateLimit(`checkout:${user.id}`, 5, 3600);
  if (!rl.allowed) return tooManyRequests();

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "missing package_id" }, { status: 400 });
  }
  const { package_id } = parsed.data;

  const { data: pkg, error: pkgErr } = await supabase
    .from("packages")
    .select("*")
    .eq("id", package_id)
    .maybeSingle();
  // E2-A: distinguish a real DB failure (5xx) from a genuinely-missing row (404).
  if (pkgErr) {
    captureException(pkgErr, { route: "api/checkout", extra: { stage: "package-lookup" } });
    return NextResponse.json({ error: "server error" }, { status: 500 });
  }
  if (!pkg) {
    return NextResponse.json({ error: "package not found" }, { status: 404 });
  }
  const { data: profile, error: profileError } = await supabase.from("profiles").select("account_type").eq("id", user.id).maybeSingle();
  if (profileError || !profile) return NextResponse.json({ error: "Αδυναμία ελέγχου λογαριασμού." }, { status: 503 });
  if (profile.account_type === "school") {
    const { data: billing, error: billingError } = await supabase.from("schools").select("legal_name,contact_person,afm,doy,address,city,postal_code,phone,contact_email").eq("id", user.id).maybeSingle();
    if (billingError) return NextResponse.json({ error: "Αδυναμία ελέγχου στοιχείων τιμολόγησης." }, { status: 503 });
    if (!schoolBillingComplete(billing)) return NextResponse.json({ error: "Συμπληρώστε πρώτα τα υποχρεωτικά στοιχεία τιμολόγησης (και έγκυρο ΑΦΜ) στο Προφίλ σας.", code: "BILLING_INCOMPLETE" }, { status: 422 });
  }
  // Stripe products / prices haven't been wired yet for this package.
  if (!pkg.stripe_price_id) {
    return NextResponse.json(
      {
        error:
          "Το πακέτο δεν είναι ακόμα διαθέσιμο προς αγορά. Επικοινωνήστε μαζί μας στο info@protupa.gr.",
      },
      { status: 409 },
    );
  }

  // Use a server-controlled base URL — never trust the Origin header from the
  // client, which can be spoofed to redirect users to an attacker-controlled site.
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://protupa.gr").replace(/\/$/, "");
  let session: Awaited<ReturnType<ReturnType<typeof getStripe>["checkout"]["sessions"]["create"]>>;
  try {
    const stripe = getStripe();
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      locale: "el",
      customer_email: user.email,
      line_items: [
        {
          price: pkg.stripe_price_id,
          quantity: 1,
          ...(process.env.STRIPE_VAT_RATE_ID
            ? { tax_rates: [process.env.STRIPE_VAT_RATE_ID] }
            : {}),
        },
      ],
      success_url: `${siteUrl}/account?purchase=success`,
      cancel_url: `${siteUrl}/paketa`,
      metadata: {
        user_id: user.id,
        package_id: pkg.id,
        duration_days: String(pkg.duration_days),
      },
    });
  } catch (e) {
    captureException(e, { route: "api/checkout", extra: { stage: "stripe-session-create" } });
    const msg = e instanceof Error ? e.message : "unknown error";
    return NextResponse.json({ error: `Stripe error: ${msg}` }, { status: 500 });
  }

  return NextResponse.json({ url: session.url });
}
