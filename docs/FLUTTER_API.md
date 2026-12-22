# Flutter Mobile App API Guide

Base URL (local dev): `http://<YOUR_LOCAL_IP>:5500/api`
Interactive Swagger UI: `http://localhost:5500/api/docs`
OpenAPI 3.0 JSON Spec: `http://localhost:5500/api/docs.json`

All authenticated requests require:
- `Authorization: Bearer <jwt_token>`
- `Content-Type: application/json`
- Optional branch context header: `x-branch-id: <branchId>` (for unrestricted owners/admins switching branches; branch-assigned staff are automatically locked to their assigned branch)

---

## 1. Mobile-Specific Endpoints (`/api/mobile`)

### `GET /api/mobile/config` (Public)
Returns API version, server timestamp, auth scheme, and supported capabilities.

### `POST /api/mobile/auth/login` (Public)
Authenticates a staff/owner user and returns everything needed on startup in one call.

**Request:**
```json
{
  "email": "staff@example.com",
  "password": "password123",
  "deviceId": "pixel-8-001",
  "platform": "android",
  "deviceName": "Pixel 8",
  "appVersion": "1.0.0",
  "pushToken": "fcm-token-optional"
}
```

**Response:**
```json
{
  "message": "Login successful",
  "token": "<jwt>",
  "user": { "_id": "...", "name": "...", "role": "WAITER", "branchIds": ["..."] },
  "vendor": { "_id": "...", "name": "My Restaurant", "currency": "NPR" },
  "branches": [{ "_id": "...", "name": "Main Branch", "isMainBranch": true }],
  "activeBranchId": "...",
  "isBranchRestricted": true,
  "device": { "_id": "...", "deviceId": "pixel-8-001" }
}
```

### `GET /api/mobile/bootstrap` (Auth Required)
Single-call initial load / branch-switch payload:
- `user`, `vendor`, `branches`, `activeBranchId`, `isBranchRestricted`
- `tables`, `categories`, `menuItems`, `activeOrders`

### `GET /api/mobile/sync` (Auth Required)
Lightweight live sync payload for polling / pull-to-refresh:
- `serverTime`, `activeBranchId`, `isBranchRestricted`
- `summary`: `{ totalTables, availableTables, occupiedTables, reservedTables, unavailableTables, activeOrdersCount }`
- `tables`, `activeOrders`

### Device Registration (Auth Required)
- `GET /api/mobile/devices` — List active devices for the logged-in user
- `POST /api/mobile/devices/register` — Register/update `deviceId`, `platform`, `deviceName`, `appVersion`, `pushToken`
- `DELETE /api/mobile/devices/:deviceId` — Unregister device (e.g. on logout)

---

## 2. Core POS Endpoints (Branch-Scoped via `x-branch-id`)

- **Branches**: `GET /api/vendors/my-branches`
- **Tables**: `GET /api/tables`, `POST /api/tables`, `PUT /api/tables/:id`, `PATCH /api/tables/:id/status`
- **Orders**: `GET /api/orders`, `POST /api/orders`, `GET /api/orders/:id`, `PATCH /api/orders/:id/status`, `POST /api/orders/:id/items`, `DELETE /api/orders/:id/items/:itemId`
- **Billing / Payments**: `GET /api/payments`, `POST /api/payments`
- **Menu**: `GET /api/categories`, `GET /api/menu-items`
- **Reports**: `GET /api/reports/dashboard`

---

## 3. Minimal Flutter (Dio) Client Example

```dart
import 'package:dio/dio.dart';

class PosApiClient {
  final Dio dio;
  String? _token;
  String? _branchId;

  PosApiClient(String baseUrl)
      : dio = Dio(BaseOptions(
          baseUrl: baseUrl,
          connectTimeout: const Duration(seconds: 10),
          receiveTimeout: const Duration(seconds: 15),
          headers: {'Content-Type': 'application/json'},
        )) {
    dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) {
        if (_token != null) options.headers['Authorization'] = 'Bearer $_token';
        if (_branchId != null && _branchId!.isNotEmpty) {
          options.headers['x-branch-id'] = _branchId;
        }
        handler.next(options);
      },
    ));
  }

  void setBranch(String? branchId) => _branchId = branchId;

  Future<Map<String, dynamic>> login(String email, String password, {String? deviceId}) async {
    final res = await dio.post('/mobile/auth/login', data: {
      'email': email,
      'password': password,
      if (deviceId != null) 'deviceId': deviceId,
    });
    _token = res.data['token'];
    _branchId = res.data['activeBranchId'];
    return Map<String, dynamic>.from(res.data);
  }

  Future<Map<String, dynamic>> bootstrap() async {
    final res = await dio.get('/mobile/bootstrap');
    return Map<String, dynamic>.from(res.data['data']);
  }

  Future<Map<String, dynamic>> sync() async {
    final res = await dio.get('/mobile/sync');
    return Map<String, dynamic>.from(res.data['data']);
  }
}
```
