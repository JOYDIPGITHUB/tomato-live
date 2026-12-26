
export const openapiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Tomato Live API",
    version: "1.0.0",
    description:
      "Real-time food delivery backend API with order management, rider dispatch, tracking, payments, and support.",
  },
  servers: [
    {
      url: "http://localhost:3000",
      description: "Local development server",
    },
  ],
  tags: [
    { name: "Health" },
    { name: "Authentication" },
    { name: "Orders" },
    { name: "Riders" },
    { name: "Payments" },
    { name: "Support" },
    { name: "Evaluation" },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
  paths: {
    "/health": {
      get: {
        tags: ["Health"],
        summary: "Check server and database health",
        responses: {
          "200": { description: "Server is healthy" },
        },
      },
    },
    "/api/auth/register": {
      post: {
        tags: ["Authentication"],
        summary: "Register a user",
        responses: {
          "201": { description: "User registered" },
          "400": { description: "Invalid input" },
        },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Authentication"],
        summary: "Login and receive JWT",
        responses: {
          "200": { description: "Login successful" },
          "401": { description: "Invalid credentials" },
        },
      },
    },
    "/api/auth/me": {
      get: {
        tags: ["Authentication"],
        summary: "Get current authenticated user",
        security: [{ BearerAuth: [] }],
        responses: {
          "200": { description: "Current user" },
          "401": { description: "Unauthorized" },
        },
      },
    },
    "/api/orders": {
      post: {
        tags: ["Orders"],
        summary: "Create an order",
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            in: "header",
            name: "Idempotency-Key",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "201": { description: "Order created" },
          "400": { description: "Invalid request" },
        },
      },
    },
    "/api/orders/{id}": {
      get: {
        tags: ["Orders"],
        summary: "Get order details",
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": { description: "Order details" },
          "404": { description: "Order not found" },
        },
      },
    },
    "/api/orders/{id}/status": {
      post: {
        tags: ["Orders"],
        summary: "Update order status",
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": { description: "Status updated" },
          "409": { description: "Invalid status transition" },
        },
      },
    },
    "/api/orders/{id}/track": {
      get: {
        tags: ["Orders"],
        summary: "Stream live order tracking using SSE",
        description: "Returns a Server-Sent Events stream.",
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": {
            description: "SSE tracking stream",
            content: {
              "text/event-stream": {
                schema: { type: "string" },
              },
            },
          },
        },
      },
    },
    "/api/riders/{id}/location": {
      post: {
        tags: ["Riders"],
        summary: "Update rider location",
        security: [{ BearerAuth: [] }],
        responses: {
          "200": { description: "Location updated" },
        },
      },
    },
    "/api/riders/{id}/offers": {
      get: {
        tags: ["Riders"],
        summary: "Get pending rider offers",
        security: [{ BearerAuth: [] }],
        responses: {
          "200": { description: "Rider offers" },
        },
      },
    },
    "/api/riders/{id}/offers/{offerId}/accept": {
      post: {
        tags: ["Riders"],
        summary: "Accept a delivery offer",
        security: [{ BearerAuth: [] }],
        responses: {
          "200": { description: "Offer accepted" },
          "409": { description: "Offer unavailable" },
        },
      },
    },
    "/api/payments/webhook": {
      post: {
        tags: ["Payments"],
        summary: "Process payment provider webhook",
        parameters: [
          {
            in: "header",
            name: "X-Signature",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "Webhook processed" },
          "401": { description: "Invalid signature" },
        },
      },
    },
    "/api/support/ask": {
      post: {
        tags: ["Support"],
        summary: "Ask about an order's status or delay",
        security: [{ BearerAuth: [] }],
        responses: {
          "200": { description: "Support response" },
          "404": { description: "Order not found" },
        },
      },
    },
    "/api/eval/actors": {
      post: {
        tags: ["Evaluation"],
        summary: "Create evaluation actors",
        description:
          "Creates test riders, restaurants, and customers with JWT tokens.",
        responses: {
          "201": { description: "Evaluation actors created" },
          "400": { description: "Invalid input" },
        },
      },
    },
  },
};
