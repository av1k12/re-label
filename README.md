# Re-Label

**A full-stack marketplace for monogrammed goods — shop by the letters you want.**

Live at **[re-label.online](https://re-label.online)** · Built solo by Avaneesh Konda

Re-Label lets people buy and sell items that already carry letters: initial hoodies, monogrammed totes, name mugs, varsity jackets. Instead of browsing by category, buyers type up to three initials and see everything that matches. Sellers list in a minute, get paid out through Stripe, and ship with tracking.

---

## Highlights

- **Real payments, not a mock checkout.** Stripe Connect destination charges route each sale to the seller's connected account, with an 8% platform fee taken on the item price only. A signed webhook marks orders paid, so the database never trusts the browser about money.
- **Inventory that can't be double-sold.** Starting checkout places a 31-minute hold on a unit. Listing status (`active`, `reserved`, `sold`) is derived from quantity and active holds, and expired holds release automatically.
- **Initials-first search.** Initials are normalized and matched by prefix for one letter and exactly for two or three, combined with free-text and department filters. Results paginate with a "Show more" control.
- **Encrypted buyer–seller messaging.** Messages are encrypted at rest with AES-256-GCM, support photo attachments, track per-user read state, and update in the open thread without a page reload.
- **Growth features with race-safe accounting.** Sellers earn a $10 gift card after five listings, and referrals give both people free shipping. Grants run inside Postgres transactions with table locks so concurrent requests can't over-issue credit.
- **"Watch my initials" alerts.** Buyers can subscribe to a set of letters and get an email (via Resend) when a matching item is listed, with de-duplication so nobody gets the same alert twice.
- **Seller tools.** Order management with carrier detection for UPS, USPS, and FedEx tracking numbers, reviews, a private sourcing dashboard with CSV export, and an admin desk.
- **Mobile-first UI.** Every screen is designed and tested at phone width first.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, React Server Components, Server Actions), React 19 |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS 4 |
| Database | PostgreSQL on Supabase, Prisma ORM with versioned migrations |
| Auth | Auth.js v5, bcrypt password hashing |
| Payments | Stripe Connect (Express accounts, Checkout, webhooks) |
| Storage | Supabase Storage for listing and message photos |
| Email | Resend |
| Hosting | Vercel, with Vercel Analytics |

## Architecture

```mermaid
flowchart LR
  Browser -->|RSC pages and Server Actions| Next[Next.js on Vercel]
  Next -->|Prisma| PG[(Postgres / Supabase)]
  Next -->|uploads| Storage[(Supabase Storage)]
  Next -->|Checkout session| Stripe
  Stripe -->|signed webhook| Next
  Next -->|alerts and receipts| Resend
```

- **Server-first.** Pages are React Server Components that query Prisma directly, and mutations are Server Actions with input validation on the server. Client components are kept to interactive pieces such as the photo gallery, the message thread, and copy buttons.
- **Money as integers.** All amounts are stored in cents and formatted at the edge (`src/lib/money.ts`).
- **Business rules live in `src/lib`.** Holds, payments, promos, referrals, search, and tracking are plain modules, separate from UI code, so they're easy to reason about and reuse.

### Data model

`User`, `Listing`, `ListingImage`, `Order`, `Review`, `Conversation`, `Message`, `ConversationRead`, `SavedListing`, `InitialWatch`, `InitialWatchSend`, `PromoGrant`, `Referral` (see [`prisma/schema.prisma`](prisma/schema.prisma)).

## Project structure

```
src/
  app/                 Routes (App Router): listings, sell, account, admin, auth, legal pages
    api/stripe/webhook Stripe webhook handler
    api/messages       Message thread and attachment endpoints
  components/          UI components (BuyBox, Gallery, ListingCard, ReferralPopup, ...)
  lib/                 Domain logic: payments, holds, search, promo, referral, messaging crypto
    actions/           Server Actions grouped by feature
prisma/
  schema.prisma        Data model
  migrations/          Versioned SQL migrations
```

## Running locally

Requires Node 20+ and a Postgres database (Docker Compose file included).

```bash
git clone https://github.com/av1k12/re-label.git
cd re-label
npm install                      # also runs prisma generate
cp .env.example .env             # fill in database, Stripe test keys, Supabase, and auth secret
npm run db:up                    # optional: start local Postgres with Docker
npx prisma migrate deploy
npm run db:seed                  # optional sample data
npm run dev                      # http://localhost:3000
```

Use Stripe **test** keys locally. To receive webhooks, run `stripe listen --forward-to localhost:3000/api/stripe/webhook` and put the printed signing secret in `STRIPE_WEBHOOK_SECRET`.

## What I learned

- Designing payment flows where the webhook, not the client, is the source of truth, and making order updates idempotent so retried webhooks are safe.
- Preventing race conditions in inventory and promotional credit with holds, transactions, and row and table locks.
- Working with a brand-new framework release by reading its docs instead of relying on older patterns, for example cache invalidation rules under React Server Components.
- Shipping and running a real product end to end: domain, deployment, analytics, legal pages, and customer support.
