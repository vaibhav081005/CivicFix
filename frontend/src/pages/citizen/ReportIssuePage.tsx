import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ImagePlus, Loader2, Mic, MicOff, Trash2 } from 'lucide-react'
import { AppLayout } from '../../layouts/AppLayout'
import { LocationPicker } from '../../components/LocationPicker'
import { api } from '../../services/api'
import { useToast } from '../../contexts/ToastContext'
import type { Category, Incident } from '../../types'
import { CATEGORIES } from '../../utils/constants'

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export function ReportIssuePage() {
  const navigate = useNavigate()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<Category>('road_damage')
  const [address, setAddress] = useState('')
  const [additionalInfo, setAdditionalInfo] = useState('')
  const [latitude, setLatitude] = useState<number | null>(null)
  const [longitude, setLongitude] = useState<number | null>(null)

  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [stage, setStage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [listening, setListening] = useState(false)
  const [requestId] = useState(() => `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`)

  const startVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string
        interimResults: boolean
        maxAlternatives: number
        start: () => void
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
        onerror: () => void
        onend: () => void
      }
      webkitSpeechRecognition?: new () => {
        lang: string
        interimResults: boolean
        maxAlternatives: number
        start: () => void
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
        onerror: () => void
        onend: () => void
      }
    }
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition
    if (!SpeechRec) {
      toast.info('Voice input unavailable', 'Try Chrome or Edge to dictate your complaint description.')
      return
    }
    const rec = new SpeechRec()
    rec.lang = 'en-IN'
    rec.interimResults = false
    rec.maxAlternatives = 1
    setListening(true)
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || ''
      if (transcript) {
        setDescription((prev) => (prev ? `${prev.trim()} ${transcript}` : transcript))
        toast.success('Voice captured', 'Review and edit your dictated description if needed.')
      }
    }
    rec.onerror = () => {
      toast.error('Microphone error', 'Could not capture speech. Please type or retry.')
      setListening(false)
    }
    rec.onend = () => setListening(false)
    rec.start()
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null)
    const chosen = e.target.files?.[0]
    if (!chosen) return
    if (!ALLOWED_TYPES.includes(chosen.type)) {
      setError('Only JPG, JPEG, PNG, and WEBP photographs are supported.')
      return
    }
    if (chosen.size > MAX_BYTES) {
      setError('Photograph must be smaller than 5 MB.')
      return
    }
    if (preview) URL.revokeObjectURL(preview)
    setFile(chosen)
    setPreview(URL.createObjectURL(chosen))
  }

  const removeImage = () => {
    if (preview) URL.revokeObjectURL(preview)
    setFile(null)
    setPreview(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (title.trim().length < 5) {
      setError('Title must be at least 5 characters.')
      return
    }
    if (description.trim().length < 10) {
      setError('Please provide at least 10 characters describing the issue.')
      return
    }

    setSubmitting(true)
    try {
      let imagePath: string | null = null
      if (file) {
        setStage('Uploading photograph...')
        const up = await api.upload<{ image_url: string }>('/incidents/upload-image', file)
        imagePath = up.image_url
      }

      setStage('Saving complaint...')
      const created = await api.post<Incident>('/incidents?auto_investigate=false', {
        title: title.trim(),
        description: description.trim(),
        category,
        image_url: imagePath,
        latitude,
        longitude,
        address: address.trim() || null,
        additional_info: additionalInfo.trim() || null,
        client_request_id: requestId,
      })

      setStage('Running AI investigation...')
      try {
        await api.post(`/incidents/${created.id}/investigate`)
        toast.success('Complaint submitted & investigated', 'AI analysis is ready to view.')
      } catch {
        toast.info(
          'Complaint saved',
          'Your complaint was saved safely, but AI investigation could not finish. You can retry from the details page.',
        )
      }

      navigate(`/citizen/complaints/${created.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit complaint.')
    } finally {
      setSubmitting(false)
      setStage(null)
    }
  }

  return (
    <AppLayout portal="citizen">
      <div className="max-w-3xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-[#101828]">Report a Civic Issue</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Provide clear details, a photo, and location so the AI agent can investigate accurately.
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-[#DC2626]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="card p-6 space-y-6">
          <div>
            <label className="label" htmlFor="title">Issue title *</label>
            <input
              id="title"
              type="text"
              className="input"
              placeholder="e.g., Deep pothole near Karve Road signal"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={150}
              required
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label" htmlFor="category">Issue category *</label>
              <select
                id="category"
                className="input"
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="address">Address / Landmark</label>
              <input
                id="address"
                type="text"
                className="input"
                placeholder="e.g., Karve Road, near signal, Kothrud"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                maxLength={300}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="label mb-0" htmlFor="description">Issue description *</label>
              <button
                type="button"
                onClick={startVoiceInput}
                disabled={listening}
                className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-md border transition-colors ${
                  listening
                    ? 'bg-red-50 text-[#DC2626] border-red-200'
                    : 'bg-white text-[#0F766E] border-[#E2E8F0] hover:bg-teal-50'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5 animate-pulse" /> : <Mic className="w-3.5 h-3.5" />}
                {listening ? 'Listening...' : 'Voice Dictate'}
              </button>
            </div>
            <textarea
              id="description"
              className="input min-h-[110px]"
              placeholder="Describe the size, duration, safety risk, and who is affected — or click Voice Dictate..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={4000}
              required
            />
          </div>

          {/* Photo upload */}
          <div>
            <label className="label">Photograph (JPG, PNG, WEBP — max 5 MB)</label>
            {preview ? (
              <div className="relative rounded-lg overflow-hidden border border-[#E2E8F0] bg-slate-50">
                <img src={preview} alt="Preview" className="w-full max-h-64 object-contain" />
                <div className="p-3 bg-white border-t border-[#E2E8F0] flex items-center justify-between">
                  <span className="text-xs text-[#64748B] truncate">{file?.name}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="btn-secondary text-xs py-1 px-2.5"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={removeImage}
                      className="btn-secondary text-xs py-1 px-2.5 text-[#DC2626] hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full border-2 border-dashed border-[#CBD5E1] rounded-lg p-8 flex flex-col items-center justify-center text-[#64748B] hover:border-[#14B8A6] hover:text-[#0F766E] transition-colors bg-[#F8FAFC]"
              >
                <ImagePlus className="w-7 h-7 mb-2" />
                <span className="text-sm font-medium">Click to upload a photograph</span>
                <span className="text-xs mt-0.5">Optional, recommended for faster triage</span>
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {/* Location picker */}
          <div>
            <label className="label">Location on map</label>
            <LocationPicker
              latitude={latitude}
              longitude={longitude}
              onChange={(lat, lng) => {
                setLatitude(lat)
                setLongitude(lng)
              }}
            />
          </div>

          <div>
            <label className="label" htmlFor="additionalInfo">Additional information (optional)</label>
            <textarea
              id="additionalInfo"
              className="input min-h-[70px]"
              placeholder="Best time to inspect, number of affected residents, nearby school/bus stop, etc."
              value={additionalInfo}
              onChange={(e) => setAdditionalInfo(e.target.value)}
              maxLength={2000}
            />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0]">
            <p className="text-xs text-[#64748B]">
              Submitted reports are reviewed by the AI agent and human administrators.
            </p>
            <button type="submit" className="btn-primary py-2.5 px-6" disabled={submitting}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {stage || 'Submit & Investigate'}
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  )
}
