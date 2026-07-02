import { create } from 'xmlbuilder2';
import { SignedXml } from 'xml-crypto';
import { randomUUID } from 'node:crypto';

interface AssertionOptions {
  tokenUrl: string;
  clientId: string;
  userName: string;
  wrappedPrivateKey: string;
  expireInMinutes: number;
}

function unwrapPrivateKey(wrappedPrivateKey: string): string {
  const firstDecode = Buffer.from(wrappedPrivateKey, 'base64').toString('utf8');
  const [base64Pkcs8] = firstDecode.split('###');
  const derBuffer = Buffer.from(base64Pkcs8, 'base64');
  const pemBody = derBuffer.toString('base64').match(/.{1,64}/g)?.join('\n') ?? '';
  return `-----BEGIN PRIVATE KEY-----\n${pemBody}\n-----END PRIVATE KEY-----`;
}

export function generateSuccessFactorsSamlAssertion({
  tokenUrl,
  clientId,
  userName,
  wrappedPrivateKey,
  expireInMinutes,
}: AssertionOptions): string {
  const issueInstant = new Date();
  const expiresAt = new Date(issueInstant.getTime() + expireInMinutes * 60 * 1000);
  const assertionId = randomUUID();
  const sessionIndex = randomUUID();

  const doc = create({ version: '1.0', encoding: 'UTF-8' })
    .ele('saml2:Assertion', {
      'xmlns:saml2': 'urn:oasis:names:tc:SAML:2.0:assertion',
      'xmlns:xs': 'http://www.w3.org/2001/XMLSchema',
      'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance',
      ID: assertionId,
      Version: '2.0',
      IssueInstant: issueInstant.toISOString(),
    })
    .ele('saml2:Issuer')
    .txt('www.successfactors.com')
    .up()
    .ele('saml2:Subject')
    .ele('saml2:NameID', {
      Format: 'urn:oasis:names:tc:SAML:1.1:nameid-format:unspecified',
    })
    .txt(userName)
    .up()
    .ele('saml2:SubjectConfirmation', {
      Method: 'urn:oasis:names:tc:SAML:2.0:cm:bearer',
    })
    .ele('saml2:SubjectConfirmationData', {
      NotOnOrAfter: expiresAt.toISOString(),
      Recipient: tokenUrl,
    })
    .up()
    .up()
    .up()
    .ele('saml2:Conditions', {
      NotBefore: issueInstant.toISOString(),
      NotOnOrAfter: expiresAt.toISOString(),
    })
    .ele('saml2:AudienceRestriction')
    .ele('saml2:Audience')
    .txt('www.successfactors.com')
    .up()
    .up()
    .up()
    .ele('saml2:AuthnStatement', {
      AuthnInstant: issueInstant.toISOString(),
      SessionIndex: sessionIndex,
    })
    .ele('saml2:AuthnContext')
    .ele('saml2:AuthnContextClassRef')
    .txt('urn:oasis:names:tc:SAML:2.0:ac:classes:PasswordProtectedTransport')
    .up()
    .up()
    .up()
    .ele('saml2:AttributeStatement')
    .ele('saml2:Attribute', {
      Name: 'api_key',
    })
    .ele('saml2:AttributeValue', {
      'xsi:type': 'xs:string',
    })
    .txt(clientId)
    .up()
    .up()
    .up()
    .ele('saml2:AttributeStatement')
    .ele('saml2:Attribute', {
      Name: 'use_username',
    })
    .ele('saml2:AttributeValue', {
      'xsi:type': 'xs:string',
    })
    .txt('true')
    .up()
    .up()
    .up()
    .up();

  const xml = doc.end({ prettyPrint: false });
  const signer = new SignedXml({
    privateKey: unwrapPrivateKey(wrappedPrivateKey),
    signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
    canonicalizationAlgorithm: 'http://www.w3.org/2001/10/xml-exc-c14n#',
  });

  signer.addReference({
    xpath: "/*[local-name()='Assertion']",
    uri: `#${assertionId}`,
    digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/2001/10/xml-exc-c14n#',
    ],
  });
  signer.getKeyInfoContent = () => '';
  signer.computeSignature(xml, {
    location: {
      reference: "/*[local-name()='Assertion']/*[local-name()='Issuer']",
      action: 'after',
    },
  });

  return Buffer.from(signer.getSignedXml(), 'utf8').toString('base64');
}
