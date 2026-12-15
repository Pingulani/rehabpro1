import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import {
  Building2,
  Camera,
  CheckCircle2,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { PasswordInput } from '../../../components/PasswordInput'
import { createClient } from '../../../utils/supabase/server'
import {
  changePassword,
  requestEmailChange,
  saveProfileDetails,
  uploadProfilePhoto,
} from './actions'

const PROFILE_MESSAGES: Record<string, { type: 'success' | 'error'; text: string }> = {
  'profile-saved': { type: 'success', text: 'Your profile details have been saved.' },
  'email-confirmation-sent': {
    type: 'success',
    text: 'Check your inbox and follow the confirmation link to finish changing your email.',
  },
  'email-unchanged': {
    type: 'success',
    text: 'That is already the email address on your account.',
  },
  'password-changed': { type: 'success', text: 'Your password has been changed.' },
  'photo-updated': { type: 'success', text: 'Your profile photo has been updated.' },
  'photo-updated-cleanup-pending': {
    type: 'success',
    text: 'Your new photo is active. The previous photo could not be removed.',
  },
  'invalid-profile-details': {
    type: 'error',
    text: 'Enter a name between 2 and 120 characters and a phone number no longer than 40 characters.',
  },
  'profile-save-failed': {
    type: 'error',
    text: 'We could not save your profile details. Please try again.',
  },
  'invalid-email': { type: 'error', text: 'Enter a valid email address.' },
  'email-change-failed': {
    type: 'error',
    text: 'We could not request that email change. Check the address and try again.',
  },
  'password-change-unavailable': {
    type: 'error',
    text: 'Password changes are unavailable for this account.',
  },
  'invalid-new-password': {
    type: 'error',
    text: 'Your new password must be between 6 and 128 characters.',
  },
  'passwords-do-not-match': {
    type: 'error',
    text: 'The new password and confirmation do not match.',
  },
  'current-password-incorrect': {
    type: 'error',
    text: 'The current password is incorrect.',
  },
  'password-change-failed': {
    type: 'error',
    text: 'We could not change your password. Please try again.',
  },
  'photo-required': { type: 'error', text: 'Choose a photo to upload.' },
  'invalid-photo': {
    type: 'error',
    text: 'Choose a JPEG, PNG, or WebP photo no larger than 1 MB.',
  },
  'profile-load-failed': {
    type: 'error',
    text: 'We could not load your profile photo. Please try again.',
  },
  'photo-upload-failed': {
    type: 'error',
    text: 'We could not upload your photo. Please try again.',
  },
  'photo-save-failed': {
    type: 'error',
    text: 'The photo uploaded, but we could not save it to your profile.',
  },
}

type ProfilePageProps = {
  searchParams: Promise<{ status?: string; error?: string }>
}

export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  await connection()
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError) {
    console.error('Unable to verify the current user:', userError)
    redirect('/login?error=auth-check-failed')
  }

  if (!user) {
    redirect('/login')
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('full_name, role, phone, avatar_path, organizations(name)')
    .eq('id', user.id)
    .single()

  if (profileError || !profile) {
    console.error('Unable to load the current profile:', profileError)
    throw new Error('Unable to load your profile.')
  }

  const organization = Array.isArray(profile.organizations)
    ? profile.organizations[0]
    : profile.organizations
  const resolvedSearchParams = await searchParams
  const noticeKey = resolvedSearchParams.status || resolvedSearchParams.error
  const notice = noticeKey ? PROFILE_MESSAGES[noticeKey] : undefined
  let photoUrl: string | null = null
  let photoLoadFailed = false

  if (profile.avatar_path) {
    const { data, error } = await supabase.storage
      .from('rehabpro-profile-photos')
      .createSignedUrl(profile.avatar_path, 60 * 60 * 24)

    if (error) {
      console.error('Unable to create a signed profile photo URL:', error)
      photoLoadFailed = true
    } else {
      photoUrl = data.signedUrl
    }
  }

  const initials = (profile.full_name || user.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((part: string) => part[0])
    .join('')
    .toUpperCase()

  return (
    <div className="profile-page">
      <header className="profile-page-heading">
        <span className="profile-page-eyebrow">Account settings</span>
        <h1>Your profile</h1>
        <p>Manage your personal information and keep your sign-in details up to date.</p>
      </header>

      {notice && (
        <div className={`profile-notice profile-notice-${notice.type}`} role="status">
          {notice.type === 'success' ? (
            <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
          ) : (
            <ShieldCheck aria-hidden="true" className="h-4 w-4" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {photoLoadFailed && (
        <div className="profile-notice profile-notice-error" role="status">
          <ShieldCheck aria-hidden="true" className="h-4 w-4" />
          <span>Your saved photo could not be loaded. You can upload it again below.</span>
        </div>
      )}

      <div className="profile-settings-grid">
        <div className="profile-settings-main">
          <section className="profile-card bg-white rounded-xl border border-gray-200">
            <div className="profile-card-heading">
              <span className="profile-card-icon">
                <UserRound aria-hidden="true" className="h-4 w-4" />
              </span>
              <div>
                <h2>Personal details</h2>
                <p>Keep your name and contact number current.</p>
              </div>
            </div>

            <form action={saveProfileDetails} className="profile-form">
              <div className="profile-form-grid">
                <label className="profile-field">
                  <span>Full name</span>
                  <input
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    minLength={2}
                    maxLength={120}
                    defaultValue={profile.full_name || ''}
                    required
                  />
                </label>
                <label className="profile-field">
                  <span>Phone number</span>
                  <span className="profile-input-with-icon">
                    <Phone aria-hidden="true" className="h-4 w-4" />
                    <input
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      maxLength={40}
                      defaultValue={profile.phone || ''}
                      placeholder="+265 ..."
                    />
                  </span>
                </label>
              </div>
              <div className="profile-form-actions">
                <button className="profile-save-button" type="submit">
                  Save profile
                </button>
              </div>
            </form>
          </section>

          <section className="profile-card bg-white rounded-xl border border-gray-200">
            <div className="profile-card-heading">
              <span className="profile-card-icon">
                <Mail aria-hidden="true" className="h-4 w-4" />
              </span>
              <div>
                <h2>Email address</h2>
                <p>A confirmation link is required to finish changing your email.</p>
              </div>
            </div>

            <form action={requestEmailChange} className="profile-form">
              <label className="profile-field">
                <span>Account email</span>
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  defaultValue={user.email || ''}
                  maxLength={254}
                  required
                />
              </label>
              <div className="profile-form-actions">
                <button className="profile-secondary-button" type="submit">
                  Send confirmation link
                </button>
              </div>
            </form>
          </section>

          <section className="profile-card bg-white rounded-xl border border-gray-200">
            <div className="profile-card-heading">
              <span className="profile-card-icon">
                <KeyRound aria-hidden="true" className="h-4 w-4" />
              </span>
              <div>
                <h2>Change password</h2>
                <p>Confirm your current password before choosing a new one.</p>
              </div>
            </div>

            <form action={changePassword} className="profile-form">
              <div className="profile-field">
                <label htmlFor="current-password">Current password</label>
                <PasswordInput
                  id="current-password"
                  name="currentPassword"
                  autoComplete="current-password"
                  required
                />
              </div>
              <div className="profile-form-grid">
                <div className="profile-field">
                  <label htmlFor="new-password">New password</label>
                  <PasswordInput
                    id="new-password"
                    name="newPassword"
                    autoComplete="new-password"
                    minLength={6}
                    maxLength={128}
                    required
                  />
                </div>
                <div className="profile-field">
                  <label htmlFor="confirm-new-password">Confirm new password</label>
                  <PasswordInput
                    id="confirm-new-password"
                    name="confirmPassword"
                    autoComplete="new-password"
                    minLength={6}
                    maxLength={128}
                    required
                  />
                </div>
              </div>
              <div className="profile-form-actions">
                <button className="profile-secondary-button" type="submit">
                  Update password
                </button>
              </div>
            </form>
          </section>
        </div>

        <aside className="profile-settings-side">
          <section className="profile-card profile-photo-card bg-white rounded-xl border border-gray-200">
            <div className="profile-card-heading">
              <span className="profile-card-icon">
                <Camera aria-hidden="true" className="h-4 w-4" />
              </span>
              <div>
                <h2>Profile photo</h2>
                <p>Shown with your account in the workspace.</p>
              </div>
            </div>

            <div className="profile-photo-preview" aria-label="Profile photo">
              {photoUrl ? (
                <div
                  role="img"
                  aria-label="Your profile photo"
                  style={{ backgroundImage: `url("${photoUrl}")` }}
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>

            <form action={uploadProfilePhoto} className="profile-form">
              <label className="profile-field">
                <span>Choose an image</span>
                <input
                  name="photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  required
                />
              </label>
              <p className="profile-help-text">JPEG, PNG, or WebP. Maximum size: 1 MB.</p>
              <button className="profile-secondary-button profile-full-button" type="submit">
                Upload photo
              </button>
            </form>
          </section>

          <section className="profile-card profile-workspace-card bg-white rounded-xl border border-gray-200">
            <div className="profile-card-heading">
              <span className="profile-card-icon">
                <Building2 aria-hidden="true" className="h-4 w-4" />
              </span>
              <div>
                <h2>Workspace information</h2>
                <p>Managed by your centre administrator.</p>
              </div>
            </div>
            <dl className="profile-workspace-details">
              <div>
                <dt>Access role</dt>
                <dd>{profile.role?.replaceAll('_', ' ') || 'Staff'}</dd>
              </div>
              <div>
                <dt>Rehabilitation centre</dt>
                <dd>{organization?.name || 'No centre linked'}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  )
}
