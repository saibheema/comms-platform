# comms-platform

A production-ready, multi-channel communications platform built on **Google Cloud Platform** (free tier). Handles email, SMS, push, and webhook notifications with built-in idempotency, retry logic, and reminder scheduling.

## Architecture

```
intake-api  ──(Pub/Sub)──▶  dispatch-worker  ──▶  Resend (email)
                                              ──▶  Twilio (SMS)
reminder-service ──(Cloud Tasks)──▶ intake-api
```

All services run as **Cloud Run** containers. State is stored in **Firestore** (native mode). Secrets live in **Secret Manager**.

## Monorepo structure

```
apps/
  intake-api/        # POST /v1/comms/send  ·  GET /v1/comms/:id
  dispatch-worker/   # Pub/Sub push subscriber — routes by channel
  reminder-service/  # Reminder CRUD + Cloud Tasks scheduling
packages/
  types/             # Shared Zod schemas + TypeScript types
  firebase-client/   # Firestore singleton + typed collection helpers
  providers/         # Resend (email) + Twilio (SMS) adapters
infra/gcp/           # gcloud setup scripts
.github/workflows/   # CI/CD (coming soon)
```

## GCP stack

| Service | Purpose |
|---|---|
| Cloud Run | Serverless containers (min-instances=0 free tier) |
| Firestore | Document store — commRequests, reminders, history |
| Pub/Sub | Async channel dispatch + dead-letter queue |
| Cloud Tasks | Reminder scheduling |
| Secret Manager | API keys (Resend, Twilio) |
| Artifact Registry | Docker image registry |

## Quick start

```bash
# Prerequisites: Node ≥22, gcloud CLI, gh CLI
cp .env.example .env
# Fill in GCP_PROJECT_ID and other values

npm install
npm run build   # compiles all packages via Turborepo
npm run dev     # starts all three services concurrently
```

## Environment variables

See [`.env.example`](.env.example) for all required variables.

## License

MIT
