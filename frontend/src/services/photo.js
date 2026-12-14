// Store only the re-encoded pixels. The original file and metadata stay local.
export async function preparePhoto(file, maxBytes) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP photo.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const longest = Math.max(bitmap.width, bitmap.height);
    for (let size = Math.min(longest, 1280); size >= Math.min(longest, 120); size = Math.floor(size * 0.75)) {
      canvas.width = Math.max(1, Math.round(bitmap.width * size / longest));
      canvas.height = Math.max(1, Math.round(bitmap.height * size / longest));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.88, 0.72, 0.55]) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (blob && blob.size <= maxBytes) {
          return new Uint8Array(await blob.arrayBuffer());
        }
      }
    }
    throw new Error('Crop the photo to show the important detail and try again.');
  } finally {
    bitmap.close();
  }
}

// GenLayer RPC serializes nested bytes as 0x-prefixed hex.
export function photoBytes(image) {
  if (image instanceof Uint8Array) return image;
  if (typeof image !== 'string' || !/^0x(?:[0-9a-f]{2})+$/i.test(image)) {
    throw new Error('Photo data is invalid.');
  }
  return Uint8Array.from(image.slice(2).match(/../g), pair => parseInt(pair, 16));
}

// Only for the preview. Transactions carry the original byte array.
export function photoPreview(bytes, format = 'jpeg') {
  return 'data:image/' + format + ';base64,' + btoa(String.fromCharCode(...bytes));
}
