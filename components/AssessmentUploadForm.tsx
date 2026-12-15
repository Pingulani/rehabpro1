'use client'

import { useState, useTransition } from 'react'
import { Upload } from 'lucide-react'
import { createClient } from '../utils/supabase/client'
import { addClientAssessment } from '../app/dashboard/clients/actions'

const ASSESSMENT_CATEGORIES = [
  'Initial Intake',
  'Functional Evaluation',
  'Speech & Communication',
  'Occupational Assessment',
  'Progress Review',
  'Discharge Summary',
]

export function AssessmentUploadForm({
  clientId,
  organizationId,
}: {
  clientId: string
  organizationId: string
}) {
  const [isPending, startTransition] = useTransition()
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [selectedFileName, setSelectedFileName] = useState<string>('')

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setUploadError(null)

    const form = e.currentTarget
    const formData = new FormData(form)
    const file = formData.get('attachmentFile') as File | null

    let attachmentPath = ''
    let attachmentName = ''

    if (file && file.size > 0) {
      const supabase = createClient()
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const storagePath = `${organizationId}/${clientId}/${Date.now()}-${cleanName}`

      const { error: storageError } = await supabase.storage
        .from('client-assessments')
        .upload(storagePath, file)

      if (storageError) {
        setUploadError(`File upload failed: ${storageError.message}`)
        return
      }

      attachmentPath = storagePath
      attachmentName = file.name
    }

    formData.delete('attachmentFile')
    formData.set('attachmentPath', attachmentPath)
    formData.set('attachmentName', attachmentName)

    startTransition(async () => {
      await addClientAssessment(formData)
      form.reset()
      setSelectedFileName('')
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <input type="hidden" name="clientId" value={clientId} />

      {uploadError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {uploadError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
            Assessment Category *
          </label>
          <select
            name="category"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            {ASSESSMENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
            Evaluation Date *
          </label>
          <input
            name="assessmentDate"
            type="date"
            required
            defaultValue={new Date().toISOString().split('T')[0]}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
          Assessment Title *
        </label>
        <input
          name="title"
          type="text"
          required
          placeholder="e.g. Baseline Gross Motor & Balance Evaluation"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
          Clinical Findings &amp; Recommendations
        </label>
        <textarea
          name="clinicalNotes"
          rows={3}
          placeholder="Document diagnostic findings, functional scores, and recommended therapy frequency..."
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
          Attach Clinical Report / Scan (PDF, PNG, JPG)
        </label>
        <label className="flex items-center justify-between px-3 py-2.5 border border-dashed border-gray-300 hover:border-teal-500 rounded-lg bg-gray-50 cursor-pointer transition">
          <span className="flex items-center gap-2 text-sm text-gray-600 truncate">
            <Upload className="w-4 h-4 text-teal-600 shrink-0" />
            <span>
              {selectedFileName || 'Choose evaluation document to upload...'}
            </span>
          </span>
          <span className="text-xs font-semibold text-teal-700">Browse</span>
          <input
            type="file"
            name="attachmentFile"
            accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
            className="hidden"
            onChange={(e) =>
              setSelectedFileName(e.target.files?.[0]?.name || '')
            }
          />
        </label>
      </div>

      <div className="flex items-center justify-between pt-2">
        <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            name="sharedWithGuardian"
            className="rounded border-gray-300 text-teal-600 focus:ring-teal-600"
          />
          <span>Mark ready for guardian sharing</span>
        </label>

        <button
          type="submit"
          disabled={isPending}
          className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white text-sm font-medium transition cursor-pointer"
        >
          {isPending ? 'Saving Assessment...' : 'Save Assessment'}
        </button>
      </div>
    </form>
  )
}