# Modular Monolith Architecture

CuppaJoe? by Digit Nepal runs as a **strict Modular Monolith** inside `server/src/`.

## Structure

- **Shared Kernel (`server/src/shared/index.js`)**: Pure cross-cutting infrastructure (`config/`, `database/`, `PostgresModel.js`, `upload.js`, `ApiError`, `asyncHandler`, `generateToken`, `generateScopedSerial`, `permissionService`). Has **zero** dependencies on domain modules.
- **Bounded Domain Modules (`server/src/modules/<domain>/`)**: Each of the 11 modules (`auth`, `users`, `vendors`, `menu`, `tables`, `orders`, `payments`, `inventory`, `customers`, `reports`, `printing`) encapsulates its own routes, controllers, models, repositories, and services behind a single public `index.js` barrel.
- **Composition Root (`server/src/modules/index.js` & `server/src/app.js`)**: Mounts all module routers under `/api` and wires dependency-inversion hooks (`registerUserModel`, `registerVendorLookup`) so `auth` remains a cycle-free leaf module.

## Boundary Rules (Enforced by `server/src/architecture.test.js`)

1. Every module in `server/src/modules/*` must expose an `index.js` entrypoint.
2. Cross-module imports may only target `../<otherModule>/index.js` (never internal files).
3. The Shared Kernel may never import from `server/src/modules/`.
4. Legacy flat `controllers/` and `routes/` directories are prohibited.
