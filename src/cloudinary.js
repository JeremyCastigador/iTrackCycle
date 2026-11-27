const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET

export async function uploadImageToCloudinary(file) {
  if (!cloudName || !uploadPreset) {
    throw new Error('Missing Cloudinary cloud name or upload preset')
  }
  if (!(file instanceof File) || !file.type.startsWith('image/')) {
    throw new Error('Choose a valid image file.')
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Images must be 5 MB or smaller.')
  }

  const formData = new FormData()
  formData.append('file', file)
  formData.append('upload_preset', uploadPreset)

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    {
      method: 'POST',
      body: formData,
    },
  )
  const result = await response.json()

  if (!response.ok) {
    if (/unknown api key/i.test(result.error?.message ?? '')) {
      throw new Error(
        'Cloudinary rejected this upload configuration. Verify VITE_CLOUDINARY_CLOUD_NAME is the exact Cloud name and VITE_CLOUDINARY_UPLOAD_PRESET is the name of an existing unsigned upload preset. Restart the dev server after changing environment variables.',
      )
    }
    throw new Error(
      result.error?.message ?? `Cloudinary upload failed (${response.status})`,
    )
  }

  return result
}
