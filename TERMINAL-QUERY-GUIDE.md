# Terminal Query Guide

This guide shows how to run SAP API queries from this project using Terminal.

## 1. Go To The Project

```bash
cd "/Users/arnie/Desktop/NuraSpace/IAG-SAP/SAP-API"
```

## 2. Install Dependencies If Needed

Only run this if `node_modules` is missing or dependencies changed.

```bash
npm install
```

## 3. Confirm The Environment File Exists

```bash
ls -l .env
```

Do not print the full `.env` in shared screenshots because it contains live credentials.

Useful safe check:

```bash
grep -E '^(SAP_BASE_URL|SAP_TOKEN_URL|SAP_COMPANY_ID|SAP_USERNAME)=' .env
```

## 4. Build The Backend Helper

```bash
npm run build -w apps/api
```

## 5. Start The Backend API

Open Terminal 1 and run:

```bash
npm run dev:api
```

Leave this running.

The backend runs on the port from `.env`. In the current setup:

```text
http://localhost:3999
```

## 6. Run Queries From Another Terminal

Open Terminal 2 and go to the same project folder:

```bash
cd "/Users/arnie/Desktop/NuraSpace/IAG-SAP/SAP-API"
```

Check the backend is alive:

```bash
curl -sS "http://localhost:3999/health"
```

## 7. Query Leave By User ID

```bash
curl -sS -X POST "http://localhost:3999/employee-time/query" \
  -H "Content-Type: application/json" \
  -d '{
    "api": "EmployeeTime",
    "userId": "S122356",
    "rangeStart": "2026-01-01",
    "rangeEnd": "2026-12-31"
  }'
```

NZ-style user ID example:

```bash
curl -sS -X POST "http://localhost:3999/employee-time/query" \
  -H "Content-Type: application/json" \
  -d '{
    "api": "EmployeeTime",
    "userId": "Si561951",
    "rangeStart": "2026-06-01",
    "rangeEnd": "2026-06-04"
  }'
```

The backend will also try lowercase `si561951` automatically.

## 8. Query Safety Role By User ID

```bash
curl -sS -X POST "http://localhost:3999/safety-role/query" \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "S104084"
  }'
```

NZ-style copied ID example:

```bash
curl -sS -X POST "http://localhost:3999/safety-role/query" \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "Si123821"
  }'
```

The backend will try:

```text
Si123821
si123821
```

and returns the matched SAP user ID in the response.

## 9. Use The API Playground Endpoint

The API playground endpoint lets you test raw SAP OData GET requests through the backend token flow.

Get available presets:

```bash
curl -sS "http://localhost:3999/api-playground/options"
```

Run a raw `User` lookup:

```bash
curl -sS -X POST "http://localhost:3999/api-playground/request" \
  -H "Content-Type: application/json" \
  -d '{
    "path": "/odata/v2/User",
    "accept": "application/json",
    "queryParams": {
      "$format": "json",
      "$filter": "userId eq '\''S104084'\''",
      "$top": "1"
    }
  }'
```

Run a raw custom safety-role lookup:

```bash
curl -sS -X POST "http://localhost:3999/api-playground/request" \
  -H "Content-Type: application/json" \
  -d '{
    "path": "/odata/v2/cust_SafetyRoles",
    "accept": "application/json",
    "queryParams": {
      "$format": "json",
      "$filter": "externalCode eq '\''si123821'\''",
      "$expand": "cust_toSafetyRolesDetails"
    }
  }'
```

Remember: raw custom safety-role responses show role codes. The formatted `/safety-role/query` endpoint resolves those codes into readable labels.

## 10. Optional: Get A Token Directly Without Starting The Backend

This is useful when you want to call SAP directly from Terminal.

```bash
TOKEN=$(node --input-type=module <<'EOF'
import { config } from 'dotenv';
import { generateSuccessFactorsSamlAssertion } from './apps/api/dist/sap/saml-assertion.util.js';

config({ path: './.env', quiet: true });

const assertion = generateSuccessFactorsSamlAssertion({
  tokenUrl: process.env.SAP_TOKEN_URL,
  clientId: process.env.SAP_CLIENT_ID,
  userName: process.env.SAP_USERNAME,
  wrappedPrivateKey: process.env.SAP_PRIVATE_KEY_WRAPPED,
  expireInMinutes: Number(process.env.SAP_ASSERTION_TTL_MINUTES || 10),
});

const response = await fetch(process.env.SAP_TOKEN_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    company_id: process.env.SAP_COMPANY_ID,
    client_id: process.env.SAP_CLIENT_ID,
    grant_type: 'urn:ietf:params:oauth:grant-type:saml2-bearer',
    assertion,
  }),
});

const json = await response.json();
if (!json.access_token) {
  console.error(JSON.stringify(json, null, 2));
  process.exit(1);
}

process.stdout.write(json.access_token);
EOF
)
```

Check that a token was created:

```bash
echo "${#TOKEN}"
```

It should print a large number.

## Reference API Commands

Direct SAP `User` query:

```bash
curl -sS -G "https://api10.successfactors.com/odata/v2/User" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Accept: application/json" \
  --data-urlencode '$format=json' \
  --data-urlencode "$filter=userId eq 'S104084'" \
  --data-urlencode '$top=1'
```

Direct SAP `EmployeeTime` query:

```bash
curl -sS -G "https://api10.successfactors.com/odata/v2/EmployeeTime" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Accept: application/json" \
  --data-urlencode '$format=json' \
  --data-urlencode "$filter=userId eq 'S122356' and startDate le datetime'2026-12-31T00:00:00' and endDate ge datetime'2026-01-01T00:00:00'"
```

Direct SAP custom safety-role query:

```bash
curl -sS -G "https://api10.successfactors.com/odata/v2/cust_SafetyRoles" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Accept: application/json" \
  --data-urlencode '$format=json' \
  --data-urlencode "$filter=externalCode eq 'si123821'" \
  --data-urlencode '$expand=cust_toSafetyRolesDetails'
```

Direct SAP safety-role picklist query:

```bash
curl -sS -G "https://api10.successfactors.com/odata/v2/PickListValueV2" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Accept: application/json" \
  --data-urlencode '$format=json' \
  --data-urlencode "$filter=PickListV2_id eq 'safetyRole' and status eq 'A'"
```

Direct SAP certification-type picklist query:

```bash
curl -sS -G "https://api10.successfactors.com/odata/v2/PickListValueV2" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Accept: application/json" \
  --data-urlencode '$format=json' \
  --data-urlencode "$filter=PickListV2_id eq 'certificationType' and status eq 'A'"
```
