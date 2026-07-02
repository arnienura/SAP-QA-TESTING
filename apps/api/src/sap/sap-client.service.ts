import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosResponse } from 'axios';
import { SapAuthService } from './sap-auth.service';

interface ODataPage<T> {
  d: {
    results: T[];
    __next?: string;
  };
}

@Injectable()
export class SapClientService {
  private readonly leaveTypeCache = new Map<string, string | null>();

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly sapAuthService: SapAuthService,
  ) {}

  async getODataCollection<T>(pathOrUrl: string, params?: Record<string, string>) {
    return this.withRetry(async () => {
      const token = await this.sapAuthService.getToken();
      const items: T[] = [];
      let nextUrl: string | null = this.buildUrl(pathOrUrl, params);

      while (nextUrl) {
        const response: AxiosResponse<ODataPage<T>> = await firstValueFrom(
          this.httpService.get<ODataPage<T>>(nextUrl, {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'application/json',
            },
          }),
        );

        items.push(...(response.data?.d?.results ?? []));
        nextUrl = response.data?.d?.__next ?? null;
      }

      return items;
    });
  }

  async requestRaw(pathOrUrl: string, params?: Record<string, string>, accept = 'application/json') {
    const execute = async () => {
      const token = await this.sapAuthService.getToken();
      const requestUrl = this.buildUrl(pathOrUrl, params);
      const response = await fetch(requestUrl, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: accept,
        },
      });

      if (response.status === 401) {
        throw { response: { status: 401 } };
      }

      const contentType = response.headers.get('content-type') ?? '';
      const rawText = await response.text();
      let body: unknown = rawText;

      if (contentType.includes('json')) {
        try {
          body = rawText ? JSON.parse(rawText) : null;
        } catch {
          body = rawText;
        }
      }

      return {
        requestUrl,
        status: response.status,
        headers: Object.fromEntries(response.headers.entries()),
        body,
      };
    };

    return this.withRetry(execute);
  }

  async resolveLeaveTypeNames(codes: Array<string | null | undefined>): Promise<Record<string, string | null>> {
    const uniqueCodes = [...new Set(codes.filter((code): code is string => Boolean(code)))];
    const unresolved = uniqueCodes.filter((code) => !this.leaveTypeCache.has(code));

    await Promise.all(
      unresolved.map(async (code) => {
        const response = await this.withRetry<AxiosResponse<ODataPage<Record<string, string>>>>(
          async () => {
          const token = await this.sapAuthService.getToken();
          return firstValueFrom(
            this.httpService.get(this.buildUrl('/odata/v2/TimeType', {
              $format: 'json',
              $filter: `externalCode eq '${code}'`,
            }), {
              headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json',
              },
            }),
          );
          },
        );

        const match = response.data?.d?.results?.[0];
        const name = match?.externalName_defaultValue ?? match?.externalName_en_US ?? null;
        this.leaveTypeCache.set(code, name);
      }),
    );

    return uniqueCodes.reduce<Record<string, string | null>>((acc, code) => {
      acc[code] = this.leaveTypeCache.get(code) ?? null;
      return acc;
    }, {});
  }

  private async withRetry<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (!this.isUnauthorized(error)) {
        throw error;
      }

      this.sapAuthService.invalidateToken();

      try {
        return await operation();
      } catch {
        throw new InternalServerErrorException('SAP request failed after token refresh');
      }
    }
  }

  private buildUrl(pathOrUrl: string, params?: Record<string, string>): string {
    const isAbsolute = /^https?:\/\//i.test(pathOrUrl);
    const url = isAbsolute
      ? new URL(pathOrUrl)
      : new URL(pathOrUrl, this.configService.getOrThrow<string>('SAP_BASE_URL'));

    for (const [key, value] of Object.entries(params ?? {})) {
      url.searchParams.set(key, value);
    }

    return url.toString();
  }

  private isUnauthorized(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'response' in error &&
      typeof error.response === 'object' &&
      error.response !== null &&
      'status' in error.response &&
      error.response.status === 401
    );
  }
}
