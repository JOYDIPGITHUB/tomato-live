export const openapiSpec = {
  openapi: "3.0.3",

  info: {
    title: "Tomato Live API",
    version: "1.0.0",
    description:
      "Real-time food delivery backend API with order management, rider dispatch, live tracking, payments, and AI-powered support.",
  },

  servers: [
    {
      url: "https://tomato-live-api-5xhk.onrender.com",
      description: "Production server",
    },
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
        description: "Enter your JWT token without the Bearer prefix.",
      },
    },

    schemas: {
      RegisterRequest: {
        type: "object",
        required: ["name", "email", "password", "role"],
        properties: {
          name: { type: "string", minLength: 2, maxLength: 100, example: "Test Customer" },
          email: { type: "string", format: "email", example: "customer@example.com" },
          password: { type: "string", minLength: 8, example: "Test@123456" },
          phone: { type: "string", example: "+919876543210" },
          role: {
            type: "string",
            enum: ["CUSTOMER", "RESTAURANT", "RIDER"],
            example: "CUSTOMER",
          },
        },
      },

      LoginRequest: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email", example: "customer@example.com" },
          password: { type: "string", minLength: 1, example: "Test@123456" },
        },
      },

      CreateOrderRequest: {
        type: "object",
        required: [
          "restaurantId",
          "deliveryAddress",
          "deliveryLat",
          "deliveryLng",
          "items",
        ],
        properties: {
          restaurantId: {
            type: "string",
            format: "uuid",
            example: "253516ec-da3e-4e28-8689-8abd039674bf",
          },
          deliveryAddress: {
            type: "string",
            minLength: 5,
            maxLength: 500,
            example: "Salt Lake, Sector V, Kolkata",
          },
          deliveryLat: {
            type: "number",
            minimum: -90,
            maximum: 90,
            example: 22.5726,
          },
          deliveryLng: {
            type: "number",
            minimum: -180,
            maximum: 180,
            example: 88.3639,
          },
          items: {
            type: "array",
            minItems: 1,
            maxItems: 50,
            items: {
              type: "object",
              required: ["name", "quantity", "unitPrice"],
              properties: {
                name: { type: "string", minLength: 1, maxLength: 150, example: "Chicken Biryani" },
                quantity: { type: "integer", minimum: 1, maximum: 100, example: 2 },
                unitPrice: { type: "number", exclusiveMinimum: 0, example: 150 },
              },
            },
          },
        },
      },

      UpdateOrderStatusRequest: {
        type: "object",
        required: ["status"],
        properties: {
          status: {
            type: "string",
            enum: ["ACCEPTED", "READY", "PICKED_UP", "DELIVERED", "CANCELLED"],
            example: "ACCEPTED",
          },
        },
      },

      UpdateRiderLocationRequest: {
        type: "object",
        required: ["latitude", "longitude"],
        properties: {
          latitude: { type: "number", minimum: -90, maximum: 90, example: 22.5726 },
          longitude: { type: "number", minimum: -180, maximum: 180, example: 88.3639 },
        },
      },

      PaymentWebhookRequest: {
        type: "object",
        required: ["id", "type", "data"],
        properties: {
          id: { type: "string", example: "evt_payment_001" },
          type: { type: "string", enum: ["payment.succeeded"], example: "payment.succeeded" },
          data: {
            type: "object",
            required: ["order_id", "amount"],
            properties: {
              order_id: {
                type: "string",
                format: "uuid",
                example: "1ba3a07d-aba0-487a-be28-6f86602c92d3",
              },
              amount: { type: "number", example: 300 },
            },
          },
        },
      },

      SupportAskRequest: {
        type: "object",
        required: ["orderId", "question"],
        properties: {
          orderId: {
            type: "string",
            format: "uuid",
            example: "1ba3a07d-aba0-487a-be28-6f86602c92d3",
          },
          question: {
            type: "string",
            minLength: 3,
            maxLength: 500,
            example: "What is the current status of my order?",
          },
        },
      },

      EvalActorsRequest: {
        type: "object",
        required: ["riders", "restaurants", "customers", "near", "rider_capacity"],
        properties: {
          riders: { type: "integer", minimum: 0, maximum: 100, example: 2 },
          restaurants: { type: "integer", minimum: 0, maximum: 100, example: 1 },
          customers: { type: "integer", minimum: 0, maximum: 100, example: 1 },
          near: {
            type: "object",
            required: ["lat", "lng"],
            properties: {
              lat: { type: "number", minimum: -90, maximum: 90, example: 22.5726 },
              lng: { type: "number", minimum: -180, maximum: 180, example: 88.3639 },
            },
          },
          rider_capacity: { type: "integer", minimum: 1, maximum: 100, example: 2 },
        },
      },

      ErrorResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string", example: "Invalid request" },
        },
      },
    },
  },

  paths: {
    "/health": {
      get: {
        tags: ["Health"],
        summary: "Check API and database health",
        responses: {
          "200": {
            description: "Server and database health status",
            content: {
              "application/json": {
                example: {
                  success: true,
                  message: "Server and database are healthy",
                  database: "connected",
                },
              },
            },
          },
        },
      },
    },

    "/api/auth/register": {
      post: {
        tags: ["Authentication"],
        summary: "Register a new user",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RegisterRequest" },
            },
          },
        },
        responses: {
          "201": { description: "Registration successful" },
          "400": { description: "Invalid registration details" },
          "409": { description: "Email already registered" },
          "500": { description: "Registration failed" },
        },
      },
    },

    "/api/auth/login": {
      post: {
        tags: ["Authentication"],
        summary: "Login and receive a JWT token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/LoginRequest" },
            },
          },
        },
        responses: {
          "200": {
            description: "Login successful; returns JWT token and user details",
            content: {
              "application/json": {
                example: {
                  success: true,
                  message: "Login successful",
                  token: "YOUR_JWT_TOKEN",
                  user: {
                    id: "user-uuid",
                    name: "Test Customer",
                    email: "customer@example.com",
                    role: "CUSTOMER",
                  },
                },
              },
            },
          },
          "400": { description: "Invalid login details" },
          "401": { description: "Invalid email or password" },
          "500": { description: "Login failed" },
        },
      },
    },

    "/api/auth/me": {
      get: {
        tags: ["Authentication"],
        summary: "Get the currently authenticated user",
        security: [{ BearerAuth: [] }],
        responses: {
          "200": { description: "Current user details" },
          "401": { description: "Unauthorized" },
          "404": { description: "User not found" },
        },
      },
    },

    "/api/orders": {
      post: {
        tags: ["Orders"],
        summary: "Create a new order",
        description: "Creates an order and a pending payment. Requires a unique idempotency key.",
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            in: "header",
            name: "Idempotency-Key",
            required: true,
            description: "Unique key used to prevent duplicate order creation.",
            schema: { type: "string", example: "order-request-001" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateOrderRequest" },
            },
          },
        },
        responses: {
          "201": { description: "Order created successfully" },
          "400": { description: "Invalid order data" },
          "401": { description: "Unauthorized" },
          "500": { description: "Order creation failed" },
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
          "200": { description: "Order details, items, history, and assignment" },
          "401": { description: "Unauthorized" },
          "403": { description: "Not authorized to access this order" },
          "404": { description: "Order not found" },
        },
      },
    },

    "/api/orders/{id}/status": {
      post: {
        tags: ["Orders"],
        summary: "Update order status",
        description: "Updates the order through permitted status transitions. Payment must succeed before restaurant acceptance.",
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateOrderStatusRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Order status updated" },
          "400": { description: "Invalid status data" },
          "401": { description: "Unauthorized" },
          "403": { description: "Role or ownership restriction" },
          "404": { description: "Order not found" },
          "409": { description: "Invalid or conflicting status transition" },
        },
      },
    },

    "/api/orders/{id}/track": {
      get: {
        tags: ["Orders"],
        summary: "Track an order using Server-Sent Events",
        description: "Streams order status and the latest available rider location. The stream ends when the order is delivered or cancelled.",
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
            description: "Live tracking event stream",
            content: {
              "text/event-stream": {
                schema: { type: "string" },
                example: "event: tracking\ndata: {\"orderId\":\"order-uuid\",\"status\":\"READY\"}\n\n",
              },
            },
          },
          "401": { description: "Unauthorized" },
          "403": { description: "Not authorized to track this order" },
          "404": { description: "Order not found" },
        },
      },
    },

    "/api/riders/{id}/location": {
      post: {
        tags: ["Riders"],
        summary: "Update rider's current location",
        description: "Riders should send location heartbeats approximately every 5 seconds.",
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            description: "Rider profile ID",
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateRiderLocationRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Rider location updated successfully" },
          "400": { description: "Invalid location data" },
          "401": { description: "Unauthorized" },
          "403": { description: "Cannot update another rider's location" },
          "404": { description: "Rider profile not found" },
        },
      },
    },

    "/api/riders/{id}/offers": {
      get: {
        tags: ["Riders"],
        summary: "Get pending delivery offers for a rider",
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            description: "Rider profile ID",
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": {
            description: "Pending offers",
            content: {
              "application/json": {
                example: {
                  offers: [
                    {
                      offer_id: "offer-uuid",
                      order_id: "order-uuid",
                    },
                  ],
                },
              },
            },
          },
          "401": { description: "Unauthorized" },
          "403": { description: "Cannot view another rider's offers" },
          "404": { description: "Rider profile not found" },
        },
      },
    },

    "/api/riders/{id}/offers/{offerId}/accept": {
      post: {
        tags: ["Riders"],
        summary: "Accept a delivery offer",
        description: "Accepts a pending offer if it has not expired and the rider has available capacity. This endpoint does not require a request body.",
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            description: "Rider profile ID",
            schema: { type: "string", format: "uuid" },
          },
          {
            in: "path",
            name: "offerId",
            required: true,
            description: "Delivery offer ID",
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": { description: "Offer accepted successfully" },
          "401": { description: "Unauthorized" },
          "403": { description: "Cannot accept another rider's offer" },
          "404": { description: "Rider or offer not found" },
          "409": { description: "Offer unavailable, already accepted, or rider capacity full" },
          "410": { description: "Offer has expired" },
        },
      },
    },

    "/api/payments/webhook": {
      post: {
        tags: ["Payments"],
        summary: "Process a successful payment webhook",
        description: "Verifies an HMAC-SHA256 signature over the exact raw request body. Signature format: t=<unix_timestamp>,v1=<64-character-hex-signature>. The timestamp must be within 300 seconds.",
        parameters: [
          {
            in: "header",
            name: "X-Signature",
            required: true,
            description: "HMAC signature in the format t=<timestamp>,v1=<hex_digest>.",
            schema: {
              type: "string",
              example: "t=1730000000,v1=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
            },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/PaymentWebhookRequest" },
              example: {
                id: "evt_payment_001",
                type: "payment.succeeded",
                data: {
                  order_id: "1ba3a07d-aba0-487a-be28-6f86602c92d3",
                  amount: 300,
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Payment processed or duplicate event acknowledged" },
          "400": { description: "Missing signature, invalid payload, or amount mismatch" },
          "401": { description: "Invalid or expired signature" },
          "404": { description: "Order or payment not found" },
          "500": { description: "Webhook processing failed" },
        },
      },
    },

    "/api/support/ask": {
      post: {
        tags: ["Support"],
        summary: "Ask an AI assistant about an order",
        description: "Uses order data and support tools to answer questions about order status, rider location, and delivery delays.",
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SupportAskRequest" },
            },
          },
        },
        responses: {
          "200": { description: "AI support response with order data, delay analysis, and tools used" },
          "400": { description: "Invalid support request" },
          "401": { description: "Authentication required" },
          "403": { description: "Not authorized to access this order" },
          "404": { description: "Order not found" },
          "500": { description: "AI support request failed" },
        },
      },
    },

    "/api/eval/actors": {
      post: {
        tags: ["Evaluation"],
        summary: "Create evaluation actors",
        description: "Creates test riders, restaurants, and customers and returns their IDs and JWT tokens. Keep returned tokens private.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/EvalActorsRequest" },
            },
          },
        },
        responses: {
          "201": {
            description: "Evaluation actors created",
            content: {
              "application/json": {
                example: {
                  riders: [
                    {
                      id: "rider-profile-uuid",
                      token: "RIDER_JWT_TOKEN",
                      capacity: 2,
                    },
                  ],
                  restaurants: [
                    {
                      id: "restaurant-uuid",
                      token: "RESTAURANT_JWT_TOKEN",
                    },
                  ],
                  customers: [
                    {
                      id: "customer-user-uuid",
                      token: "CUSTOMER_JWT_TOKEN",
                    },
                  ],
                },
              },
            },
          },
          "400": { description: "Invalid evaluation actor data" },
          "500": { description: "Unable to create evaluation actors" },
        },
      },
    },
  },
};