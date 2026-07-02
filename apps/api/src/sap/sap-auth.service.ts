import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { generateSuccessFactorsSamlAssertion } from './saml-assertion.util';

interface CachedToken {
  value: string;
  expiresAt: number;
}

@Injectable()
export class SapAuthService {
  private cachedToken: CachedToken | null = null;
  private refreshPromise: Promise<string> | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {}

  async getToken(): Promise<string> {
    const skewMs = this.getTokenRefreshSkewSeconds() * 1000;
    if (this.cachedToken && Date.now() < this.cachedToken.expiresAt - skewMs) {
      return this.cachedToken.value;
    }

    if (!this.refreshPromise) {
      this.refreshPromise = this.refreshToken().finally(() => {
        this.refreshPromise = null;
      });
    }

    return this.refreshPromise;
  }

  invalidateToken() {
    this.cachedToken = null;
  }

  private async refreshToken(): Promise<string> {
    const assertion = generateSuccessFactorsSamlAssertion({
      tokenUrl: this.getRequired('SAP_TOKEN_URL'),
      clientId: this.getRequired('SAP_CLIENT_ID'),
      userName: this.getRequired('SAP_USERNAME'),
      wrappedPrivateKey: this.getRequired('SAP_PRIVATE_KEY_WRAPPED'),
      expireInMinutes: Number(this.configService.get('SAP_ASSERTION_TTL_MINUTES') ?? 10),
    });

    const body = new URLSearchParams({
      company_id: this.getRequired('SAP_COMPANY_ID'),
      client_id: this.getRequired('SAP_CLIENT_ID'),
      grant_type: 'urn:ietf:params:oauth:grant-type:saml2-bearer',
      assertion,
    });

    try {
      const response = await firstValueFrom(
        this.httpService.post(this.getRequired('SAP_TOKEN_URL'), body.toString(), {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        }),
      );

      const accessToken = response.data?.access_token as string | undefined;
      const expiresIn = Number(response.data?.expires_in ?? 0);

      if (!accessToken || !expiresIn) {
        throw new Error('SAP token response did not include access_token/expires_in');
      }

      this.cachedToken = {
        value: accessToken,
        expiresAt: Date.now() + expiresIn * 1000,
      };

      return accessToken;
    } catch (error) {
      throw new InternalServerErrorException('Failed to obtain SAP OAuth token');
    }
  }

  private getTokenRefreshSkewSeconds(): number {
    return Number(this.configService.get('SAP_TOKEN_REFRESH_SKEW_SECONDS') ?? 120);
  }

  private getRequired(key: string): string {
    const value = this.configService.get<string>(key);
    if (!value) {
      throw new InternalServerErrorException(`Missing required environment variable: ${key}`);
    }
    return value;
  }
}
