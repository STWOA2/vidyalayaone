import { S3Client, PutObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import config from '../config/config';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '@vidyalayaone/logger';

class StorageService {
  private s3: S3Client;
  private bucketName: string;

  constructor() {
    this.s3 = new S3Client({ region: config.aws.region });
    this.bucketName = config.aws.s3BucketName;

    if (!this.bucketName) {
      logger.warn('AWS_S3_BUCKET_NAME not set — uploads will fail');
    }
  }

  async uploadFile(
    file: Express.Multer.File,
    folder?: string
  ): Promise<{
    url: string;
    fileName: string;
    mimeType: string;
    size: number;
  }> {
    if (!file || !file.buffer) {
      throw new Error('Invalid file: file or file buffer is missing');
    }

    if (!file.mimetype) {
      throw new Error('Invalid file: mimetype is missing');
    }

    const fileExtension = path.extname(file.originalname);
    const fileName = `${uuidv4()}${fileExtension}`;
    const key = folder ? `${folder}/${fileName}` : fileName;

    await this.s3.send(new PutObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
      CacheControl: 'public, max-age=31536000',
    }));

    const url = `https://${this.bucketName}.s3.${config.aws.region}.amazonaws.com/${key}`;

    return {
      url,
      fileName,
      mimeType: file.mimetype,
      size: file.size,
    };
  }

  async deleteFile(key: string): Promise<void> {
    await this.s3.send(new DeleteObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    }));
  }

  async fileExists(key: string): Promise<boolean> {
    try {
      await this.s3.send(new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }));
      return true;
    } catch {
      return false;
    }
  }
}

export default new StorageService();
