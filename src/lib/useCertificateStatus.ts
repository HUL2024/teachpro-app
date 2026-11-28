import { useApp } from '../context/AppContext'
import {
  certificateTier,
  countIssuedCertificates,
  activeCourseLimit,
  activeCourseCount,
} from './streaks'

// Everything the screens need to know about the learner's certificate level
// and how many courses they may have in progress at once.
export function useCertificateStatus() {
  const { certRequests, enrollments } = useApp()
  const count = countIssuedCertificates(certRequests)
  const info = certificateTier(count)
  const limit = activeCourseLimit(info.tier)
  const active = activeCourseCount(enrollments)
  return { count, ...info, limit, active, atLimit: active >= limit }
}
