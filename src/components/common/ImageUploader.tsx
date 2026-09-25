import { useRef, useState } from "react";
import Thumb from "./Thumb";
import { CloseIcon } from "@/components/icons/Icon";
import styles from "./ImageUploader.module.css";

type Props = {
  images: ImageUploadValue[];
  onChange: (images: ImageUploadValue[]) => void;
  upload: (file: File) => Promise<ImageUploadValue>;
  max?: number;
};

export type ImageUploadValue = {
  objectKey: string;
  url: string;
};

const ImageUploader = ({ images, onChange, upload, max = 6 }: Props) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handlePick = async (file: File | undefined) => {
    if (!file || uploading) return;
    setUploading(true);
    try {
      const image = await upload(file);
      onChange([...images, image]);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className={styles.uploader}>
      {images.map((image, i) => (
        <div key={image.objectKey + i} className={styles.item}>
          <Thumb src={image.url} alt={`图片${i + 1}`} kind="shop" />
          <button
            type="button"
            className={styles.remove}
            onClick={() => onChange(images.filter((_, idx) => idx !== i))}
            aria-label="移除图片"
          >
            <CloseIcon size={12} />
          </button>
        </div>
      ))}
      {images.length < max ? (
        <button
          type="button"
          className={styles.add}
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? "上传中..." : "+ 上传图片"}
        </button>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={e => void handlePick(e.target.files?.[0])}
      />
    </div>
  );
};

export default ImageUploader;
