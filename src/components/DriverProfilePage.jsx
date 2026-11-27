import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ref, update } from 'firebase/database'
import { uploadImageToCloudinary } from '../cloudinary.js'
import { realtimeDatabase } from '../firebase.js'
import { translate, useLanguage } from '../LanguageContext.jsx'
import FeedbackBanner from './FeedbackBanner.jsx'
import { withDriverNotification } from '../services/driverNotifications.js'

export default function DriverProfilePage({ uid, user, profile, vehicles = [], isVehiclesLoading = false, vehiclesError = '', isLoading, loadError }) {
  const { language } = useLanguage()
  const fileInputRef = useRef(null)
  const cropAreaRef = useRef(null)
  const cropImageRef = useRef(null)
  const dragRef = useRef(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const previewRef = useRef('')
  const [cropSourceUrl, setCropSourceUrl] = useState('')
  const cropSourceRef = useRef('')
  const [cropMetrics, setCropMetrics] = useState(null)
  const [cropZoom, setCropZoom] = useState(1)
  const [cropPan, setCropPan] = useState({ x: 0, y: 0 })
  const [isCropping, setIsCropping] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [profileFeedback, setProfileFeedback] = useState(null)
  const [formDraft, setFormDraft] = useState(null)
  const formValues = formDraft ?? getProfileValues(profile, user)
  const imageUrl = previewUrl || profile.profileImage || user.photoURL || ''
  const displayName =
    `${profile.firstName || ''} ${profile.lastName || ''}`.trim() ||
    user.displayName ||
    'Driver'

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
      if (cropSourceRef.current) URL.revokeObjectURL(cropSourceRef.current)
    }
  }, [])

  function handleFieldChange(event) {
    const { name, value } = event.target
    if (name.startsWith('location.')) {
      const locationField = name.slice('location.'.length)
      setFormDraft((current) => ({
        ...(current ?? getProfileValues(profile, user)),
        location: {
          ...(current ?? getProfileValues(profile, user)).location,
          [locationField]: value,
        },
      }))
    } else {
      setFormDraft((current) => ({
        ...(current ?? getProfileValues(profile, user)),
        [name]: value,
      }))
    }
  }

  async function handleProfileSave(event) {
    event.preventDefault()
    setProfileFeedback(null)
    setIsSaving(true)
    const firstName = formValues.firstName.trim()
    const lastName = formValues.lastName.trim()
    try {
      await update(
        ref(realtimeDatabase),
        withDriverNotification(
          {
            [`drivers/${uid}/firstName`]: firstName,
            [`drivers/${uid}/lastName`]: lastName,
            [`drivers/${uid}/phoneNumber`]: formValues.phoneNumber.trim(),
            [`drivers/${uid}/birthday`]: formValues.birthday,
            [`drivers/${uid}/todaId`]: formValues.todaId.trim(),
            [`drivers/${uid}/location`]: {
              barangay: formValues.location.barangay.trim(),
              city: formValues.location.city.trim(),
              province: formValues.location.province.trim(),
            },
            [`drivers/${uid}/updatedAt`]: Date.now(),
          },
          uid,
          {
            title: 'Driver information updated',
            message: 'Your driver profile information was updated.',
          },
        ),
      )
      setProfileFeedback({
        type: 'success',
        message: 'Your driver information was saved successfully.',
      })
    } catch (error) {
      console.error('Driver profile update failed:', error)
      setProfileFeedback({
        type: 'error',
        message: error.message || 'Unable to save your driver information. Please try again.',
      })
    } finally {
      setIsSaving(false)
    }
  }

  function updatePreview(file) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = file ? URL.createObjectURL(file) : ''
    setPreviewUrl(previewRef.current)
  }

  function closeCropper() {
    if (cropSourceRef.current) URL.revokeObjectURL(cropSourceRef.current)
    cropSourceRef.current = ''
    setCropSourceUrl('')
    setCropMetrics(null)
    setCropZoom(1)
    setCropPan({ x: 0, y: 0 })
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    setErrorMessage('')
    setSuccessMessage('')
    if (!file) {
      updatePreview(null)
      setSelectedFile(null)
      return
    }
    if (!file.type.startsWith('image/')) {
      updatePreview(null)
      setSelectedFile(null)
      event.target.value = ''
      setErrorMessage('Choose an image file such as JPG, PNG, or WebP.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage('Profile images must be 5 MB or smaller.')
      return
    }
    closeCropper()
    cropSourceRef.current = URL.createObjectURL(file)
    setCropSourceUrl(cropSourceRef.current)
    setCropMetrics(null)
    setCropZoom(1)
    setCropPan({ x: 0, y: 0 })
  }

  function handleCropImageLoad(event) {
    const image = event.currentTarget
    const boxSize = cropAreaRef.current?.clientWidth
    if (!boxSize || !image.naturalWidth || !image.naturalHeight) {
      setErrorMessage('Unable to prepare this image for cropping. Choose another image.')
      return
    }
    setCropMetrics({
      boxSize,
      naturalWidth: image.naturalWidth,
      naturalHeight: image.naturalHeight,
      baseScale: Math.max(boxSize / image.naturalWidth, boxSize / image.naturalHeight),
    })
    setCropZoom(1)
    setCropPan({ x: 0, y: 0 })
  }

  function clampCropPan(pan, zoom = cropZoom, metrics = cropMetrics) {
    if (!metrics) return pan
    const width = metrics.naturalWidth * metrics.baseScale * zoom
    const height = metrics.naturalHeight * metrics.baseScale * zoom
    return {
      x: Math.max(-(width - metrics.boxSize) / 2, Math.min((width - metrics.boxSize) / 2, pan.x)),
      y: Math.max(-(height - metrics.boxSize) / 2, Math.min((height - metrics.boxSize) / 2, pan.y)),
    }
  }

  function handleCropPointerDown(event) {
    if (!cropMetrics) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      pan: cropPan,
    }
  }

  function handleCropPointerMove(event) {
    if (!dragRef.current) return
    setCropPan(clampCropPan({
      x: dragRef.current.pan.x + event.clientX - dragRef.current.pointerX,
      y: dragRef.current.pan.y + event.clientY - dragRef.current.pointerY,
    }))
  }

  function handleCropPointerUp() {
    dragRef.current = null
  }

  function handleCropZoomChange(event) {
    const zoom = Number(event.target.value)
    setCropZoom(zoom)
    setCropPan((pan) => clampCropPan(pan, zoom))
  }

  function createCroppedFile() {
    const image = cropImageRef.current
    if (!image || !cropMetrics) {
      throw new Error('The image is still loading. Please wait and try again.')
    }

    const scale = cropMetrics.baseScale * cropZoom
    const imageWidth = cropMetrics.naturalWidth * scale
    const imageHeight = cropMetrics.naturalHeight * scale
    const left = (cropMetrics.boxSize - imageWidth) / 2 + cropPan.x
    const top = (cropMetrics.boxSize - imageHeight) / 2 + cropPan.y
    const sourceSize = cropMetrics.boxSize / scale
    const sourceX = Math.max(0, Math.min(cropMetrics.naturalWidth - sourceSize, -left / scale))
    const sourceY = Math.max(0, Math.min(cropMetrics.naturalHeight - sourceSize, -top / scale))
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Your browser could not prepare the cropped image.')
    context.drawImage(
      image,
      sourceX,
      sourceY,
      sourceSize,
      sourceSize,
      0,
      0,
      canvas.width,
      canvas.height,
    )

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('Unable to create the cropped image. Please try another photo.'))
          return
        }
        resolve(new File([blob], 'profile-photo.jpg', { type: 'image/jpeg' }))
      }, 'image/jpeg', 0.9)
    })
  }

  async function handleCropConfirm() {
    setIsCropping(true)
    setErrorMessage('')
    try {
      const file = await createCroppedFile()
      closeCropper()
      updatePreview(file)
      setSelectedFile(file)
      await uploadProfileImage(file)
    } catch (error) {
      console.error('Profile image crop failed:', error)
      setErrorMessage(error.message || 'Unable to crop this image. Please try again.')
    } finally {
      setIsCropping(false)
    }
  }

  async function uploadProfileImage(file) {
    setIsUploading(true)
    setErrorMessage('')
    setSuccessMessage('')
    try {
      const uploadedImage = await uploadImageToCloudinary(file)
      await update(
        ref(realtimeDatabase),
        withDriverNotification(
          {
            [`drivers/${uid}/profileImage`]: uploadedImage.secure_url,
            [`drivers/${uid}/cloudinaryPublicId`]: uploadedImage.public_id,
            [`drivers/${uid}/updatedAt`]: Date.now(),
          },
          uid,
          {
            title: 'Profile photo updated',
            message: 'Your account profile photo was updated.',
          },
        ),
      )
      updatePreview(null)
      setSelectedFile(null)
      setSuccessMessage('Your profile image was updated.')
    } catch (error) {
      console.error('Profile image update failed:', error)
      setErrorMessage(error.message || 'Unable to update your profile image. Please try again.')
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <section className="profile-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{translate('ACCOUNT', language)}</p>
          <h1>{translate('My profile', language)}</h1>
          <p className="page-subtitle">{translate('Manage your photo shown with your driver account.', language)}</p>
        </div>
      </div>

      {loadError && <FeedbackBanner type="error">{translate(loadError, language)}</FeedbackBanner>}

      <article className="content-card profile-vehicles-card">
        <div className="profile-card-heading">
          <div>
            <h2>{translate('My vehicles and verification', language)}</h2>
            <p>{translate('Review the submitted number photos and admin verification status for each vehicle.', language)}</p>
          </div>
        </div>
        {vehiclesError ? (
          <FeedbackBanner type="error">{translate(vehiclesError, language)}</FeedbackBanner>
        ) : isVehiclesLoading ? (
          <p className="record-table-state">{translate('Loading your vehicles…', language)}</p>
        ) : vehicles.length ? (
          <div className="profile-vehicle-list">
            {vehicles.map((vehicle) => {
              const status = vehicle.verificationStatus || 'pending'
              return (
                <article className="profile-vehicle-card" key={vehicle.id}>
                  <div className="profile-vehicle-heading">
                    <div>
                      <h3>{[vehicle.vehicleType || 'Tricycle', vehicle.brand, vehicle.model].filter(Boolean).join(' ')}</h3>
                      <p>{translate('Plate number', language)}: {vehicle.plateNumber || '—'} · {translate('Body number', language)}: {vehicle.bodyNumber || '—'}</p>
                    </div>
                    <span className={`vehicle-verification-badge is-${status}`}>
                      {status === 'verified' ? '✓ ' : ''}
                      {translate(status === 'verified' ? 'Verified' : status === 'rejected' ? 'Rejected' : 'Pending review', language)}
                    </span>
                  </div>
                  <div className="profile-vehicle-proofs">
                    {[
                      { label: 'Plate number proof', url: vehicle.plateProofUrl },
                      { label: 'Body number proof', url: vehicle.bodyNumberProofUrl },
                    ].map((proof) => (
                      <div className="profile-vehicle-proof" key={proof.label}>
                        <strong>{translate(proof.label, language)}</strong>
                        {proof.url ? (
                          <a href={proof.url} target="_blank" rel="noreferrer">
                            <img src={proof.url} alt={`${translate(proof.label, language)} ${translate('photo', language)}`} />
                          </a>
                        ) : (
                          <span>{translate('No proof photo uploaded.', language)}</span>
                        )}
                      </div>
                    ))}
                  </div>
                  {status === 'rejected' && vehicle.verificationNote && (
                    <p className="vehicle-rejection-note"><strong>{translate('Admin note', language)}:</strong> {vehicle.verificationNote}</p>
                  )}
                  {status === 'pending' && (
                    <p className="profile-vehicle-status-note">{translate('Your vehicle proof is waiting for admin review.', language)}</p>
                  )}
                </article>
              )
            })}
          </div>
        ) : (
          <p className="record-table-state">{translate('Add a vehicle to submit its number proof photos for verification.', language)}</p>
        )}
      </article>

      <div className="profile-layout-grid">
      <article className="content-card profile-card">
        <div className="profile-card-heading">
          <div>
            <h2>{translate('Profile', language)}</h2>
            <p>{translate('Use a clear photo so your account is easy to recognize.', language)}</p>
          </div>
        </div>

        <div className="profile-photo-layout">
          <div className="profile-photo-preview" aria-label={translate('Profile preview', language)}>
            {imageUrl ? (
              <img src={imageUrl} alt={`${displayName}'s profile`} />
            ) : (
              <span aria-hidden="true">
                {displayName.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div className="profile-photo-copy">
            <strong>{displayName}</strong>
            <span>{user.email}</span>
          </div>
        </div>

        <div className="profile-upload-form">
          <input
            ref={fileInputRef}
            className="profile-file-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-hidden="true"
            tabIndex={-1}
            onChange={handleFileChange}
          />
          <button
            className="profile-upload-button"
            type="button"
            aria-describedby="profile-image-help profile-image-status"
            aria-busy={isUploading}
            disabled={isLoading || isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploading ? translate('Uploading image…', language) : translate('Upload profile image', language)}
          </button>
          <span id="profile-image-help" className="profile-photo-guidance">
            {translate('Choose a JPG, PNG, or WebP image up to 5 MB, then crop it before uploading.', language)}
          </span>
          <span
            id="profile-image-status"
            className="profile-selected-file"
            aria-live="polite"
          >
            {isUploading && selectedFile ? `Uploading ${selectedFile.name}…` : ''}
          </span>
          {errorMessage && <FeedbackBanner type="error">{translate(errorMessage, language)}</FeedbackBanner>}
          {successMessage && <FeedbackBanner>{translate(successMessage, language)}</FeedbackBanner>}
        </div>
      </article>

      {cropSourceUrl && createPortal((
        <div
          className="record-modal-backdrop profile-crop-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isCropping) closeCropper()
          }}
        >
          <section
            className="record-modal profile-crop-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-crop-title"
          >
            <h2 id="profile-crop-title">{translate('Crop profile photo', language)}</h2>
            <p className="record-modal-description">
              {translate('Drag the photo to position it, then use the slider to zoom.', language)}
            </p>
            <div
              ref={cropAreaRef}
              className="profile-crop-area"
              onPointerDown={handleCropPointerDown}
              onPointerMove={handleCropPointerMove}
              onPointerUp={handleCropPointerUp}
              onPointerCancel={handleCropPointerUp}
              onLostPointerCapture={handleCropPointerUp}
            >
              <img
                ref={cropImageRef}
                className="profile-crop-image"
                src={cropSourceUrl}
                alt={translate('Selected photo to crop', language)}
                draggable="false"
                onLoad={handleCropImageLoad}
                onError={() => setErrorMessage(translate('Unable to open this image. Choose a different photo.', language))}
                style={cropMetrics ? {
                  width: cropMetrics.naturalWidth * cropMetrics.baseScale * cropZoom,
                  height: cropMetrics.naturalHeight * cropMetrics.baseScale * cropZoom,
                  left: (cropMetrics.boxSize - cropMetrics.naturalWidth * cropMetrics.baseScale * cropZoom) / 2 + cropPan.x,
                  top: (cropMetrics.boxSize - cropMetrics.naturalHeight * cropMetrics.baseScale * cropZoom) / 2 + cropPan.y,
                } : undefined}
              />
              <span className="profile-crop-window" aria-hidden="true" />
            </div>
            {!cropMetrics && !errorMessage && (
              <p className="profile-crop-loading" role="status">{translate('Preparing image…', language)}</p>
            )}
            {errorMessage && <FeedbackBanner type="error">{translate(errorMessage, language)}</FeedbackBanner>}
            <label className="profile-crop-zoom">
              {translate('Zoom', language)}
              <input
                type="range"
                min="1"
                max="3"
                step="0.01"
                value={cropZoom}
                onChange={handleCropZoomChange}
                disabled={!cropMetrics || isCropping}
              />
            </label>
            <div className="record-form-actions profile-crop-actions">
              <button
                className="record-cancel-button"
                type="button"
                disabled={isCropping}
                onClick={closeCropper}
              >
                {translate('Cancel', language)}
              </button>
              <button
                className="record-save-button"
                type="button"
                disabled={!cropMetrics || isCropping}
                onClick={handleCropConfirm}
              >
                {translate(isCropping ? 'Cropping and uploading…' : 'Crop and upload', language)}
              </button>
            </div>
          </section>
        </div>
      ), document.body)}

      <article className="content-card profile-card profile-information-card">
        <div className="profile-card-heading">
          <div>
            <h2>{translate('Driver information', language)}</h2>
            <p>{translate('Complete your profile details. Your registered email cannot be changed here.', language)}</p>
          </div>
        </div>
        <form className="profile-information-form" onSubmit={handleProfileSave}>
          <label className="profile-information-field">
            {translate('First name', language)}
            <input
              autoComplete="given-name"
              name="firstName"
              value={formValues.firstName}
              placeholder={translate('e.g. Juan', language)}
              onChange={handleFieldChange}
              required
              disabled={isLoading || isSaving}
            />
          </label>
          <label className="profile-information-field">
            {translate('Last name', language)}
            <input
              autoComplete="family-name"
              name="lastName"
              value={formValues.lastName}
              placeholder={translate('e.g. Dela Cruz', language)}
              onChange={handleFieldChange}
              required
              disabled={isLoading || isSaving}
            />
          </label>
          <label className="profile-information-field">
            {translate('Registered email', language)}
            <input type="email" value={user.email || ''} readOnly aria-readonly="true" />
          </label>
          <label className="profile-information-field">
            {translate('Phone number', language)}
            <input
              autoComplete="tel"
              name="phoneNumber"
              type="tel"
              value={formValues.phoneNumber}
              placeholder={translate('e.g. 0917 123 4567', language)}
              onChange={handleFieldChange}
              disabled={isLoading || isSaving}
            />
          </label>
          <label className="profile-information-field">
            {translate('Birthday', language)}
            <input
              autoComplete="bday"
              name="birthday"
              type="date"
              value={formValues.birthday}
              onChange={handleFieldChange}
              disabled={isLoading || isSaving}
            />
          </label>
          <label className="profile-information-field">
            {translate('TODA ID', language)}
            <input
              name="todaId"
              value={formValues.todaId}
              placeholder={translate('e.g. TODA-00123', language)}
              onChange={handleFieldChange}
              disabled={isLoading || isSaving}
            />
          </label>
          <label className="profile-information-field">
            {translate('Barangay', language)}
            <input
              autoComplete="address-level3"
              name="location.barangay"
              value={formValues.location.barangay}
              placeholder={translate('e.g. San Isidro', language)}
              onChange={handleFieldChange}
              disabled={isLoading || isSaving}
            />
          </label>
          <label className="profile-information-field">
            {translate('City or municipality', language)}
            <input
              autoComplete="address-level2"
              name="location.city"
              value={formValues.location.city}
              placeholder={translate('e.g. Quezon City', language)}
              onChange={handleFieldChange}
              disabled={isLoading || isSaving}
            />
          </label>
          <label className="profile-information-field profile-information-wide">
            {translate('Province', language)}
            <input
              autoComplete="address-level1"
              name="location.province"
              value={formValues.location.province}
              placeholder={translate('e.g. Metro Manila', language)}
              onChange={handleFieldChange}
              disabled={isLoading || isSaving}
            />
          </label>
          <div className="profile-information-actions">
            <button
              className="record-save-button"
              type="submit"
              disabled={isLoading || isSaving}
            >
              {translate(isSaving ? 'Saving…' : 'Save information', language)}
            </button>
          </div>
        </form>
        {profileFeedback && (
          <FeedbackBanner
            type={profileFeedback.type}
            className="profile-save-feedback"
          >
            {translate(profileFeedback.message, language)}
          </FeedbackBanner>
        )}
      </article>
      </div>
    </section>
  )
}

function getProfileValues(profile, user) {
  const location = profile.location && typeof profile.location === 'object'
    ? profile.location
    : {}
  const nameParts = (user.displayName || '').trim().split(/\s+/)
  return {
    firstName: profile.firstName || nameParts[0] || '',
    lastName: profile.lastName || nameParts.slice(1).join(' '),
    phoneNumber: profile.phoneNumber ?? user.phoneNumber ?? '',
    birthday: profile.birthday ?? '',
    todaId: profile.todaId ?? '',
    location: {
      barangay: location.barangay ?? '',
      city: location.city ?? '',
      province: location.province ?? '',
    },
  }
}
