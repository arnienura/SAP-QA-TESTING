# SAP EmployeeTime Viewer

Simple proof-of-concept monorepo:

- `apps/api`: NestJS backend for SAP SuccessFactors OAuth token refresh, `EmployeeTime`, safety-role, and raw OData test queries
- `apps/web`: React UI with Leave Query, Safety Roles, and API Testing tabs

## Requirements

- Node.js 22+

This project does **not** require Java at runtime. The backend recreates the SAML assertion flow in TypeScript.

## Start

1. Copy `.env.example` to `.env`
2. Fill in the SAP values
3. Install packages:

```bash
npm install
```

4. Start both apps:

```bash
npm run dev
```

5. Open the frontend:

```text
http://localhost:5173
```

The backend runs on:

```text
http://localhost:<PORT from .env>
```

In the current local `.env`, this is:

```text
http://localhost:3999
```

## Runbooks

- [SAP-FINDINGS-RULES.md](./SAP-FINDINGS-RULES.md): practical SAP rules and findings discovered during testing
- [TERMINAL-QUERY-GUIDE.md](./TERMINAL-QUERY-GUIDE.md): step-by-step terminal commands for querying the API

## Environment values

- `SAP_BASE_URL`: SuccessFactors OData base host, for example `https://api10.successfactors.com`
- `SAP_TOKEN_URL`: SuccessFactors OAuth token URL
- `SAP_COMPANY_ID`: company ID, for example `C0001095075T2`
- `SAP_CLIENT_ID`: API key / client ID
- `SAP_USERNAME`: asserted BizX username, for example `NuraSpace`
- `SAP_PRIVATE_KEY_WRAPPED`: the single-line wrapped private key value from the PEM bundle
- `SAP_ASSERTION_TTL_MINUTES`: assertion lifetime before exchange for token
- `SAP_TOKEN_REFRESH_SKEW_SECONDS`: refresh token slightly before true expiry

## Notes

- If `userId` is blank, the backend queries all users in the selected range.
- The backend uses an overlap filter:
  - leave `startDate <= rangeEnd`
  - leave `endDate >= rangeStart`
- `timeType` display names are resolved from `TimeType` and cached in memory.
