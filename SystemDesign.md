================================================================================
                        NEXORA — SYSTEM DESIGN SCHEMA
    Stack: Next.js (App Router) + TypeScript + Supabase + Vercel AI SDK +
           Upstash (QStash + Redis) + Cloudflare R2 + Stripe (on Vercel)
================================================================================

[ EXTERNAL CHANNELS ]                 [ BILLING ]
  WhatsApp Cloud API                    Stripe Checkout & Portal
  Email (Gmail/SMTP)                    (4 Webhooks)
  Web Chat Widget                             │
          │                                   ▼
          ▼                        /api/webhooks/stripe
┌──────────────────────────────────────────────────────────────────────────────┐
│                          VERCEL (Single TS Repo)                             │
│                                                                              │
│  ┌─────────────────────────┐          ┌───────────────────────────────────┐  │
│  │   NEXT.JS FRONTEND      │          │     NEXT.JS API / INGEST LAYER    │  │
│  │  (App Router + shadcn)  │          │                                   │  │
│  │  • Dashboard & KPIs     │          │  • /api/webhooks/whatsapp         │  │
│  │  • CRM & Leads Pipeline │◄────────►│    (verifies Meta sig, replies    │  │
│  │  • Mes Agents (Toggle)  │  Server  │     200 OK in <100ms)             │  │
│  │  • Villa Inventory      │  Actions │  • /api/webhooks/stripe           │  │
│  │  • Human Approval Queue │          │  • /api/agents/process            │  │
│  │  • Billing Portal       │          │    (QStash callback endpoint)     │  │
│  └────────────┬────────────┘          └─────────────────┬─────────────────┘  │
│               │                                         │                    │
└───────────────┼─────────────────────────────────────────┼────────────────────┘
                │                                         │
                │                          1. Push event  ▼
                │                    ┌──────────────────────────────────┐
                │                    │         UPSTASH QSTASH           │
                │                    │  • Async message queue           │
                │                    │  • Retries & Dead Letter Queue   │
                │                    │  • Delayed follow-ups (48h/7d)   │
                │                    └────────────────┬─────────────────┘
                │                                     │ 2. POST back to
                │                                     │    /api/agents/process
                │                                     ▼
                │                    ┌──────────────────────────────────┐
                │                    │    AI AGENT ENGINE (Vercel AI)   │
                │                    │    + Zod Strict Validation       │
                │                    │                                  │
                │                    │  [Router] ──► Check Redis Quota  │
                │                    │  [Audio]  ──► Groq/OpenAI Whisper│
                │                    │  [LLM]    ──► Gemini Flash (fast)│
                │                    │           ──► Claude Sonnet      │
                │                    │                                  │
                │                    │  Shared Tool Registry:           │
                │                    │  • checkVillaAvailability()      │
                │                    │  • calculateTransferPrice()      │
                │                    │  • createDraftQuote()            │
                │                    │  • updateCrmLead()               │
                │                    │  • requestHumanApproval()        │
                │                    └────────┬────────────────┬────────┘
                │                             │                │
                ▼                             ▼                ▼
┌──────────────────────────────┐  ┌─────────────────┐  ┌──────────────────┐
│    SUPABASE (Multi-Tenant)   │  │  UPSTASH REDIS  │  │  CLOUDFLARE R2   │
│  PostgreSQL + Auth + RLS     │  │                 │  │  (Zero Egress)   │
│                              │  │ • Rate limits   │  │ • Villa photos   │
│  • tenants (stripe_id, plan) │  │ • AI usage      │  │ • PDF quotes     │
│  • users & roles             │  │   counters      │  │ • WhatsApp voice │
│  • agents (config, status)   │  │ • Session state │  │   notes (audio)  │
│  • leads & conversations     │  └─────────────────┘  └──────────────────┘
│  • messages & audit_logs     │
│  • villas & availability     │  ┌───────────────────────────────────────┐
│  • services (transfers/chef) │  │  OBSERVABILITY (External)             │
│  • quotes (pending/approved) │  │  • Langfuse (token cost / tenant_id)  │
│  • embeddings (pgvector)     │  │  • Sentry (Next.js runtime errors)    │
└──────────────────────────────┘  └───────────────────────────────────────┘


================================================================================
                        END-TO-END REQUEST FLOW (CONCIERGE)
================================================================================

  1. Guest sends WhatsApp voice/text: "Villa for 10 in Marrakech, 5 nights"
  2. /api/webhooks/whatsapp receives payload ──► pushes to Upstash QStash ──► 200 OK
  3. QStash calls /api/agents/process
  4. Agent Engine:
       a. Checks Upstash Redis for tenant's remaining monthly AI quota
       b. If audio: stores file in Cloudflare R2 & transcribes via Whisper
       c. Calls LLM (Vercel AI SDK + Zod) to extract: { guests: 10, nights: 5, city }
       d. Executes checkVillaAvailability() on Supabase (RLS scoped to tenant_id)
       e. Calls createDraftQuote() & sets status = 'PENDING_HUMAN_APPROVAL'
       f. Logs tokens/cost to Langfuse & action to Supabase audit_logs
  5. Owner sees draft on Next.js Dashboard ──► clicks [Approve & Send]
  6. Server Action sends WhatsApp reply via Meta Cloud API & schedules a
     48-hour follow-up reminder via Upstash QStash.