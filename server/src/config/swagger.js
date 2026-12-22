export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Digit Restaurant POS — Mobile & POS API',
    version: '1.0.0',
    description:
      'REST API for the Digit Restaurant POS web, desktop, and Flutter mobile applications. Supports JWT Bearer authentication and multi-branch isolation via the `x-branch-id` header.'
  },
  servers: [
    {
      url: '/api',
      description: 'Current API server'
    }
  ],
  tags: [
    { name: 'Mobile', description: 'Flutter mobile bootstrap, sync, login, and device registration' },
    { name: 'Auth', description: 'Authentication and profile' },
    { name: 'Branches', description: 'Vendor branch discovery and management' },
    { name: 'Tables', description: 'Branch-scoped restaurant tables' },
    { name: 'Orders', description: 'Branch-scoped orders and KOT workflow' },
    { name: 'Payments', description: 'Billing and payout endpoints' },
    { name: 'Menu', description: 'Categories and menu items' },
    { name: 'Reports', description: 'Dashboard and sales reports' },
    { name: 'System', description: 'Health check' }
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT'
      }
    },
    parameters: {
      BranchHeader: {
        in: 'header',
        name: 'x-branch-id',
        required: false,
        schema: { type: 'string' },
        description:
          'Optional branch ID for unrestricted admins/owners to scope requests to a specific branch. Branch-assigned staff are automatically locked to their assigned branch.'
      }
    },
    schemas: {
      MobileLoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'owner@restaurant.com' },
          password: { type: 'string', format: 'password', example: 'Password123!' },
          branchId: { type: 'string', example: '660000000000000000000001' },
          deviceId: { type: 'string', example: 'pixel-8-001' },
          platform: { type: 'string', enum: ['android', 'ios', 'web', 'unknown'], example: 'android' },
          deviceName: { type: 'string', example: 'Pixel 8' },
          appVersion: { type: 'string', example: '1.0.0' },
          pushToken: { type: 'string', example: 'fcm-token-optional' }
        }
      },
      DeviceRegisterRequest: {
        type: 'object',
        required: ['deviceId'],
        properties: {
          deviceId: { type: 'string', example: 'pixel-8-001' },
          platform: { type: 'string', enum: ['android', 'ios', 'web', 'unknown'], example: 'android' },
          deviceName: { type: 'string', example: 'Pixel 8' },
          appVersion: { type: 'string', example: '1.0.0' },
          pushToken: { type: 'string', example: 'fcm-token-optional' }
        }
      },
      CreateOrderRequest: {
        type: 'object',
        required: ['items'],
        properties: {
          table: { type: 'string', description: 'Table ID (for DINE_IN)' },
          orderType: { type: 'string', enum: ['DINE_IN', 'TAKEAWAY', 'DELIVERY'], example: 'DINE_IN' },
          notes: { type: 'string', example: 'Less spicy' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              required: ['menuItem', 'quantity'],
              properties: {
                menuItem: { type: 'string', description: 'MenuItem ID' },
                quantity: { type: 'integer', minimum: 1, example: 2 },
                notes: { type: 'string' }
              }
            }
          }
        }
      },
      CreatePaymentRequest: {
        type: 'object',
        required: ['orderId', 'method'],
        properties: {
          orderId: { type: 'string' },
          method: { type: 'string', enum: ['CASH', 'CARD', 'QR', 'ONLINE'], example: 'CASH' },
          amountPaid: { type: 'number', example: 1250 },
          discount: { type: 'number', example: 0 },
          notes: { type: 'string' }
        }
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          message: { type: 'string' },
          requestId: { type: 'string' }
        }
      }
    }
  },
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'API & Database Health Check',
        responses: {
          200: { description: 'Service and PostgreSQL are healthy' },
          503: { description: 'Database unavailable' }
        }
      }
    },
    '/mobile/config': {
      get: {
        tags: ['Mobile'],
        summary: 'Get mobile API capabilities and config',
        responses: {
          200: { description: 'Mobile API configuration' }
        }
      }
    },
    '/mobile/auth/login': {
      post: {
        tags: ['Mobile'],
        summary: 'Mobile login (returns JWT, user, vendor, branches, and registers device)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/MobileLoginRequest' }
            }
          }
        },
        responses: {
          200: { description: 'Login successful' },
          401: { description: 'Invalid credentials', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
        }
      }
    },
    '/mobile/bootstrap': {
      get: {
        tags: ['Mobile'],
        summary: 'Single-call startup / branch-switch payload',
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/BranchHeader' }],
        responses: {
          200: { description: 'Returns user, vendor, branches, tables, categories, menuItems, and activeOrders' },
          401: { description: 'Unauthorized' }
        }
      }
    },
    '/mobile/sync': {
      get: {
        tags: ['Mobile'],
        summary: 'Lightweight live sync for tables, active orders, and counts',
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/BranchHeader' }],
        responses: {
          200: { description: 'Live branch-scoped tables and active orders' },
          401: { description: 'Unauthorized' }
        }
      }
    },
    '/mobile/devices': {
      get: {
        tags: ['Mobile'],
        summary: 'List active registered mobile devices for current user',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'List of active devices' }
        }
      }
    },
    '/mobile/devices/register': {
      post: {
        tags: ['Mobile'],
        summary: 'Register or update a Flutter device and push token',
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/BranchHeader' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/DeviceRegisterRequest' }
            }
          }
        },
        responses: {
          201: { description: 'Device registered' }
        }
      }
    },
    '/mobile/devices/{deviceId}': {
      delete: {
        tags: ['Mobile'],
        summary: 'Unregister a mobile device (e.g. on logout)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'deviceId', required: true, schema: { type: 'string' } }
        ],
        responses: {
          200: { description: 'Device unregistered' },
          404: { description: 'Device not found' }
        }
      }
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Standard email & password login',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', format: 'password' }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'JWT token and user' },
          401: { description: 'Invalid credentials' }
        }
      }
    },
    '/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get authenticated user profile',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Current user' } }
      }
    },
    '/vendors/my-branches': {
      get: {
        tags: ['Branches'],
        summary: 'List branches visible to the authenticated user',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Branch list' } }
      },
      post: {
        tags: ['Branches'],
        summary: 'Create a branch for the authenticated vendor',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', example: 'Lakeside Branch' },
                  code: { type: 'string', example: 'LKS' },
                  phone: { type: 'string' },
                  address: { type: 'string' },
                  isMainBranch: { type: 'boolean' }
                }
              }
            }
          }
        },
        responses: { 201: { description: 'Branch created' } }
      }
    },
    '/tables': {
      get: {
        tags: ['Tables'],
        summary: 'List tables (branch-scoped)',
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/BranchHeader' }],
        responses: { 200: { description: 'Table list' } }
      },
      post: {
        tags: ['Tables'],
        summary: 'Create a table (branch-scoped)',
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/BranchHeader' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['number'],
                properties: {
                  number: { type: 'string', example: 'T-1' },
                  capacity: { type: 'integer', example: 4 },
                  status: { type: 'string', enum: ['AVAILABLE', 'OCCUPIED', 'RESERVED', 'UNAVAILABLE'] }
                }
              }
            }
          }
        },
        responses: { 201: { description: 'Table created' } }
      }
    },
    '/tables/{id}/status': {
      patch: {
        tags: ['Tables'],
        summary: 'Update table status',
        security: [{ bearerAuth: [] }],
        parameters: [
          { $ref: '#/components/parameters/BranchHeader' },
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } }
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['AVAILABLE', 'OCCUPIED', 'RESERVED', 'UNAVAILABLE'] }
                }
              }
            }
          }
        },
        responses: { 200: { description: 'Table status updated' } }
      }
    },
    '/orders': {
      get: {
        tags: ['Orders'],
        summary: 'List orders (branch-scoped)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { $ref: '#/components/parameters/BranchHeader' },
          { in: 'query', name: 'status', schema: { type: 'string' } }
        ],
        responses: { 200: { description: 'Order list' } }
      },
      post: {
        tags: ['Orders'],
        summary: 'Create a new order (branch-scoped)',
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/BranchHeader' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateOrderRequest' }
            }
          }
        },
        responses: { 201: { description: 'Order created' } }
      }
    },
    '/orders/{id}/status': {
      patch: {
        tags: ['Orders'],
        summary: 'Update order status',
        security: [{ bearerAuth: [] }],
        parameters: [
          { $ref: '#/components/parameters/BranchHeader' },
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } }
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['PENDING', 'PREPARING', 'READY', 'SERVED', 'COMPLETED', 'CANCELLED'] }
                }
              }
            }
          }
        },
        responses: { 200: { description: 'Order status updated' } }
      }
    },
    '/payments': {
      get: {
        tags: ['Payments'],
        summary: 'List payments (branch-scoped)',
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/BranchHeader' }],
        responses: { 200: { description: 'Payment list' } }
      },
      post: {
        tags: ['Payments'],
        summary: 'Record payment / payout for an order',
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/BranchHeader' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreatePaymentRequest' }
            }
          }
        },
        responses: { 201: { description: 'Payment recorded' } }
      }
    },
    '/categories': {
      get: {
        tags: ['Menu'],
        summary: 'List menu categories',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Category list' } }
      }
    },
    '/menu-items': {
      get: {
        tags: ['Menu'],
        summary: 'List menu items',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Menu item list' } }
      }
    },
    '/reports/dashboard': {
      get: {
        tags: ['Reports'],
        summary: 'Get dashboard summary metrics (branch-scoped)',
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/BranchHeader' }],
        responses: { 200: { description: 'Dashboard report data' } }
      }
    }
  }
};
