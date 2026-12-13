import { S3Client } from "@aws-sdk/client-s3";

// Silo speaks the S3 protocol but ignores regions; the SDK still requires one.
const SILO_REGION = "us-east-1";

export interface SiloConfig {
  readonly endpoint: string;
  readonly accessKey: string;
  readonly secretKey: string;
  readonly bucket: string;
}

export interface SiloConnection {
  readonly client: S3Client;
  readonly bucket: string;
}

// Returns null when any setting is missing so the API can still start
// without Silo, the same way it starts without PostgreSQL.
export function readSiloConfig(
  environment: Readonly<Record<string, string | undefined>>,
): SiloConfig | null {
  const endpoint = environment.SILO_ENDPOINT?.trim();
  const accessKey = environment.SILO_ACCESS_KEY?.trim();
  const secretKey = environment.SILO_SECRET_KEY?.trim();
  const bucket = environment.SILO_BUCKET?.trim();

  if (!endpoint || !accessKey || !secretKey || !bucket) {
    return null;
  }

  try {
    new URL(endpoint);
  } catch {
    return null;
  }

  return { endpoint, accessKey, secretKey, bucket };
}

export function createSiloConnection(config: SiloConfig): SiloConnection {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: SILO_REGION,
    // Silo is addressed as host/bucket, not bucket.host.
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.accessKey,
      secretAccessKey: config.secretKey,
    },
  });

  return { client, bucket: config.bucket };
}
