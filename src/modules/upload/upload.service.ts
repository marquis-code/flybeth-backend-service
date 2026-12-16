// src/modules/upload/upload.service.ts
import { Injectable, BadRequestException, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { S3Client, DeleteObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { ConfigService } from "@nestjs/config";
import { createHash, randomBytes } from "crypto";
import { mkdirSync, writeFileSync } from "fs";
import { extname, join } from "path";
import { UploadedAsset, UploadedAssetDocument } from "./uploaded-asset.schema";

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly region: string;

  constructor(
    private configService: ConfigService,
    @InjectModel(UploadedAsset.name)
    private readonly assetModel: Model<UploadedAssetDocument>,
  ) {
    this.region = this.configService.get<string>("AWS_REGION", "us-east-2");
    this.bucketName = this.configService.get<string>("AWS_S3_BUCKET_NAME", "flybeth");
    
    const accessKeyId = this.configService.get<string>("AWS_ACCESS_KEY_ID");
    const secretAccessKey = this.configService.get<string>("AWS_SECRET_ACCESS_KEY");

    if (!accessKeyId || !secretAccessKey) {
      this.logger.error("AWS credentials are missing. S3 uploads will fail.");
    }

    this.s3Client = new S3Client({
      region: this.region,
      credentials: {
        accessKeyId: accessKeyId || "",
        secretAccessKey: secretAccessKey || "",
      },
    });
  }

  async uploadImage(
    file: Express.Multer.File,
    folder: string = "general",
    metadata?: { label?: string; category?: string },
  ): Promise<{ url: string; publicId: string }> {
    if (!file) throw new BadRequestException("No file provided");

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/webp",
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!allowedTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        "Invalid file type. Allowed: JPEG, PNG, GIF, WebP, PDF, DOC, DOCX",
      );
    }

    if (file.size > 25 * 1024 * 1024) {
      throw new BadRequestException("File size exceeds 25MB limit");
    }

    try {
      return await this.uploadToS3(file, folder, metadata);
    } catch (s3Error: any) {
      this.logger.error(`S3 upload failed: ${s3Error?.message || s3Error}`);
    }

    try {
      return await this.uploadToCloudinary(file, folder);
    } catch (cloudinaryError: any) {
      this.logger.error(`Cloudinary upload failed: ${cloudinaryError?.message || cloudinaryError}`);
    }

    try {
      return await this.saveToDatabase(file, folder);
    } catch (dbError: any) {
      this.logger.error(`Database asset store failed: ${dbError?.message || dbError}`);
    }

    // Last resort so the feature keeps working (e.g. local development).
    return this.saveLocally(file, folder);
  }

  async uploadDocument(
    file: Express.Multer.File,
    folder: string = "documents",
    metadata?: { label?: string; category?: string },
  ): Promise<{ url: string; publicId: string }> {
    if (!file) throw new BadRequestException("No file provided");

    const allowedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/webp",
    ];
    if (!allowedTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        "Invalid file type. Allowed: PDF, DOC, DOCX, JPEG, PNG, GIF, WebP",
      );
    }

    if (file.size > 25 * 1024 * 1024) {
      throw new BadRequestException("File size exceeds 25MB limit");
    }

    try {
      return await this.uploadToS3(file, folder, metadata);
    } catch (s3Error: any) {
      this.logger.error(`S3 upload failed: ${s3Error?.message || s3Error}`);
    }

    try {
      return await this.uploadToCloudinary(file, folder);
    } catch (cloudinaryError: any) {
      this.logger.error(`Cloudinary upload failed: ${cloudinaryError?.message || cloudinaryError}`);
    }

    try {
      return await this.saveToDatabase(file, folder);
    } catch (dbError: any) {
      this.logger.error(`Database asset store failed: ${dbError?.message || dbError}`);
    }

    // Last resort so the feature keeps working (e.g. local development).
    return this.saveLocally(file, folder);
  }

  /**
   * Absolute base for asset URLs. Defaults to the production API host so a
   * missing env var can never produce localhost image links in production.
   */
  private cloudinaryAuth(): { cloud: string; header: string } | null {
    const cloud = this.configService.get<string>("CLOUDINARY_CLOUD_NAME");
    const key = this.configService.get<string>("CLOUDINARY_API_KEY");
    const secret = this.configService.get<string>("CLOUDINARY_API_SECRET");
    if (!cloud || !key || !secret) return null;
    return { cloud, header: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` };
  }

  /** Lists files uploaded to Cloudinary under our flybeth/ folder. */
  private async listCloudinary(folder?: string): Promise<any[]> {
    const auth = this.cloudinaryAuth();
    if (!auth) return [];
    const prefix = folder ? `flybeth/${folder}/` : "flybeth/";
    const out: any[] = [];
    for (const resourceType of ["image", "video", "raw"]) {
      try {
        const res = await fetch(
          `https://api.cloudinary.com/v1_1/${auth.cloud}/resources/${resourceType}?prefix=${encodeURIComponent(prefix)}&max_results=100&type=upload`,
          { headers: { Authorization: auth.header } },
        );
        if (!res.ok) continue;
        const json: any = await res.json();
        for (const r of json?.resources || []) {
          out.push({
            publicId: r.public_id,
            url: r.secure_url || r.url,
            size: r.bytes,
            createdAt: new Date(r.created_at),
            filename: `${String(r.public_id).split("/").pop()}${r.format ? "." + r.format : ""}`,
            folder: (String(r.public_id).split("/").slice(1, -1).join("/")) || "general",
          });
        }
      } catch (e: any) {
        this.logger.warn(`Cloudinary list (${resourceType}) failed: ${e?.message}`);
      }
    }
    return out;
  }

  private publicBase(): string {
    const configured = this.configService.get<string>("PUBLIC_BASE_URL");
    if (configured) return String(configured).replace(/\/+$/, "");
    const env = this.configService.get<string>("NODE_ENV", "development");
    if (env === "production") return "https://api.flybeth.com";
    return `http://localhost:${this.configService.get<string>("PORT") || 3000}`;
  }

  /**
   * Signed Cloudinary upload. Uses the platform's existing Cloudinary account
   * when the S3 bucket is unavailable (expired key, region issue, etc.).
   */
  private async uploadToCloudinary(
    file: Express.Multer.File,
    folder: string,
  ): Promise<{ url: string; publicId: string }> {
    const cloudName = this.configService.get<string>("CLOUDINARY_CLOUD_NAME");
    const apiKey = this.configService.get<string>("CLOUDINARY_API_KEY");
    const apiSecret = this.configService.get<string>("CLOUDINARY_API_SECRET");
    if (!cloudName || !apiKey || !apiSecret) {
      throw new Error("Cloudinary is not configured");
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const cloudFolder = `flybeth/${folder}`;
    const signature = createHash("sha1")
      .update(`folder=${cloudFolder}&timestamp=${timestamp}${apiSecret}`)
      .digest("hex");

    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), file.originalname || "upload");
    form.append("api_key", apiKey);
    form.append("timestamp", String(timestamp));
    form.append("folder", cloudFolder);
    form.append("signature", signature);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      { method: "POST", body: form },
    );
    const payload: any = await response.json();
    if (!response.ok || !payload?.secure_url) {
      throw new Error(payload?.error?.message || `HTTP ${response.status}`);
    }
    return { url: payload.secure_url, publicId: payload.public_id };
  }

  /**
   * Durable fallback: the file lives in MongoDB and is served from
   * GET /upload/assets/:id. Survives redeploys without object storage.
   */
  private async saveToDatabase(
    file: Express.Multer.File,
    folder: string,
  ): Promise<{ url: string; publicId: string }> {
    const asset = await this.assetModel.create({
      filename: file.originalname || "upload",
      mimeType: file.mimetype,
      size: file.size,
      folder,
      data: file.buffer,
    });

    const base = this.publicBase();
    const prefix = this.configService.get<string>("API_PREFIX", "api/v1");
    const id = String(asset._id);

    return { url: `${base}/${prefix}/upload/assets/${id}`, publicId: `asset/${id}` };
  }

  /** Serves a stored asset, or null when it does not exist. */
  async getAsset(id: string) {
    if (!id || !/^[a-f0-9]{24}$/i.test(id)) return null;
    return this.assetModel.findById(id).lean().exec();
  }

  /** Writes to ./uploads and serves it from /uploads (see main.ts). */
  private saveLocally(
    file: Express.Multer.File,
    folder: string,
  ): { url: string; publicId: string } {
    const directory = join(process.cwd(), "uploads", folder);
    mkdirSync(directory, { recursive: true });
    const filename = `${Date.now()}-${randomBytes(4).toString("hex")}${extname(file.originalname || "").toLowerCase() || ".jpg"}`;
    writeFileSync(join(directory, filename), file.buffer);

    return { url: `${this.publicBase()}/uploads/${folder}/${filename}`, publicId: `local/${folder}/${filename}` };
  }

  private async uploadToS3(
    file: Express.Multer.File,
    folder: string,
    metadata?: { label?: string; category?: string },
  ): Promise<{ url: string; publicId: string }> {
    const filename = `${Date.now()}-${file.originalname.replace(/\s+/g, "-")}`;
    const key = `flight-booking/${folder}/${filename}`;

    const s3Metadata: Record<string, string> = {};
    if (metadata?.label) s3Metadata.label = metadata.label;
    if (metadata?.category) s3Metadata.category = metadata.category;

    try {
      const upload = new Upload({
        client: this.s3Client,
        params: {
          Bucket: this.bucketName,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
          Metadata: s3Metadata,
        },
      });

      await upload.done();

      // Construct the URL. If the bucket is not public, you'd need signed URLs.
      // Assuming public bucket based on Cloudinary replacement.
      const url = `https://${this.bucketName}.s3.${this.region}.amazonaws.com/${key}`;

      return {
        url,
        publicId: key,
      };
    } catch (error: any) {
      this.logger.error(`S3 Upload failed: ${error.message}`);
      throw new BadRequestException("File upload failed");
    }
  }

  async deleteFile(publicId: string): Promise<void> {
    // Files stored in the MongoDB fallback are addressed as asset/<id>.
    const assetId = String(publicId || "").startsWith("asset/")
      ? String(publicId).slice(6)
      : /^[a-f0-9]{24}$/i.test(String(publicId || ""))
        ? String(publicId)
        : null;
    if (assetId) {
      const removed = await this.assetModel.findByIdAndDelete(assetId).exec();
      if (!removed) throw new BadRequestException("File not found");
      this.logger.log(`Asset deleted from database: ${assetId}`);
      return;
    }

    // Files uploaded through Cloudinary are destroyed with a signed request.
    if (String(publicId).startsWith("flybeth/")) {
      const cloud = this.configService.get<string>("CLOUDINARY_CLOUD_NAME");
      const key = this.configService.get<string>("CLOUDINARY_API_KEY");
      const secret = this.configService.get<string>("CLOUDINARY_API_SECRET");
      if (cloud && key && secret) {
        const timestamp = Math.floor(Date.now() / 1000);
        const signature = createHash("sha1")
          .update(`public_id=${publicId}&timestamp=${timestamp}${secret}`)
          .digest("hex");
        const body = new URLSearchParams({
          public_id: String(publicId),
          api_key: key,
          timestamp: String(timestamp),
          signature,
        });
        for (const resourceType of ["image", "video", "raw"]) {
          try {
            const res = await fetch(
              `https://api.cloudinary.com/v1_1/${cloud}/${resourceType}/destroy`,
              { method: "POST", body },
            );
            const json: any = await res.json().catch(() => ({}));
            if (json?.result === "ok") {
              this.logger.log(`File deleted from Cloudinary (${resourceType}): ${publicId}`);
              return;
            }
            if (json?.result === "error" || res.status === 401) {
              this.logger.warn(`Cloudinary destroy failed (${resourceType}): ${json?.error?.message || res.status}`);
            }
          } catch (e: any) {
            this.logger.warn(`Cloudinary destroy error: ${e?.message}`);
          }
        }
      }
    }

    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: publicId,
      });
      await this.s3Client.send(command);
      this.logger.log(`File deleted from S3: ${publicId}`);
    } catch (error: any) {
      this.logger.error(`S3 Delete failed: ${error.message}`);
      throw new BadRequestException("File deletion failed");
    }
  }

  async listFiles(folder?: string): Promise<any[]> {
    try {
      const prefix = folder ? `flight-booking/${folder}/` : "flight-booking/";
      const command = new ListObjectsV2Command({
        Bucket: this.bucketName,
        Prefix: prefix,
      });

      const result = await this.s3Client.send(command);

      if (result.Contents && result.Contents.length) {
        return result.Contents.map((item: any) => ({
          publicId: item.Key,
          url: `https://${this.bucketName}.s3.${this.region}.amazonaws.com/${item.Key}`,
          size: item.Size,
          createdAt: item.LastModified,
        }));
      }
    } catch (error: any) {
      this.logger.warn(`S3 list failed, falling back to stored assets: ${error?.message}`);
    }

    // S3 is unavailable (or empty) — list files from Cloudinary (where
    // production uploads land) and the MongoDB asset store (local fallback).
    const fromCloud = await this.listCloudinary(folder);

    const filter: any = {};
    if (folder) filter.folder = folder;
    const assets = await this.assetModel
      .find(filter)
      .sort({ createdAt: -1 })
      .select("-data")
      .lean()
      .exec();

    const base = this.publicBase();
    const prefix = this.configService.get<string>("API_PREFIX", "api/v1");

    const fromDb = (assets as any[]).map((asset) => ({
      publicId: `asset/${asset._id}`,
      assetId: String(asset._id),
      url: `${base}/${prefix}/upload/assets/${asset._id}`,
      filename: asset.filename,
      folder: asset.folder,
      mimeType: asset.mimeType,
      size: asset.size,
      createdAt: asset.createdAt,
    }));

    return [...fromCloud, ...fromDb].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }
}
