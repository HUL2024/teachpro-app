import { normalizeCertRef, BAD_REF_MESSAGE } from '../lib/certRef'
import { createContext, useContext, useEffect, useState, type ReactNode, useRef } from 'react'
import { certificateTier, countIssuedCertificates, activeCourseLimit } from '../lib/streaks'
import { DEMO_MODE, supabase } from '../lib/supabase'
import * as api from '../lib/supabaseApi'
import { recordAppOpen } from '../lib/appAnalytics'
import type { Learner, AdminAccount, Enrollment, CertificateRequest, Course } from '../lib/types'
import { COURSES as STATIC_COURSES } from '../data/courses'
import { normalizePhoneDigits } from '../lib/phoneAuth'
import { compressImageToMaxSize } from '../lib/imageCompress'

const STORAGE_KEY = 'teachpro_demo_state_v2'

// Set at login when a suspended account is reactivated; read once by the
// dashboard notice, which then clears it.
export const WELCOME_BACK_KEY = 'teachpro_welcome_back'

interface DemoState {
  currentUser: Learner | null
  users: Learner[]
  enrollments: Record<string, Enrollment[]> // keyed by learnerId
  certRequests: CertificateRequest[]
}

function loadState(): DemoState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed: DemoState = JSON.parse(raw)
      // Demo-mode version of the 30-day purge: drop accounts whose deletion
      // date has passed, along with their progress.
      const now = Date.now()
      const expired = parsed.users.filter(
        (u) =>
          u.accountStatus === 'pending_deletion' &&
          u.deletionScheduledFor &&
          new Date(u.deletionScheduledFor).getTime() <= now
      )
      if (expired.length > 0) {
        const gone = new Set(expired.map((u) => u.id))
        parsed.users = parsed.users.filter((u) => !gone.has(u.id))
        parsed.certRequests = parsed.certRequests.filter((c) => !gone.has(c.learnerId))
        for (const id of gone) delete parsed.enrollments[id]
        if (parsed.currentUser && gone.has(parsed.currentUser.id)) parsed.currentUser = null
      }
      return parsed
    }
  } catch {
    // ignore parse errors
  }
  return { currentUser: null, users: [], enrollments: {}, certRequests: [] }
}

interface AppContextValue {
  demoMode: boolean
  loading: boolean
  // A signed-in person is either a learner (currentUser) or an admin
  // (currentAdmin), never both.
  currentUser: Learner | null
  currentAdmin: AdminAccount | null
  courses: Course[]
  refreshCourses: () => Promise<void>
  refreshAll: () => Promise<void>
  // Lighter than refreshAll: re-fetches only the signed-in learner's own
  // profile, enrollments and certificate requests (no course content).
  refreshLearner: () => Promise<void>
  enrollments: Enrollment[]
  certRequests: CertificateRequest[]
  signUp: (l: Omit<Learner, 'id'>) => Promise<{ ok: boolean; error?: string }>
  logIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string; isAdmin?: boolean }>
  logOut: () => void
  // Suspend keeps all data and lets the learner come back by logging in.
  suspendAccount: () => Promise<{ ok: boolean; error?: string }>
  // Permanent deletion: data is erased 30 days after the request unless cancelled.
  requestAccountDeletion: () => Promise<{ ok: boolean; error?: string; scheduledFor?: string }>
  cancelAccountDeletion: () => Promise<{ ok: boolean; error?: string }>
  updateProfile: (patch: Partial<Learner>) => void
  uploadAvatar: (file: File) => Promise<{ ok: boolean; error?: string }>
  enroll: (courseId: string) => Promise<{ ok: boolean; error?: string }>
  markLessonComplete: (courseId: string, lessonId: string) => void
  recordQuizScore: (
    courseId: string,
    key: string,
    score: number,
    answers?: Record<string, number>
  ) => void
  submitFinalAssessment: (
    courseId: string,
    score: number,
    answers?: Record<string, number>
  ) => Promise<{
    passed: boolean
    reset: boolean
    attemptsLeft: number
    score?: number
    error?: string
  }>
  requestCertificate: (
    courseId: string,
    transactionRef?: string
  ) => Promise<{ ok: boolean; error?: string; code?: api.CertRequestCode }>
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  // ---------- DEMO MODE (local-only, no backend configured) ----------
  const [demoState, setDemoState] = useState<DemoState>(loadState)

  useEffect(() => {
    if (DEMO_MODE) localStorage.setItem(STORAGE_KEY, JSON.stringify(demoState))
  }, [demoState])

  // ---------- LIVE MODE (Supabase) ----------
  const [liveUser, setLiveUser] = useState<Learner | null>(null)
  const [liveAdmin, setLiveAdmin] = useState<AdminAccount | null>(null)
  const [liveEnrollments, setLiveEnrollments] = useState<Enrollment[]>([])
  const [liveCertRequests, setLiveCertRequests] = useState<CertificateRequest[]>([])
  const [loading, setLoading] = useState(!DEMO_MODE)

  async function refreshLiveIdentity(userId: string) {
    const identity = await api.fetchIdentity(userId)

    if (
      identity?.kind === 'learner' &&
      (identity.learner.isDisabled || identity.learner.accountStatus === 'banned')
    ) {
      // An admin may disable or ban this account after the session started --
      // catch that here rather than trusting a stale "not disabled" state, and
      // leave a message for the login screen to show.
      sessionStorage.setItem(
        api.LOGIN_NOTICE_KEY,
        identity.learner.accountStatus === 'banned' ? api.BANNED_LOGIN_MESSAGE : api.DISABLED_LOGIN_MESSAGE
      )
      await api.logOut()
      setLiveUser(null)
      setLiveAdmin(null)
      setLiveEnrollments([])
      setLiveCertRequests([])
      return null
    }

    if (identity?.kind === 'admin') {
      setLiveAdmin(identity.admin)
      setLiveUser(null)
      setLiveEnrollments([])
      setLiveCertRequests([])
      return identity
    }

    if (identity?.kind === 'learner') {
      const [enr, certs] = await Promise.all([
        api.fetchEnrollments(identity.learner.id),
        api.fetchCertRequests(identity.learner.id),
      ])
      setLiveUser(identity.learner)
      setLiveAdmin(null)
      setLiveEnrollments(enr)
      setLiveCertRequests(certs)
      // Counts this phone as installed/active (at most once a day; never blocks).
      void recordAppOpen(identity.learner.id)
      return identity
    }

    setLiveUser(null)
    setLiveAdmin(null)
    setLiveEnrollments([])
    setLiveCertRequests([])
    return null
  }

  useEffect(() => {
    if (DEMO_MODE) return
    let active = true
    supabase!.auth.getSession().then(async ({ data }) => {
      if (!active) return
      if (data.session?.user) await refreshLiveIdentity(data.session.user.id)
      setLoading(false)
    })
    const { data: sub } = supabase!.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        // logIn() runs its own checks and refreshes state itself.
        if (api.isLoginInFlight()) return
        await refreshLiveIdentity(session.user.id)
      } else {
        setLiveUser(null)
        setLiveAdmin(null)
        setLiveEnrollments([])
        setLiveCertRequests([])
      }
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  // ---------- Course content ----------
  const [liveCourses, setLiveCourses] = useState<Course[]>([])

  async function refreshCourses() {
    if (DEMO_MODE) return
    setLiveCourses(await api.fetchAllCoursesFull())
  }

  // Courses are only readable by signed-in users (see the RLS policies), so
  // fetching once at app start returns an empty list when nobody is signed in
  // yet. Re-fetch whenever the signed-in account changes (login, logout,
  // switching accounts) so a fresh login never shows a blank app.
  const signedInId = liveUser?.id ?? liveAdmin?.id ?? null
  useEffect(() => {
    if (DEMO_MODE) return
    let active = true
    api.fetchAllCoursesFull().then((list) => {
      if (active) setLiveCourses(list)
    })
    return () => {
      active = false
    }
  }, [signedInId])

  const courses = DEMO_MODE ? STATIC_COURSES : liveCourses

  // ---------- Shared derived state ----------
  const currentUser = DEMO_MODE ? demoState.currentUser : liveUser
  const currentAdmin = DEMO_MODE ? null : liveAdmin
  const enrollments = DEMO_MODE
    ? currentUser
      ? demoState.enrollments[currentUser.id] || []
      : []
    : liveEnrollments
  const certRequests = DEMO_MODE
    ? demoState.certRequests.filter((c) => c.learnerId === currentUser?.id)
    : liveCertRequests

  // Pull-to-refresh calls this: re-fetches whatever is relevant to whoever
  // is signed in right now (course content plus, for a learner, their own
  // enrollments/certificate requests). Demo mode has nothing to fetch --
  // local state is already current by definition.
  async function refreshAll() {
    if (DEMO_MODE) return
    const tasks: Promise<unknown>[] = [refreshCourses()]
    if (currentUser) tasks.push(refreshLiveIdentity(currentUser.id))
    await Promise.all(tasks)
  }

  async function refreshLearner() {
    if (DEMO_MODE || !currentUser) return
    await refreshLiveIdentity(currentUser.id)
  }

  // ---------- Demo-mode helpers ----------
  function ensureDemoEnrollment(s: DemoState, courseId: string): Enrollment[] {
    const uid = s.currentUser!.id
    const list = s.enrollments[uid] || []
    if (list.some((e) => e.courseId === courseId)) return list
    return [
      ...list,
      {
        courseId,
        enrolledAt: new Date().toISOString(),
        completedLessonIds: [],
        lessonCompletedAt: {},
        quizScores: {},
        finalScore: null,
        completed: false,
        completedAt: null,
        failedAttempts: 0,
      },
    ]
  }

  // ---------- Public API ----------
  async function signUp(l: Omit<Learner, 'id'>): Promise<{ ok: boolean; error?: string }> {
    if (!DEMO_MODE) {
      const res = await api.signUpLearner(l as Omit<Learner, 'id'> & { password: string })
      if (!res.ok) return { ok: false, error: res.error }
      if (res.userId) await refreshLiveIdentity(res.userId)
      return { ok: true }
    }
    if (
      demoState.users.some(
        (u) => normalizePhoneDigits(u.phone) === normalizePhoneDigits(l.phone)
      )
    ) {
      return { ok: false, error: 'An account with this phone number already exists.' }
    }
    const newUser: Learner = { ...l, id: crypto.randomUUID() }
    setDemoState((s) => ({
      ...s,
      users: [...s.users, newUser],
      currentUser: newUser,
      enrollments: { ...s.enrollments, [newUser.id]: [] },
    }))
    return { ok: true }
  }

  async function logIn(
    phoneOrEmail: string,
    password: string
  ): Promise<{ ok: boolean; error?: string; isAdmin?: boolean }> {
    if (!DEMO_MODE) {
      const res = await api.logIn(phoneOrEmail, password)
      if (!res.ok || !res.userId) return { ok: false, error: res.error }
      if (res.welcomeBack) sessionStorage.setItem(WELCOME_BACK_KEY, '1')
      const identity = await refreshLiveIdentity(res.userId)
      // Always start a session with a fresh course list.
      await refreshCourses()
      return { ok: true, isAdmin: identity?.kind === 'admin' }
    }
    const user = demoState.users.find(
      (u) =>
        normalizePhoneDigits(u.phone) === normalizePhoneDigits(phoneOrEmail) &&
        u.password === password
    )
    if (!user) return { ok: false, error: 'Invalid phone number or password.' }
    if (user.accountStatus === 'banned') return { ok: false, error: api.BANNED_LOGIN_MESSAGE }
    if (user.isDisabled) {
      return { ok: false, error: 'This account has been disabled by an administrator.' }
    }
    // A suspended account comes back to life when its owner logs in.
    let loggedIn = user
    if (user.accountStatus === 'suspended') {
      loggedIn = { ...user, accountStatus: 'active' }
      sessionStorage.setItem(WELCOME_BACK_KEY, '1')
    }
    setDemoState((s) => ({
      ...s,
      currentUser: loggedIn,
      users: s.users.map((u) => (u.id === loggedIn.id ? loggedIn : u)),
    }))
    return { ok: true, isAdmin: false }
  }

  function logOut() {
    if (!DEMO_MODE) {
      api.logOut()
      return
    }
    setDemoState((s) => ({ ...s, currentUser: null }))
  }

  function setDemoStatus(patch: Partial<Learner>) {
    setDemoState((s) => {
      if (!s.currentUser) return s
      const updated = { ...s.currentUser, ...patch }
      return {
        ...s,
        currentUser: updated,
        users: s.users.map((u) => (u.id === updated.id ? updated : u)),
      }
    })
  }

  async function suspendAccount(): Promise<{ ok: boolean; error?: string }> {
    if (!currentUser) return { ok: false, error: 'Not logged in.' }
    if (!DEMO_MODE) {
      const res = await api.suspendMyAccount()
      if (!res.ok) return res
      await api.logOut()
      return { ok: true }
    }
    setDemoStatus({ accountStatus: 'suspended' })
    setDemoState((s) => ({ ...s, currentUser: null }))
    return { ok: true }
  }

  async function requestAccountDeletion(): Promise<{ ok: boolean; error?: string; scheduledFor?: string }> {
    if (!currentUser) return { ok: false, error: 'Not logged in.' }
    if (!DEMO_MODE) {
      const res = await api.requestAccountDeletion()
      if (!res.ok) return res
      await api.logOut()
      return res
    }
    const scheduledFor = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    setDemoStatus({ accountStatus: 'pending_deletion', deletionScheduledFor: scheduledFor })
    setDemoState((s) => ({ ...s, currentUser: null }))
    return { ok: true, scheduledFor }
  }

  async function cancelAccountDeletion(): Promise<{ ok: boolean; error?: string }> {
    if (!currentUser) return { ok: false, error: 'Not logged in.' }
    if (!DEMO_MODE) {
      const res = await api.cancelAccountDeletion()
      if (res.ok) await refreshLiveIdentity(currentUser.id)
      return res
    }
    setDemoStatus({ accountStatus: 'active', deletionScheduledFor: undefined })
    return { ok: true }
  }

  function updateProfile(patch: Partial<Learner>) {
    if (!currentUser) return
    if (!DEMO_MODE) {
      api.updateLearnerProfile(currentUser.id, patch)
      setLiveUser({ ...currentUser, ...patch })
      return
    }
    const updated = { ...currentUser, ...patch }
    setDemoState((s) => ({
      ...s,
      currentUser: updated,
      users: s.users.map((u) => (u.id === updated.id ? updated : u)),
    }))
  }

  async function uploadAvatar(file: File): Promise<{ ok: boolean; error?: string }> {
    if (!currentUser) return { ok: false, error: 'Not logged in.' }
    let compressed: Blob
    try {
      compressed = await compressImageToMaxSize(file, 300 * 1024)
    } catch {
      return { ok: false, error: 'Could not process that image. Try a different photo.' }
    }

    if (!DEMO_MODE) {
      const res = await api.uploadAvatar(currentUser.id, compressed)
      if (!res.ok || !res.url) return { ok: false, error: res.error || 'Upload failed.' }
      updateProfile({ photoUrl: res.url })
      return { ok: true }
    }

    // Demo mode has no storage backend -- use a local object URL as a
    // stand-in preview. It won't survive a page reload, which is fine for
    // demo/testing purposes only.
    const url = URL.createObjectURL(compressed)
    updateProfile({ photoUrl: url })
    return { ok: true }
  }

  // True while an enrollment request is running, so rapid repeat taps can't
  // start several enrollments before the first one has been counted.
  const enrollingRef = useRef(false)

  async function enroll(courseId: string): Promise<{ ok: boolean; error?: string }> {
    if (!currentUser) return { ok: false, error: 'Please log in.' }
    // Unfinished courses (no final assessment yet) can't be newly enrolled in.
    // Learners who were already enrolled keep access.
    const target = courses.find((c) => c.id === courseId)
    const alreadyEnrolled = enrollments.some((e) => e.courseId === courseId)
    if (alreadyEnrolled) return { ok: true }
    if (!target || target.finalAssessment.length === 0) {
      return { ok: false, error: 'This course is coming soon and cannot be enrolled in yet.' }
    }
    // Learners can only study a limited number of courses at once; each
    // certificate level raises the limit.
    const tier = certificateTier(countIssuedCertificates(certRequests)).tier
    if (enrollments.filter((e) => !e.completed).length >= activeCourseLimit(tier)) {
      return {
        ok: false,
        error:
          "You're already studying the most courses you can at once. Finish one, or earn a certificate to study more.",
      }
    }
    if (enrollingRef.current) return { ok: false }
    enrollingRef.current = true
    try {
      if (!DEMO_MODE) {
        const userId = currentUser.id
        // Re-check against the server rather than the app's copy, which may
        // be out of date (for example right after login).
        if (!(await api.courseIsReadyForEnrollment(courseId))) {
          await refreshCourses()
          return { ok: false, error: 'This course is coming soon and cannot be enrolled in yet.' }
        }
        const res = await api.enrollInCourse(userId, courseId)
        // Always reload from the server so the screen shows the real state.
        await refreshLiveIdentity(userId)
        return res
      }
      setDemoState((s) => ({
        ...s,
        enrollments: { ...s.enrollments, [currentUser.id]: ensureDemoEnrollment(s, courseId) },
      }))
      return { ok: true }
    } finally {
      enrollingRef.current = false
    }
  }

  function markLessonComplete(courseId: string, lessonId: string) {
    if (!currentUser) return
    if (!DEMO_MODE) {
      api
        .markLessonCompleteRemote(currentUser.id, courseId, lessonId)
        .then(() => refreshLiveIdentity(currentUser.id))
      return
    }
    setDemoState((s) => {
      const list = ensureDemoEnrollment(s, courseId)
      const updatedList = list.map((e) =>
        e.courseId === courseId && !e.completedLessonIds.includes(lessonId)
          ? {
              ...e,
              completedLessonIds: [...e.completedLessonIds, lessonId],
              lessonCompletedAt: { ...e.lessonCompletedAt, [lessonId]: new Date().toISOString() },
            }
          : e
      )
      return { ...s, enrollments: { ...s.enrollments, [currentUser.id]: updatedList } }
    })
  }

  function recordQuizScore(
    courseId: string,
    key: string,
    score: number,
    answers?: Record<string, number>
  ) {
    if (!currentUser) return
    if (!DEMO_MODE) {
      api
        .recordQuizScoreRemote(currentUser.id, courseId, key, score, answers)
        .then(() => refreshLiveIdentity(currentUser.id))
      return
    }
    setDemoState((s) => {
      const list = ensureDemoEnrollment(s, courseId)
      const updatedList = list.map((e) =>
        e.courseId === courseId
          ? {
              ...e,
              quizScores: { ...e.quizScores, [key]: score },
              quizAnswers: answers
                ? { ...(e.quizAnswers || {}), [key]: answers }
                : e.quizAnswers,
            }
          : e
      )
      return { ...s, enrollments: { ...s.enrollments, [currentUser.id]: updatedList } }
    })
  }

  async function submitFinalAssessment(
    courseId: string,
    score: number,
    answers?: Record<string, number>
  ): Promise<{
    passed: boolean
    reset: boolean
    attemptsLeft: number
    score?: number
    error?: string
  }> {
    if (!currentUser) return { passed: false, reset: false, attemptsLeft: 0 }

    if (!DEMO_MODE) {
      const result = await api.submitFinalAssessmentRemote(courseId, answers || {})
      await refreshLiveIdentity(currentUser.id)
      return result
    }

    const passed = score >= 70
    const existing = enrollments.find((e) => e.courseId === courseId)
    const currentAttempts = existing?.failedAttempts || 0
    // Failing never resets the course -- unlimited retakes.
    const reset = false
    const attemptsLeft = 0

    setDemoState((s) => {
      const list = ensureDemoEnrollment(s, courseId)
      const updatedList = list.map((e) => {
        if (e.courseId !== courseId) return e
        if (passed) {
          return {
            ...e,
            completed: true,
            completedAt: new Date().toISOString(),
            finalScore: score,
            failedAttempts: 0,
          }
        }
        return { ...e, failedAttempts: currentAttempts + 1, finalScore: score }
      })
      return { ...s, enrollments: { ...s.enrollments, [currentUser.id]: updatedList } }
    })

    return { passed, reset, attemptsLeft }
  }

  async function requestCertificate(
    courseId: string,
    transactionRef?: string
  ): Promise<{ ok: boolean; error?: string; code?: api.CertRequestCode }> {
    if (!currentUser) return { ok: false, error: 'Not logged in.' }
    const cleanRef = normalizeCertRef(transactionRef)
    if (!cleanRef) return { ok: false, error: BAD_REF_MESSAGE }
    if (!DEMO_MODE) {
      const res = await api.requestCertificateRemote(currentUser.id, courseId, cleanRef)
      // On success refresh the list; if the database just disabled this
      // account, refreshing signs them out and leaves the login notice.
      if (res.ok || res.code === 'disabled') await refreshLiveIdentity(currentUser.id)
      return res
    }
    if (
      demoState.certRequests.some(
        (c) =>
          c.learnerId === currentUser.id &&
          c.courseId === courseId &&
          (c.status === 'pending' || c.status === 'issued')
      )
    ) {
      return { ok: false, error: 'You already have a certificate request for this course.' }
    }
    if (demoState.certRequests.some((c) => c.transactionRef === cleanRef)) {
      return {
        ok: false,
        error: 'This transaction reference has already been used for a certificate request.',
      }
    }
    setDemoState((s) => ({
      ...s,
      certRequests: [
        ...s.certRequests,
        {
          id: crypto.randomUUID(),
          courseId,
          learnerId: currentUser.id,
          requestedAt: new Date().toISOString(),
          status: 'pending',
          transactionRef: cleanRef,
        },
      ],
    }))
    return { ok: true }
  }

  return (
    <AppContext.Provider
      value={{
        demoMode: DEMO_MODE,
        loading,
        currentUser,
        currentAdmin,
        courses,
        refreshCourses,
        refreshAll,
        refreshLearner,
        enrollments,
        certRequests,
        signUp,
        logIn,
        logOut,
        suspendAccount,
        requestAccountDeletion,
        cancelAccountDeletion,
        updateProfile,
        uploadAvatar,
        enroll,
        markLessonComplete,
        recordQuizScore,
        submitFinalAssessment,
        requestCertificate,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
