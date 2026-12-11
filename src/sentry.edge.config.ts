import * as Sentry from "@sentry/nextjs";
import { validSentryDsn } from "./lib/sentry-dsn";

// Edge runtime (middleware / edge routes). DSN-gated — inert without a DSN.
const dsn = process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN;

if (validSentryDsn(dsn)) {
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV,
    tracesSampleRate: 0.1,
    sendDefaultPii: false,
  });
}
