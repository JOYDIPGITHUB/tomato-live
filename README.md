# Tomato Live

A real-time food delivery backend built using Node.js, TypeScript, Express, PostgreSQL, Prisma, Redis, BullMQ, Server-Sent Events (SSE), and Google Gemini.

## Features

- JWT authentication with customer, restaurant, rider, and admin roles.
- Idempotent order creation.
- Order lifecycle management with validated status transitions.
- Rider location updates and Redis GEO-based proximity search.
- Automatic rider dispatch using BullMQ.
- 30-second rider offer expiry and automatic redispatch.
- Rider capacity enforcement and concurrent assignment protection.
- Live order tracking using Server-Sent Events.
- ETA estimation using geographical distance.
- HMAC-SHA256 payment webhook verification and idempotent processing.
- Gemini-powered customer support with backend function calling.
- OpenAPI documentation through Swagger UI.
- Evaluation actor generation endpoint.

## Technology Stack

- Node.js and TypeScript
- Express 5
- PostgreSQL and Prisma ORM
- Redis and BullMQ
- JWT and bcrypt
- Google Gemini API
- Server-Sent Events
- Swagger / OpenAPI

## Prerequisites

- Node.js
- PostgreSQL
- Redis-compatible service
- Google Gemini API key

## Installation

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd tomato-live
npm install
```

Create `.env` using `.env.example` and configure your credentials.

Apply database migrations and generate the Prisma client using the project's Prisma configuration.

## Development

```bash
npm run dev
```

## Production

```bash
npm run build
npm start
```

## API Documentation

When the server is running:

- Swagger UI: http://localhost:3000/docs
- OpenAPI JSON: http://localhost:3000/openapi.json
- Health check: http://localhost:3000/health

## Main API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register |
| POST | `/api/auth/login` | Login |
| GET | `/api/auth/me` | Current user |
| POST | `/api/orders` | Create order |
| GET | `/api/orders/:id` | Get order |
| POST | `/api/orders/:id/status` | Update order status |
| GET | `/api/orders/:id/track` | Live order tracking |
| POST | `/api/riders/:id/location` | Update rider location |
| GET | `/api/riders/:id/offers` | Get rider offers |
| POST | `/api/riders/:id/offers/:offerId/accept` | Accept offer |
| POST | `/api/payments/webhook` | Payment webhook |
| POST | `/api/support/ask` | AI customer support |
| POST | `/api/eval/actors` | Generate evaluation actors |

## Security

- Keep `.env` out of version control.
- Never commit API keys, passwords, or JWT tokens.
- Use production secrets and HTTPS when deploying.
- Payment webhook signatures are verified using HMAC-SHA256.
