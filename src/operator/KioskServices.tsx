import { useEffect, useRef, useState, type FormEvent } from 'react'
import { watchIdentity, type StaffIdentity } from './auth'
import { firebaseConfigured } from './firebase'
import type { KioskAccess } from './access'
import {
  assistanceCategories,
  requestAssistance,
  RequestInProgress,
  submitFeedback,
  watchAssistanceStatus,
  type AssistanceCategory,
  type AssistanceStatus,
} from './passengerServices'
import './operator.css'

const translations = {
  en: {
    assistance: 'Request station assistance',
    explanation: 'Send the selected request type and kiosk location to station staff.',
    category: 'Type of assistance',
    categories: { general: 'General assistance', accessibility: 'Accessibility assistance', language: 'Language assistance' },
    send: 'Send request', sending: 'Sending…',
    inProgress: 'A request is already open for this kiosk. Contact station staff if you need immediate assistance.',
    requestError: 'Could not send a request right now. Please contact station staff.',
    requested: 'Request sent. Waiting for station staff to acknowledge it.',
    acknowledged: 'Station staff acknowledged your request.',
    resolved: 'Station staff closed the request.',
    statusUnavailable: 'The request was sent. The current status is unavailable.',
    feedback: 'Was this kiosk helpful?',
    feedbackExplanation: 'Your response adds to the operator’s kiosk feedback totals.',
    helpful: 'Helpful', improve: 'Needs improvement', submitted: 'Feedback recorded. Thank you.',
    feedbackError: 'Could not record feedback right now. Please try again shortly.',
  },
  ar: {
    assistance: 'طلب مساعدة من موظفي المحطة',
    explanation: 'يُرسل نوع المساعدة المحدد وموقع الجهاز إلى موظفي المحطة.',
    category: 'نوع المساعدة',
    categories: { general: 'مساعدة عامة', accessibility: 'مساعدة في الوصول', language: 'مساعدة لغوية' },
    send: 'إرسال الطلب', sending: 'جارٍ الإرسال…',
    inProgress: 'يوجد طلب مفتوح لهذا الجهاز. تواصل مع موظفي المحطة إذا احتجت إلى مساعدة فورية.',
    requestError: 'تعذر إرسال الطلب الآن. يرجى التواصل مع موظفي المحطة.',
    requested: 'أُرسل الطلب وبانتظار تأكيد موظفي المحطة.',
    acknowledged: 'أكد موظفو المحطة استلام طلبك.',
    resolved: 'أغلق موظفو المحطة الطلب.',
    statusUnavailable: 'أُرسل الطلب. حالته الحالية غير متاحة.',
    feedback: 'هل كان هذا الجهاز مفيداً؟',
    feedbackExplanation: 'تُضاف إجابتك إلى إجمالي تقييمات الأجهزة لدى المشغّل.',
    helpful: 'مفيد', improve: 'يحتاج إلى تحسين', submitted: 'تم تسجيل تقييمك. شكراً لك.',
    feedbackError: 'تعذر تسجيل التقييم الآن. يرجى المحاولة بعد قليل.',
  },
}

function Services({ access, uid, locale }: { access: KioskAccess; uid: string; locale: 'en' | 'ar' }) {
  const copy = translations[locale]
  const assistNonce = useRef<string | null>(null)
  const feedbackNonce = useRef<string | null>(null)
  const [assistancePending, setAssistancePending] = useState(false)
  const [assistanceError, setAssistanceError] = useState<'open' | 'failed'>()
  const [sentRequest, setSentRequest] = useState<string>()
  const [assistanceStatus, setAssistanceStatus] = useState<AssistanceStatus>()
  const [feedback, setFeedback] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const { tenantId } = access

  useEffect(() => {
    if (sentRequest) return watchAssistanceStatus(tenantId, uid, sentRequest, setAssistanceStatus)
  }, [sentRequest, tenantId, uid])

  async function sendAssistance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (assistancePending || sentRequest) return
    const category = new FormData(event.currentTarget).get('category') as AssistanceCategory
    if (!assistanceCategories.includes(category)) return

    setAssistancePending(true)
    setAssistanceError(undefined)
    try {
      const nonce = assistNonce.current ??= crypto.randomUUID()
      await requestAssistance(access, uid, nonce, category)
      setAssistanceStatus('requested')
      setSentRequest(nonce)
    } catch (error) {
      setAssistanceError(error instanceof RequestInProgress ? 'open' : 'failed')
    } finally {
      setAssistancePending(false)
    }
  }

  async function sendFeedback(helpful: boolean) {
    if (feedback === 'sending' || feedback === 'sent') return
    setFeedback('sending')
    try {
      const nonce = feedbackNonce.current ??= crypto.randomUUID()
      await submitFeedback(access, uid, nonce, helpful)
      setFeedback('sent')
    } catch {
      setFeedback('error')
    }
  }

  return (
    <div className="kiosk-extra-services">
      <form onSubmit={sendAssistance}>
        <h3>{copy.assistance}</h3>
        <p>{copy.explanation}</p>
        <fieldset disabled={assistancePending || Boolean(sentRequest)}>
          <label>
            {copy.category}
            <select name="category" defaultValue="general">
              {assistanceCategories.map((category) => <option key={category} value={category}>{copy.categories[category]}</option>)}
            </select>
          </label>
          <button type="submit">{assistancePending ? copy.sending : copy.send}</button>
        </fieldset>
        {sentRequest && <p role="status">{assistanceStatus ? copy[assistanceStatus] : copy.statusUnavailable}</p>}
        {assistanceError && <p role="alert">{assistanceError === 'open' ? copy.inProgress : copy.requestError}</p>}
      </form>
      <section aria-labelledby="kiosk-feedback">
        <h3 id="kiosk-feedback">{copy.feedback}</h3>
        <p>{copy.feedbackExplanation}</p>
        {(feedback === 'idle' || feedback === 'sending' || feedback === 'error') && (
          <div className="kiosk-feedback-buttons">
            <button disabled={feedback === 'sending'} type="button" onClick={() => void sendFeedback(true)}>{copy.helpful}</button>
            <button disabled={feedback === 'sending'} type="button" onClick={() => void sendFeedback(false)}>{copy.improve}</button>
          </div>
        )}
        {feedback === 'sent' && <p role="status">{copy.submitted}</p>}
        {feedback === 'error' && <p role="alert">{copy.feedbackError}</p>}
      </section>
    </div>
  )
}

export default function KioskServices({ locale = 'en' }: { locale?: 'en' | 'ar' }) {
  const [identity, setIdentity] = useState<StaffIdentity>()
  useEffect(() => {
    if (!firebaseConfigured) return
    try {
      return watchIdentity('kiosk', setIdentity)
    } catch {
      setIdentity({ state: 'error' })
    }
  }, [])

  if (identity?.state !== 'active' || identity.access.role !== 'kiosk') return null
  const { access, user } = identity
  return <Services key={`${access.tenantId}/${access.stationId}/${user.uid}`} access={access} uid={user.uid} locale={locale} />
}
