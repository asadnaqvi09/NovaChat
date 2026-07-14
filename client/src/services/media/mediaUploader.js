export function uploadToCloudinary(localFile, upload, { onProgress } = {}) {
  return new Promise((resolve, reject) => {
    try {
      const form = new FormData();
      form.append('file', {
        uri: localFile.uri,
        type: localFile.mimeType || 'application/octet-stream',
        name: localFile.fileName || 'upload.bin',
      });
      form.append('api_key', upload.apiKey);
      form.append('timestamp', String(upload.timestamp));
      form.append('signature', upload.signature);
      form.append('public_id', upload.publicId);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', upload.uploadUrl);
      xhr.onload = () => {
        try {
          const json = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300 && json.secure_url) {
            resolve({
              publicId: json.public_id,
              secureUrl: json.secure_url,
              bytes: json.bytes || null,
              width: json.width || null,
              height: json.height || null,
              duration: json.duration || null,
              format: json.format || null,
              resourceType: json.resource_type || upload.resourceType,
            });
            return;
          }
          const error = new Error(json.error?.message || 'Cloudinary upload failed');
          error.code = 'CLOUDINARY_UPLOAD_FAILED';
          reject(error);
        } catch (error) {
          reject(error);
        }
      };
      xhr.onerror = () => {
        const error = new Error('Network error while uploading media');
        error.code = 'UPLOAD_NETWORK_ERROR';
        reject(error);
      };
      if (xhr.upload && typeof onProgress === 'function') {
        xhr.upload.onprogress = (event) => {
          if (!event.lengthComputable) return;
          const progress = Math.max(0, Math.min(1, event.loaded / event.total));
          onProgress(progress);
        };
      }
      xhr.send(form);
    } catch (error) {
      reject(error);
    }
  });
}

export default {
  uploadToCloudinary,
};
