# Tomato Live — System Architecture

## 1. Overview

Tomato Live is a scalable food delivery backend designed to handle approximately 50,000 orders per day in a single city.

The system uses a modular backend architecture with asynchronous rider dispatch, real-time location tracking, and event-driven payment processing.

## 2. Technology Stack

| Component | Technology |
|---|---|
| Runtime | Node.js |
| Language | TypeScript |
| API Framework | Express |
| Database | PostgreSQL |
| ORM | Prisma |
| Cache and Geospatial Search | Redis GEO |
| Background Jobs | BullMQ |
| Authentication | JWT |
| Password Hashing | bcrypt |
| Real-time Tracking | Server-Sent Events |
| AI Support | Google Gemini |
| API Documentation | OpenAPI / Swagger |

## 3. High-Level Architecture

```text
                    Clients
                       |
                       v
                Express REST API
                       |
          +------------+------------+
          |            |            |
          v            v            v
      PostgreSQL     Redis       Gemini API
          |            |
          |            v
          |        BullMQ Queue
          |            |
          |            v
          |      Dispatch Worker
          |            |
          +------------+
                       |
                       v
                 Rider Assignment

             Order Tracking
                    |
                    v
               SSE Endpoint
                    |
                    v
             Customer Application
```

## 4. Order Lifecycle

Orders follow these legal transitions:

```text
PLACED
   |
   v
ACCEPTED
   |
   v
READY
   |
   v
PICKED_UP
   |
   v
DELIVERED
```

Cancellation is permitted while an order is in the PLACED state.

Order creation uses an idempotency key to prevent duplicate orders.

Status changes use conditional database updates to protect against concurrent transitions.

## 5. Rider Dispatch

1. Restaurants mark orders as READY.
2. The API enqueues a dispatch job in BullMQ.
3. A background worker retrieves nearby riders using Redis GEO.
4. Riders are filtered by availability, location freshness, and capacity.
5. The nearest eligible rider receives an offer.
6. Offers expire after 30 seconds.
7. Expired offers trigger another dispatch attempt.
8. Rider acceptance uses database locking and conditional updates to prevent double assignment.

Rider capacity accounts for active assigned orders and pending offers.

## 6. Location Tracking

Riders periodically submit latitude and longitude updates.

The backend:

- Stores location history in PostgreSQL.
- Updates the rider's Redis GEO position.
- Tracks the last heartbeat timestamp.
- Considers riders offline after 60 seconds without a heartbeat.

Customers can subscribe to an authenticated SSE endpoint to receive order status and rider-location updates.

ETA is estimated using geographical distance and an assumed average travel speed.

## 7. Payment Processing

The payment webhook:

1. Reads the original raw request body.
2. Validates the timestamp and HMAC-SHA256 signature.
3. Rejects invalid or stale signatures.
4. Checks the order and payment amount.
5. Updates payment status transactionally.
6. Records webhook event IDs to prevent duplicate processing.

An order cannot be accepted by the restaurant until payment succeeds.

## 8. AI Customer Support

Google Gemini provides natural-language support using backend function calls.

Available backend tools:

- `get_order_status`
- `get_rider_location`
- `analyze_order_delay`

The backend fetches authorized order data before invoking Gemini.

The AI is instructed to use actual tool results and never invent order status, location, or delay information.

## 9. Security and Reliability

- JWT-based authentication.
- Role-based authorization.
- bcrypt password hashing.
- Request validation using Zod.
- Transactional database operations.
- Idempotent order creation and webhook processing.
- Atomic rider assignment.
- Rider heartbeat expiry.
- Payment signature verification.

## 10. Scalability Considerations

- PostgreSQL provides durable transactional storage.
- Redis supports low-latency geospatial rider discovery.
- BullMQ decouples dispatch from API request processing.
- Background workers process dispatch jobs asynchronously.
- Database locking and conditional updates protect concurrent operations.
- SSE provides customer-facing tracking without continuous polling from clients.

For production scaling, API instances and dispatch workers can be deployed independently and scaled horizontally.