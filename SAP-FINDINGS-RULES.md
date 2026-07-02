# SAP Findings And Rules

This file captures the practical rules discovered while testing the IAG SuccessFactors API integration.

## Authentication Path

The working API path for this project is `OAuth 2.0 + SAML bearer`.

The app generates a SAML assertion in TypeScript, exchanges it at:

```text
https://api10.successfactors.com/oauth/token
```

and then calls SAP OData with:

```text
Authorization: Bearer <access_token>
```

The direct `mTLS/X.509` path was tested earlier, but the `.cert.` endpoint rejected the supplied certificate at the SAP application/gateway layer. For this project, use the OAuth path unless the client changes the integration setup.

## Where The `.env` Values Came From

The `.env` values were not copied from the zip file's bundled `SAMLAssertion.properties`.

The bundled `SAMLAssertion.properties` belongs to the SAP assertion-generator sample project. It contains sample/demo values such as:

```text
tokenUrl=https://qaautocand-api.hcm.ondemand.com/oauth/token
userId=cgrant1
userName=cgrant
```

Those values are not IAG/Nura Space tenant values.

The project `.env` was created from the values that worked during our manual OAuth test:

```text
SAP_BASE_URL=https://api10.successfactors.com
SAP_TOKEN_URL=https://api10.successfactors.com/oauth/token
SAP_COMPANY_ID=C0001095075T2
SAP_USERNAME=NuraSpace
```

The source of each value was:

- `SAP_BASE_URL` / `SAP_TOKEN_URL`: derived from the client-provided API host and the successful token test
- `SAP_COMPANY_ID`: confirmed tenant/company ID, `C0001095075T2`
- `SAP_CLIENT_ID`: the API key provided in the integration details
- `SAP_USERNAME`: `NuraSpace`, because the placeholder user failed but `NuraSpace` successfully generated an accepted token
- `SAP_PRIVATE_KEY_WRAPPED`: extracted as the single-line wrapped private key from `NuraSpace_Certificate.pem`

So the zip file provides the generator code and an example property file. The `.env` stores the actual tested integration values.

## Environment

The current project configuration targets the client-provided UAT tenant:

```text
SAP_BASE_URL=https://api10.successfactors.com
SAP_TOKEN_URL=https://api10.successfactors.com/oauth/token
SAP_COMPANY_ID=C0001095075T2
SAP_USERNAME=NuraSpace
```

Do not infer the business environment only from the API hostname. In this integration, the client confirmed `C0001095075T2` is the UAT environment even though the working token and OData host is `api10.successfactors.com`.

The practical rule is:

```text
Environment = client-confirmed company ID + tenant setup
not URL wording alone.
```

## User ID Casing

SuccessFactors `userId` values are case-sensitive.

AU-style IDs we tested look like:

```text
S104084
S127881
S122356
```

AU-style IDs are also case-sensitive. `S104084` resolves, but `s104084` returns no user rows. Do not lowercase AU-style `S...` IDs.

NZ-style IDs can look like lowercase:

```text
si123821
si548040
si561951
```

The copied list showed IDs like `Si123821` and `Si548040`. Those exact mixed-case values did not resolve. The lowercase versions did resolve:

```text
Si123821 -> si123821
Si548040 -> si548040
```

The backend now applies a safe fallback:

```text
If the input looks like Si123456, SI123456, or si123456,
try the entered value first, then try lowercase si123456.
```

This means the user can paste `Si123821`, and the app can still find SAP records under `si123821`.

This fallback is intentionally limited to NZ-style `si...` IDs. The app does not convert ordinary AU-style IDs like `S104084` to lowercase because `s104084` is a different, non-matching value in SAP.

## EmployeeTime Visibility Does Not Prove Safety-Role Visibility

We confirmed an NZ user can be visible in `EmployeeTime`:

```text
si561951
```

That user returned leave data, but did not return safety-role data from:

```text
cust_SafetyRoles
cust_SafetyRolesDetails
Background_SafetyRoles
```

So if leave works but safety role is empty, it does not necessarily mean authentication failed. It can mean:

- that user has no safety-role record
- the safety-role object has different row-level permission
- the safety-role data is stored in a different object for that user/population
- the user ID casing is wrong

## Safety Role Source

The useful safety-role source in this tenant is:

```text
/odata/v2/cust_SafetyRoles
/odata/v2/cust_SafetyRolesDetails
```

`Background_SafetyRoles` exists, but it returned no rows for some users where the custom object did return data.

Example:

```text
S41447
```

returned a custom safety-role assignment:

```text
Safety role: 0010 -> Emergency Warden
Certification type: 0010 -> Emergency Warden
Start date: 17 Dec 2019
End date: 01 Jan 2029
```

Example:

```text
Si123821
```

is resolved as:

```text
si123821
```

and returns:

```text
Safety role: 0010 -> Emergency Warden
Certification type: 0010 -> Emergency Warden
Start date: 08 Feb 2023
End date: 01 Jan 2029
```

Example:

```text
Si548040
```

is resolved as:

```text
si548040
```

and returns:

```text
Safety role: 0020 -> First Aid Officer
Certification type: 0020 -> Apply First Aid
Start date: 02 Apr 2025
End date: 02 Apr 2027
```

## Role Codes And Picklist Labels

Raw SAP safety-role records usually return codes only:

```text
cust_SafetyRole=0010
cust_CertificationType=0010
```

Readable labels come from:

```text
/odata/v2/PickListValueV2
```

Useful picklist IDs:

```text
safetyRole
certificationType
```

This is why Tab 2 can show readable labels, while Tab 3 can show only raw codes if it calls SAP directly. Tab 2 performs the extra picklist lookup and formats the response.

## Safety Role vs Certification Type

`Safety role` is the role the person is assigned to perform.

Examples:

```text
Emergency Warden
First Aid Officer
Chief Emergency Warden
```

`Certification type` is the training or qualification category tied to that assignment.

Examples:

```text
Emergency Warden
Apply First Aid
Safety Champion Training
```

In this tenant the labels sometimes overlap, but SAP stores them as separate picklists.

## Effective-Dated Parameters

SAP effective-dated entities can use parameters such as:

```text
asOfDate
fromDate
toDate
filterParentDate
```

These are useful when looking for historical or future effective-dated records.

However, for the NZ user issue we tested, these parameters did not fix the missing result. The main issue was user ID casing for `Si...` IDs, not a missing date parameter.

## Permissions And Areas

Different areas such as AU and NZ do not normally require a different API parameter for the same OData entity.

But they can be affected by different permissions:

- row-level permission
- target population
- MDF object permission
- legal entity / business unit / country-based permission groups

So an integration user can see leave data for a person but still not see custom safety-role data for that same person.

## Practical Rule

When a query returns no data:

1. Check exact `userId` casing.
2. For NZ-style IDs, try lowercase `si`.
3. Check whether the user exists in `/odata/v2/User`.
4. Check whether leave exists in `/odata/v2/EmployeeTime`.
5. Check safety roles in `/odata/v2/cust_SafetyRoles`.
6. If leave exists but safety role does not, treat it as a data/object/permission question, not an authentication question.
