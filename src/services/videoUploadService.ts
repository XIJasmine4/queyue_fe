import { apiFetch } from "./apiClient";

type Receipt = { partNumber: number; etag: string };
type UploadedPart = Receipt & { size: number };

type UploadStatus = {
  uploadId: string;
  partSize: number;
  partCount: number;
  completed: boolean;
  parts: UploadedPart[];
};

type UploadOptions = {
  workId: number;
  userId: number;
  file: File;
  fingerprint: string;
  signal: AbortSignal;
  onProgress: (percent: number) => void;
  onCompleting: () => void;
};

const partContentType = "application/octet-stream";

function readReceipts(key: string): Receipt[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(data) ? data.filter(part =>
      Number.isInteger(part?.partNumber) && typeof part?.etag === "string"
    ) : [];
  } catch {
    return [];
  }
}

function storeReceipts(key: string, parts: Receipt[]) {
  try {
    if (parts.length) localStorage.setItem(key, JSON.stringify(parts));
    else localStorage.removeItem(key);
  } catch {
    // 浏览器禁用本地存储时，这次上传仍可继续。
  }
}

function putPart(url: string, bytes: Blob, signal: AbortSignal, onProgress: (size: number) => void) {
  return new Promise<string>((resolve, reject) => {
    signal.throwIfAborted();
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", partContentType);
    const abort = () => request.abort();
    signal.addEventListener("abort", abort, { once: true });
    request.addEventListener("loadend", () => signal.removeEventListener("abort", abort));
    request.upload.onprogress = event => onProgress(event.loaded);
    request.onload = () => {
      if (request.status < 200 || request.status >= 300) {
        reject(new Error(`分片上传失败（HTTP ${request.status}）`));
        return;
      }
      const etag = request.getResponseHeader("ETag");
      if (etag) resolve(etag);
      else reject(new Error("OSS 未返回可读取的 ETag，请检查桶的跨域设置"));
    };
    request.onerror = () => reject(new Error("分片上传中断，请检查网络或 OSS 跨域设置"));
    request.onabort = () => reject(new DOMException("上传已暂停", "AbortError"));
    request.send(bytes);
  });
}

const normalizeETag = (etag: string) => etag.replaceAll('"', "");

export async function uploadWorkVideo({
  workId, userId, file, fingerprint, signal, onProgress, onCompleting
}: UploadOptions) {
  const base = `/works/${workId}/video-uploads`;
  const session = await apiFetch<UploadStatus>(base, {
    method: "POST",
    body: { size: file.size, contentType: "video/mp4", fingerprint },
    signal
  });
  signal.throwIfAborted();
  const path = `${base}/${encodeURIComponent(session.uploadId)}`;
  const key = `queyue:video-upload:${userId}:${workId}:${session.uploadId}`;
  if (session.completed) {
    storeReceipts(key, []);
    onProgress(100);
    return session.uploadId;
  }

  const saved = readReceipts(key);
  const local = new Map(saved.map(part => [part.partNumber, part]));
  const complete = (parts: Receipt[]) => apiFetch<void>(`${path}/complete`, {
    method: "POST",
    body: { parts },
    signal
  });

  // 没有分片但已有完整回执时，上次可能已合并，只差写入作品。
  if (!session.parts.length && local.size === session.partCount) {
    onCompleting();
    try {
      await complete([...local.values()].sort((a, b) => a.partNumber - b.partNumber));
      storeReceipts(key, []);
      onProgress(100);
      return session.uploadId;
    } catch (err) {
      signal.throwIfAborted();
      if (!(err instanceof Error && /分片/.test(err.message))) throw err;
    }
  }

  const uploaded = new Map(session.parts.map(part => [part.partNumber, part]));
  const receipts: Receipt[] = [];
  let confirmedBytes = 0;
  for (let number = 1; number <= session.partCount; number++) {
    signal.throwIfAborted();
    const offset = (number - 1) * session.partSize;
    const part = file.slice(offset, Math.min(offset + session.partSize, file.size));
    const remote = uploaded.get(number);
    const receipt = local.get(number);

    if (remote && receipt && remote.size === part.size && normalizeETag(remote.etag) === normalizeETag(receipt.etag)) {
      receipts.push(receipt);
    } else {
      const addresses = await apiFetch<{ partNumber: number; putUrl: string }[]>(`${path}/parts`, {
        method: "POST",
        body: { partNumbers: [number] },
        signal
      });
      const address = addresses.find(item => item.partNumber === number);
      if (!address) throw new Error("没有拿到当前分片的上传地址");
      const etag = await putPart(address.putUrl, part, signal, loaded => {
        onProgress(Math.min(99, Math.floor((confirmedBytes + loaded) * 100 / file.size)));
      });
      const nextReceipt = { partNumber: number, etag };
      receipts.push(nextReceipt);
      local.set(number, nextReceipt);
      storeReceipts(key, [...local.values()]);
    }

    confirmedBytes += part.size;
    onProgress(Math.min(99, Math.floor(confirmedBytes * 100 / file.size)));
  }

  signal.throwIfAborted();
  onCompleting();
  await complete(receipts);
  storeReceipts(key, []);
  onProgress(100);
  return session.uploadId;
}
