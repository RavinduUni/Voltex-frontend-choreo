# Voltex Frontend

Voltex is a full-stack e-commerce store for consumer electronics. This repository contains the React + Vite frontend, which talks to a separate Spring Boot REST API backed by MySQL and uses Choreo Identity & Access Management for sign-in.

## Features

- Sign-in and self sign-up through Choreo Identity & Access Management (OAuth 2.0 / OpenID Connect, Authorization Code flow with PKCE).
- Home page and paged product catalog with category filter, text search and sorting (featured, price, name, newest).
- Product detail pages with specifications.
- Side-by-side comparison of up to 3 products.
- Wishlist and compare lists, saved in the browser per user.
- Cart stored on the backend, with a cart drawer and quantity controls.
- Checkout with a saved delivery address and an order receipt.
- Order history, saved in the browser per user (the backend has no "list my orders" endpoint).
- Profile page for editing the store's own user details and address.
- Command palette for searching pages, categories and products (Ctrl+K, Cmd+K or "/").
- Admin page (ADMIN role only) with three tabs:
  - Products: add, edit, hide, show and soft-delete products, and upload product images.
  - Customers: list store users.
  - Open carts: list every user's cart lines.
- Product images served from ImageKit are resized to their display size.
- Configurable display currency and locale.
- Code splitting: most pages and large libraries load as separate files.

## Tech stack

| Area | Technology | Version (from package.json) |
| --- | --- | --- |
| UI library | React, React DOM | 18.3.1 |
| Build tool and dev server | Vite, @vitejs/plugin-react | 5.4.11, 4.3.4 |
| Routing | React Router DOM | 6.28.0 |
| HTTP client | Axios | 1.7.9 |
| Authentication SDK | @thunderid/react | ^1.38.0 |
| Animation | GSAP, @gsap/react | 3.15.0, 2.1.2 |
| Icons | lucide-react | 0.460.0 |
| Fonts | @fontsource-variable/archivo, geist, geist-mono | 5.3.0 |
| Identity provider | Choreo Identity & Access Management | Hosted service |
| Backend (separate repository) | Spring Boot REST API with MySQL | Not part of this repository |

## Architecture

```mermaid
flowchart LR
    Browser["Browser"]
    React["React app (Vite build)"]
    Choreo["Choreo Identity & Access Management"]
    API["Spring Boot REST API"]
    DB[("MySQL")]

    Browser -->|"loads"| React
    React -->|"redirect to sign-in or sign-up (PKCE)"| Choreo
    Choreo -->|"authorization code"| React
    React -->|"/api requests with Bearer token"| API
    API -->|"fetch public keys (JWKS)"| Choreo
    API -->|"SQL"| DB
```

In development, the Vite dev server proxies every `/api` request to the backend, so the browser makes same-origin calls. In production, `vercel.json` rewrites `/api/*` to the backend and sends all other paths to `index.html`.

## Authentication with Choreo

### Overview

The store does not have its own login form. When a user signs in, the browser goes to a login page hosted by Choreo. Choreo checks the username and password and sends the user back to the store with a one-time code. The ThunderID React SDK exchanges that code for tokens.

The frontend then sends the access token with every API request. The Spring Boot backend checks the token and decides what the user may do. The route guards in the frontend only control what the user sees. The backend enforces the real security.

Step by step:

1. The user clicks "Sign in or create an account" on `/signin`. The ThunderID React SDK (`@thunderid/react`) redirects to the Choreo login page, using the Authorization Code flow with PKCE.
2. Choreo checks the username and password. The store never sees the password.
3. Choreo redirects back with a code. The SDK exchanges it for tokens.
4. The Axios request interceptor in `src/api/client.js` adds the access token to each API request as `Authorization: Bearer <token>`.
5. `AuthContext` calls `GET /api/users/me` on the backend to load the store's own user record.
6. `RequireAuth`, `GuestOnly` and `RequireAdmin` protect the routes.

The store's sign-in page at `/signin` has one button. It does not collect a username or password.

![Store sign-in page with the "Sign in or create an account" button](docs/screenshots/store-sign-in.png)

### Sign-in with PKCE

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant App as "React app"
    participant SDK as "ThunderID React SDK"
    participant Choreo as "Choreo Identity & Access Management"
    participant API as "Spring Boot API"

    User->>App: Click "Sign in or create an account"
    App->>SDK: signIn()
    SDK->>SDK: Create code verifier and code challenge
    SDK->>Choreo: Redirect to authorize endpoint with code challenge
    Choreo->>User: Show hosted login page
    User->>Choreo: Enter username and password
    Choreo->>SDK: Redirect back with authorization code
    SDK->>Choreo: Exchange code and code verifier for tokens
    Choreo-->>SDK: Access token and ID token
    SDK-->>App: isSignedIn is true
    App->>API: GET /api/users/me with Bearer token
    API-->>App: Store user record
    App->>User: Show the store
```

The user enters their username and password on the login page hosted by Choreo, not in the store. The page also has a link to sign up.

![Choreo Identity & Access Management hosted sign-in page](docs/screenshots/choreo-sign-in.jpg)

### New user sign-up and first store account

New users register through a self sign-up flow hosted by Choreo and return to the store signed in. On the first API call, the backend creates their store account as a CUSTOMER. Admin roles are assigned only in Choreo.

The sign-up form asks for a username, password, first name, last name and email address.

![Choreo Identity & Access Management hosted sign-up page](docs/screenshots/choreo-sign-up.jpg)

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant App as "React app"
    participant Choreo as "Choreo Identity & Access Management"
    participant API as "Spring Boot API"
    participant DB as "MySQL"

    User->>App: Click "Sign in or create an account"
    App->>Choreo: Redirect to hosted page (PKCE)
    User->>Choreo: Choose to create an account
    User->>Choreo: Submit sign-up details
    Choreo->>Choreo: Create user in Choreo
    Choreo->>App: Redirect back with authorization code
    App->>Choreo: Exchange code for tokens
    Choreo-->>App: Access token
    App->>API: GET /api/users/me with Bearer token
    API->>API: Verify token signature and claims
    API->>DB: Find user by "sub" claim
    DB-->>API: Not found
    API->>DB: Create user with role CUSTOMER
    DB-->>API: New user
    API-->>App: Store user record
    App->>User: Show the store, signed in
```

### API request: 401, 403 and success paths

```mermaid
flowchart TD
    Start["React app calls the API"] --> Interceptor["Axios interceptor adds Bearer token if signed in"]
    Interceptor --> Backend["Spring Boot resource server"]
    Backend --> HasToken{"Token present?"}
    HasToken -->|"No"| R401["401 Unauthorized"]
    HasToken -->|"Yes"| Verify{"Signature valid (JWKS) and type, expiry, issuer, audience OK?"}
    Verify -->|"No"| R401
    Verify -->|"Yes"| Convert["ChoreoUserConverter: find or create user by sub, set role from roles claim"]
    Convert --> Role{"Role allowed for this endpoint?"}
    Role -->|"No"| R403["403 Forbidden"]
    Role -->|"Yes"| OK["200 or 201 with data"]
    R401 --> Signout["Frontend clears the user and shows 'Your session ended'"]
    R403 --> ShowError["Frontend shows an error message"]
    OK --> Render["Frontend renders the result"]
```

### Which file does what

| File | Job in the login process |
| --- | --- |
| `src/main.jsx` | Wraps the app in `ThunderIDProvider` with the client ID, issuer URL and scopes `openid`, `profile`, `email`. |
| `src/config.js` | Reads `VITE_CHOREO_ISSUER`, `VITE_CHOREO_CLIENT_ID` and `VITE_API_BASE_URL` from the environment. |
| `src/pages/AuthPage.jsx` | The `/signin` page. Its button calls `login()`, which starts the redirect to Choreo. Shows sign-in errors. |
| `src/context/AuthContext.jsx` | Reads sign-in state from `useThunderID()`, registers the token getter, loads `GET /api/users/me`, exposes `user`, `status`, `isAdmin`, `login` and `logout`, and handles a 401 during a session. |
| `src/api/client.js` | Shared Axios instance. Adds `Authorization: Bearer <token>` to requests and notifies listeners on a 401 response. |
| `src/api/endpoints.js` | Defines the backend calls, including `userApi.me()`. |
| `src/components/Guards.jsx` | `RequireAuth`, `GuestOnly` and `RequireAdmin` route guards. |
| `src/App.jsx` | Applies the guards to the routes. |

Route protection in `src/App.jsx`:

- `/signin` uses `GuestOnly`. Signed-in users are sent to `/`.
- Every other page, including the home page and shop, uses `RequireAuth`. Guests are sent to `/signin`.
- `/admin` also uses `RequireAdmin`. Users without the ADMIN role are sent to `/`.

### How the backend handles the token

The backend is in a separate repository. It works as follows:

- It is a stateless OAuth2 resource server. It verifies the JWT signature with Choreo's public keys (JWKS) and checks the token type, expiry, issuer and audience.
- `ChoreoUserConverter` finds the local user by the token's `sub` claim, or creates one on the first sign-in. It then sets the role from the `roles` claim (ADMIN or CUSTOMER).
- A missing or invalid token returns 401. The wrong role returns 403.

## Why Choreo Identity matters for this application

- **No password handling.** For Choreo accounts, the store never receives, handles or stores passwords. Choreo checks credentials on its own hosted pages.
- **No signing secret in the backend.** The backend verifies tokens with Choreo's public keys (JWKS). It does not need a shared secret to sign or check tokens.
- **Open standards.** Sign-in uses OAuth 2.0, OpenID Connect and PKCE through a maintained SDK, instead of custom login code.
- **One place for identity.** Users, roles and login flows are managed in the Choreo console.
- **Room to grow.** Choreo makes it possible to add features such as multi-factor authentication or social login later, with little or no change to the store code. These are not configured in this project today.

**Trade-off:** sign-in depends on an external service. If Choreo is unavailable, users cannot sign in or sign up, and the store cannot be used because every page requires sign-in.

## Getting started

### Prerequisites

- Node.js and npm. The exact Node.js version is not pinned in this repository. A current LTS release is recommended.
- A running instance of the Voltex Spring Boot backend.
- A Choreo Identity & Access Management application (see [Choreo setup](#choreo-setup)).

### Install

```bash
npm install
```

### Environment variables

Copy `.env.example` to `.env` and fill in the values. The `.env` file is listed in `.gitignore`. Do not commit it.

| Variable | Required | Default in code | Description |
| --- | --- | --- | --- |
| `VITE_CHOREO_ISSUER` | Yes | None | Issuer (base) URL of your Choreo application, for example `<your-issuer-url>`. |
| `VITE_CHOREO_CLIENT_ID` | Yes | None | Client ID of your Choreo browser application, for example `<your-client-id>`. |
| `VITE_BACKEND_URL` | For `npm run dev` | `http://localhost:5000` | Backend URL used by the Vite dev proxy, for example `<your-backend-url>`. |
| `VITE_API_BASE_URL` | No | `/api` | Base path Axios uses for API calls. Keep `/api` when using the dev proxy or a rewrite. Use a full URL only if the backend allows CORS. |
| `VITE_CURRENCY` | No | `LKR` | ISO currency code for displayed prices. |
| `VITE_LOCALE` | No | `en-LK` | Locale used to format prices. |
| `VITE_IMAGEKIT_ENDPOINT` | No | Empty | Custom ImageKit URL endpoint. `ik.imagekit.io` URLs are detected without it. |

Example `.env`:

```bash
VITE_CHOREO_ISSUER=<your-issuer-url>
VITE_CHOREO_CLIENT_ID=<your-client-id>
VITE_BACKEND_URL=<your-backend-url>
VITE_API_BASE_URL=/api
VITE_CURRENCY=LKR
VITE_LOCALE=en-LK
VITE_IMAGEKIT_ENDPOINT=
```

> Note: `.env.example` does not yet list `VITE_CHOREO_ISSUER` and `VITE_CHOREO_CLIENT_ID`. Add them to your `.env` by hand.

### Run

```bash
npm run dev
```

The dev server runs on http://localhost:5173 and proxies `/api` to `VITE_BACKEND_URL`.

### Build

```bash
npm run build
npm run preview
```

`npm run build` writes the production build to `dist/`. `npm run preview` serves that build locally.

The backend has no CORS configuration, so the deployed frontend must forward `/api` to the backend from the same origin. The included `vercel.json` does this on Vercel. Vite reads `VITE_*` variables at build time, so set them in your hosting provider before building.

### Other scripts

| Script | Command | Purpose |
| --- | --- | --- |
| `dev` | `vite` | Start the dev server. |
| `build` | `vite build` | Create a production build. |
| `preview` | `vite preview` | Serve the production build locally. |
| `mock` | `node mock-api/server.js` | Start a local mock of the API. It issues its own test tokens and was written for the earlier email and password login, so it does not match the Choreo flow. |

## Choreo setup

These steps describe the configuration this frontend and the backend expect. Labels in the Choreo console may differ slightly.

1. **Register a browser application.** In Choreo Identity & Access Management, create an application for a browser-based (single-page) client. It must use the Authorization Code flow with PKCE and no client secret. Copy the client ID into `VITE_CHOREO_CLIENT_ID` and the issuer URL into `VITE_CHOREO_ISSUER`.
2. **Set the redirect URL.** Add the URL where the store runs, for example `http://localhost:5173` for development and `<your-frontend-url>` for production. Also allow the same origins for CORS if the console asks for it.
3. **Allow the Person user type.** Allow users of the Person user type to sign in to the application.
4. **Add claims to the access token.** Include `email`, `email_verified`, `given_name`, `family_name` and `roles` in the access token. The backend reads `sub` and `roles` from it.
5. **Create an ADMIN role.** Create a role named `ADMIN` and assign it to the users who should manage the store. Users without this role are treated as CUSTOMER.
6. **Assign the sign-in and sign-up flows.** Assign a sign-in flow (username and password) and a self sign-up flow to the application.
7. **Deploy to Development.** Deploy the configuration to the Development environment and use that environment's issuer URL.

The backend must be configured with the same issuer and audience, and with the JWKS URL of the same Choreo environment.

## Project structure

```text
.
├── mock-api/              Local mock of the API (legacy, see "Other scripts")
├── public/                Static files
├── src/
│   ├── api/               Axios client and backend endpoint definitions
│   ├── components/        Layout, navbar, route guards, cart drawer, command palette and shared UI
│   ├── context/           Auth, cart, catalog, wishlist and compare lists, toasts
│   ├── hooks/             Catalog and product data hooks
│   ├── lib/               GSAP motion helpers
│   ├── pages/             Route pages
│   │   └── admin/         Admin page and product form
│   ├── styles/            Global CSS
│   ├── utils/             Formatting, images, specs and local storage helpers
│   ├── App.jsx            Routes and providers
│   ├── config.js          Environment-based configuration
│   └── main.jsx           Entry point and ThunderIDProvider
├── docs/screenshots/      Screenshots used in this README
├── .env.example           Example environment variables
├── vercel.json            Production rewrites for /api and the SPA
└── vite.config.js         Vite config, dev proxy and chunk splitting
```

## Known limitations

- **Email ownership is not verified during sign-up yet.** A new user can register with an email address they do not own.
- Order history and the wishlist and compare lists are stored in the browser. They do not follow the user to another device.
- Every page requires sign-in, so guests cannot browse the catalog.
- `src/api/endpoints.js` still contains `authApi.register` and `authApi.login` for the old email and password endpoints. The app does not use them.
