import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { AppError } from "./core";

// S3-compatible storage when S3_BUCKET is set, otherwise a local folder.
const s3 = () => new S3Client({ region: process.env.S3_REGION || "ap-south-1", endpoint: process.env.S3_ENDPOINT || undefined, forcePathStyle: !!process.env.S3_ENDPOINT });
const dir = () => path.resolve(process.env.UPLOAD_DIR || "uploads");
const NAME = /^(public|private)-[a-f0-9]{32}\.(jpg|png|webp)$/;

export async function saveImage(file: File, visibility: "public" | "private") {
  if (file.size > 5 * 1024 * 1024) throw new AppError("Images must be under 5 MB.");
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? "jpg"
    : buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) ? "png"
    : buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP" ? "webp" : null;
  if (!ext) throw new AppError("Please upload a JPG, PNG or WebP image.");
  const name = `${visibility}-${crypto.randomBytes(16).toString("hex")}.${ext}`;
  if (process.env.S3_BUCKET) await s3().send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: name, Body: buf }));
  else { await fs.mkdir(dir(), { recursive: true }); await fs.writeFile(path.join(dir(), name), buf); }
  return name;
}

export async function readImage(name: string) {
  if (!NAME.test(name)) return null;
  try {
    if (process.env.S3_BUCKET) {
      const o = await s3().send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: name }));
      return Buffer.from(await o.Body!.transformToByteArray());
    }
    return await fs.readFile(path.join(dir(), name));
  } catch { return null; }
}
