import { randomUUID } from 'node:crypto';
import { Client } from 'minio';

import { env } from '../../../config/env.js';
import { FileStorageModeEnum } from '../../../core/enums/file-storage-mode.enum.js';
import type { FileBinaryPayload } from '../../../core/interfaces/files.js';
import type { FileProviderContract, FileUrlOptions } from '../fileServiceBase/file-provider.contract.js';

interface S3CompatibleConfig {
  endpoint: string;
  port: number;
  useSSL: boolean;
  accessKey: string;
  secretKey: string;
  bucket: string;
  region?: string;
  storageMode: FileStorageModeEnum;
  missingMessage: string;
}

export class FileS3CompatibleService implements FileProviderContract {
  readonly storageMode: FileStorageModeEnum;

  private readonly client: Client;
  private readonly bucketName: string;

  constructor(config: S3CompatibleConfig) {
    if (!config.endpoint || !config.bucket || !config.accessKey || !config.secretKey) {
      throw new Error(config.missingMessage);
    }

    this.client = new Client({
      endPoint: config.endpoint,
      port: config.port,
      useSSL: config.useSSL,
      accessKey: config.accessKey,
      secretKey: config.secretKey,
      region: config.region,
    });
    this.bucketName = config.bucket;
    this.storageMode = config.storageMode;
  }

  static fromDefaultS3(): FileS3CompatibleService {
    return new FileS3CompatibleService({
      endpoint: env.s3Endpoint,
      port: env.s3Port || (env.s3UseSSL ? 443 : 80),
      useSSL: env.s3UseSSL,
      accessKey: env.s3AccessKeyId,
      secretKey: env.s3SecretAccessKey,
      bucket: env.s3Bucket,
      region: env.s3Region || undefined,
      storageMode: FileStorageModeEnum.S3,
      missingMessage: 'S3-compatible bucket provider requires S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY.',
    });
  }

  static fromCloudflareR2(): FileS3CompatibleService {
    return new FileS3CompatibleService({
      endpoint: env.r2AccountId ? `${env.r2AccountId}.r2.cloudflarestorage.com` : '',
      port: 443,
      useSSL: true,
      accessKey: env.r2AccessKeyId,
      secretKey: env.r2SecretAccessKey,
      bucket: env.r2Bucket,
      region: 'auto',
      storageMode: FileStorageModeEnum.R2,
      missingMessage: 'R2 storage provider requires R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET.',
    });
  }

  async uploadFile(payload: FileBinaryPayload): Promise<string> {
    const extension = this.normalizeExtension(payload.extension);
    const fileName = this.buildObjectKey(payload.folder, extension);

    await this.client.putObject(this.bucketName, fileName, payload.buffer, payload.size, {
      'Content-Type': payload.mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    });

    return fileName;
  }

  async getFileUrl(fileName: string, options?: FileUrlOptions) {
    try {
      // ponytail: UUID object keys are immutable; skip a bucket HEAD round trip
      // and let the client fallback handle the rare missing object.
      const requestParams: Record<string, string> = {
        'response-cache-control': 'public, max-age=3600, stale-while-revalidate=86400',
      };

      if (options?.forceDownload) {
        requestParams['response-content-disposition'] = `attachment; filename="${options.downloadName ?? fileName}"`;
      }

      return await this.client.presignedGetObject(this.bucketName, fileName, 60 * 60 * 24 * 7, requestParams);
    } catch (error) {
      const minioError = this.toMinioError(error as Error | { code?: string } | null);
      if (this.isMissingObjectError(minioError)) {
        return null;
      }

      throw error;
    }
  }

  async deleteFile(fileName: string) {
    try {
      await this.client.removeObject(this.bucketName, fileName);
      return true;
    } catch (error) {
      const minioError = this.toMinioError(error as Error | { code?: string } | null);
      if (this.isMissingObjectError(minioError)) {
        return false;
      }

      throw error;
    }
  }

  async clearBucket(): Promise<number> {
    const objectNames = await this.listBucketObjectNames();

    for (const objectName of objectNames) {
      await this.client.removeObject(this.bucketName, objectName);
    }

    return objectNames.length;
  }

  private normalizeExtension(extension: string | null | undefined) {
    return extension?.trim().replace(/^\./u, '').toLowerCase() || '';
  }

  private buildObjectKey(folder: string | null | undefined, extension: string) {
    const normalizedFolder = folder
      ?.trim()
      .replace(/\\/gu, '/')
      .replace(/^\/+|\/+$/gu, '')
      .replace(/\/{2,}/gu, '/');
    const baseName = `${randomUUID()}.${extension || 'bin'}`;

    return normalizedFolder ? `${normalizedFolder}/${baseName}` : baseName;
  }

  private async listBucketObjectNames(): Promise<string[]> {
    const stream = (this.client as unknown as {
      listObjectsV2(bucketName: string, prefix: string, recursive: boolean): NodeJS.EventEmitter;
    }).listObjectsV2(this.bucketName, '', true);

    return await new Promise<string[]>((resolve, reject) => {
      const objectNames: string[] = [];

      stream.on('data', (entry: { name?: string }) => {
        if (typeof entry?.name === 'string' && entry.name.trim()) {
          objectNames.push(entry.name);
        }
      });
      stream.on('end', () => resolve(objectNames));
      stream.on('error', reject);
    });
  }

  private isMissingObjectError(error: { code?: string } | null | undefined) {
    return error !== undefined && error !== null && (error.code === 'NoSuchKey' || error.code === 'NotFound');
  }

  private toMinioError(error: Error | { code?: string } | null): { code?: string } | null {
    return error && typeof error === 'object' ? ('code' in error ? { code: error.code } : null) : null;
  }
}
