import { supabase } from './supabase'
import type { ContinueCourse } from './continueCourse'
import { normalizeCertRef, BAD_REF_MESSAGE, REF_USED_MESSAGE, REF_REJECTED_MESSAGE } from './certRef'
import type { Learner, AdminAccount, Enrollment, CertificateRequest, Course } from './types'
import { phoneToAuthEmail, loginInputToAuthEmail, normalizePhoneDigits } from './phoneAuth'

// ============================================================
// Identity: a signed-in person is either a Learner or an AdminAccount,
// never both. Admins have no row in `learners` at all, so they can never
// be counted as a learner anywhere in the app.
// ============================================================

function rowToLearner(row: any): Learner {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    dateOfBirth: row.date_of_birth ?? undefined,
    country: row.country,
    school: row.school,
    subject: row.subject ?? undefined,
    level: row.level ?? undefined,
    yearsExperience: row.years_experience ?? undefined,
    bio: row.bio ?? undefined,
    photoUrl: row.photo_url ?? undefined,
    isDisabled: row.is_disabled ?? false,
    accountStatus: row.account_status ?? 'active',
    banReason: row.ban_reason ?? undefined,
    deletionScheduledFor: row.deletion_scheduled_for ?? undefined,
  }
}

function rowToAdmin(row: any): AdminAccount {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    permissions: row.role === 'super_admin'
      ? ['certificates', 'users', 'analytics', 'content', 'manage_admins']
      : row.permissions || [],
  }
}

export type Identity =
  | { kind: 'admin'; admin: AdminAccount }
  | { kind: 'learner'; learner: Learner }
  | null

// Checks the admins table first, then falls back to learners. This is the
// one place that decides "who is this person" after any login/session
// restore.
export async function fetchIdentity(userId: string): Promise<Identity> {
  const { data: adminRow } = await supabase!.from('admins').select('*').eq('id', userId).maybeSingle()
  if (adminRow) return { kind: 'admin', admin: rowToAdmin(adminRow) }

  const { data: learnerRow } = await supabase!
    .from('learners')
    .select('*')
    .eq('id', userId)
    .maybeSingle()
  if (learnerRow) return { kind: 'learner', learner: rowToLearner(learnerRow) }

  return null
}

// ---------- Auth ----------

export async function signUpLearner(
  l: Omit<Learner, 'id'> & { password: string }
): Promise<{ ok: boolean; error?: string; userId?: string }> {
  // A banned number can never register again.
  const { data: banned } = await supabase!.rpc('is_phone_banned', { p_phone: l.phone })
  if (banned === true) {
    return { ok: false, error: BANNED_REGISTER_MESSAGE }
  }
  const authEmail = phoneToAuthEmail(l.phone)
  const { data, error } = await supabase!.auth.signUp({ email: authEmail, password: l.password })
  if (error) {
    // A duplicate internal email means this phone number is already
    // registered.
    if (error.message.toLowerCase().includes('already registered')) {
      return { ok: false, error: 'An account with this phone number already exists.' }
    }
    return { ok: false, error: error.message }
  }
  const userId = data.user?.id
  if (!userId) {
    return {
      ok: false,
      error: 'Something went wrong creating your account. Please try again.',
    }
  }
  const { error: profileError } = await supabase!.from('learners').insert({
    id: userId,
    full_name: l.fullName,
    email: authEmail,
    phone: normalizePhoneDigits(l.phone),
    date_of_birth: l.dateOfBirth || null,
    country: l.country,
    school: l.school,
  })
  if (profileError) {
    if (profileError.message.toLowerCase().includes('duplicate')) {
      return { ok: false, error: 'An account with this phone number already exists.' }
    }
    if (profileError.message.toLowerCase().includes('banned')) {
      return { ok: false, error: BANNED_REGISTER_MESSAGE }
    }
    return { ok: false, error: profileError.message }
  }
  return { ok: true, userId }
}

export const BANNED_REGISTER_MESSAGE =
  'This phone number has been banned from TeachPro and cannot be registered again. Contact an administrator at +231 88 852 4563 if you think this is a mistake.'

export const BANNED_LOGIN_MESSAGE =
  'Your account has been banned for breaking the TeachPro Terms & Conditions. You can no longer log in or register with this phone number. If you think this is a mistake, contact an administrator at +231 88 852 4563.'

export const DISABLED_LOGIN_MESSAGE =
  'This account has been disabled by an administrator. Contact an administrator at +231 88 852 4563.'

export const LOGIN_NOTICE_KEY = 'teachpro_login_notice'

// While a login is being checked, the app's session listener must stay out of
// the way: it would otherwise sign a disabled/banned person out first, leaving
// the login check with nothing to read and no message to show.
let loginInFlight = false
export function isLoginInFlight() {
  return loginInFlight
}

export async function logIn(
  phoneOrEmail: string,
  password: string
): Promise<{ ok: boolean; error?: string; userId?: string; welcomeBack?: boolean }> {
  loginInFlight = true
  try {
    return await logInInner(phoneOrEmail, password)
  } finally {
    loginInFlight = false
  }
}

async function logInInner(
  phoneOrEmail: string,
  password: string
): Promise<{ ok: boolean; error?: string; userId?: string; welcomeBack?: boolean }> {
  const authEmail = loginInputToAuthEmail(phoneOrEmail)
  const { data, error } = await supabase!.auth.signInWithPassword({ email: authEmail, password })
  if (error) return { ok: false, error: 'Incorrect phone number/email or password.' }

  const identity = await fetchIdentity(data.user.id)
  if (identity?.kind === 'learner') {
    // Ban is checked first so a banned person always sees the ban message.
    if (identity.learner.accountStatus === 'banned') {
      await supabase!.auth.signOut()
      return { ok: false, error: BANNED_LOGIN_MESSAGE }
    }
    if (identity.learner.isDisabled) {
      await supabase!.auth.signOut()
      return { ok: false, error: DISABLED_LOGIN_MESSAGE }
    }
    // A suspended account simply comes back to life when its owner logs in.
    if (identity.learner.accountStatus === 'suspended') {
      const { data: result } = await supabase!.rpc('reactivate_my_account')
      return { ok: true, userId: data.user.id, welcomeBack: result === 'reactivated' }
    }
  }

  return { ok: true, userId: data.user.id }
}

// ---------- Learner self-service: suspend / delete ----------

export async function suspendMyAccount(): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase!.rpc('suspend_my_account')
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function requestAccountDeletion(): Promise<{ ok: boolean; error?: string; scheduledFor?: string }> {
  const { data, error } = await supabase!.rpc('request_account_deletion')
  if (error) return { ok: false, error: error.message }
  return { ok: true, scheduledFor: data as string }
}

export async function cancelAccountDeletion(): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase!.rpc('cancel_account_deletion')
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function logOut() {
  await supabase!.auth.signOut()
}

export async function updateLearnerProfile(userId: string, patch: Partial<Learner>) {
  const payload: Record<string, unknown> = {}
  if (patch.fullName !== undefined) payload.full_name = patch.fullName
  if (patch.phone !== undefined) payload.phone = patch.phone
  if (patch.school !== undefined) payload.school = patch.school
  if (patch.subject !== undefined) payload.subject = patch.subject
  if (patch.bio !== undefined) payload.bio = patch.bio
  if (patch.photoUrl !== undefined) payload.photo_url = patch.photoUrl
  await supabase!.from('learners').update(payload).eq('id', userId)
}

// ---------- Forgot password (phone + birth year, no email/SMS needed) ----------

export type ResetVerifyResult = 'match' | 'no_match' | 'rate_limited' | 'error'

export async function verifyResetIdentity(
  phone: string,
  birthYear: number
): Promise<ResetVerifyResult> {
  const { data, error } = await supabase!.rpc('verify_reset_identity', {
    p_phone: normalizePhoneDigits(phone),
    p_birth_year: birthYear,
  })
  if (error) return 'error'
  return (data as ResetVerifyResult) ?? 'error'
}

export async function resetLearnerPassword(
  phone: string,
  birthYear: number,
  newPassword: string
): Promise<{ ok: boolean; error?: string; rateLimited?: boolean }> {
  const { data, error } = await supabase!.rpc('reset_learner_password', {
    p_phone: normalizePhoneDigits(phone),
    p_birth_year: birthYear,
    p_new_password: newPassword,
  })
  if (error) return { ok: false, error: error.message }
  if (data === 'rate_limited') {
    return {
      ok: false,
      rateLimited: true,
      error: 'Too many attempts. Please try again in 24 hours, or contact an administrator.',
    }
  }
  if (data === 'weak_password') {
    return { ok: false, error: 'Password must be at least 8 characters.' }
  }
  if (data !== 'success') {
    return { ok: false, error: 'Phone number and year of birth do not match our records.' }
  }
  return { ok: true }
}

// ---------- Profile photo upload ----------

export async function uploadAvatar(userId: string, blob: Blob): Promise<{ ok: boolean; url?: string; error?: string }> {
  const path = `${userId}/avatar.jpg`
  const { error: uploadError } = await supabase!.storage
    .from('avatars')
    .upload(path, blob, { upsert: true, contentType: 'image/jpeg' })
  if (uploadError) return { ok: false, error: uploadError.message }

  const { data } = supabase!.storage.from('avatars').getPublicUrl(path)
  // Cache-bust so the new photo shows immediately instead of a stale
  // browser-cached copy at the same URL.
  const url = `${data.publicUrl}?t=${Date.now()}`
  return { ok: true, url }
}

// ---------- Enrollments / certificates (learner-facing) ----------

// The enrollments.quiz_scores JSON column holds the numeric score per lesson
// ({ "lesson-id": 80 }). To keep each learner's chosen answers without a
// database change, they're stored in the same column under "<lesson-id>:answers".
const ANSWERS_SUFFIX = ':answers'

function unpackQuizScores(raw: any): {
  scores: Record<string, number>
  answers: Record<string, Record<string, number>>
} {
  const scores: Record<string, number> = {}
  const answers: Record<string, Record<string, number>> = {}
  for (const [k, v] of Object.entries(raw || {})) {
    if (k.endsWith(ANSWERS_SUFFIX)) {
      if (v && typeof v === 'object') answers[k.slice(0, -ANSWERS_SUFFIX.length)] = v as any
    } else if (typeof v === 'number') {
      scores[k] = v
    }
  }
  return { scores, answers }
}

function packQuizScores(
  scores: Record<string, number>,
  answers: Record<string, Record<string, number>>
) {
  const out: Record<string, any> = { ...scores }
  for (const [lessonId, a] of Object.entries(answers)) out[lessonId + ANSWERS_SUFFIX] = a
  return out
}

function rowToEnrollment(row: any): Enrollment {
  const { scores, answers } = unpackQuizScores(row.quiz_scores)
  return {
    courseId: row.course_id,
    enrolledAt: row.enrolled_at,
    completedLessonIds: row.completed_lesson_ids || [],
    lessonCompletedAt: row.lesson_completed_at || {},
    quizScores: scores,
    quizAnswers: answers,
    finalScore: row.final_score,
    completed: row.completed,
    completedAt: row.completed_at,
    failedAttempts: row.failed_attempts || 0,
  }
}

function rowToCertRequest(row: any): CertificateRequest {
  return {
    id: row.id,
    courseId: row.course_id,
    learnerId: row.learner_id,
    requestedAt: row.requested_at,
    status: row.status,
    transactionRef: row.transaction_ref ?? undefined,
    issuedAt: row.issued_at ?? undefined,
    certificateUrl: row.certificate_url ?? undefined,
  }
}

export async function fetchEnrollments(learnerId: string): Promise<Enrollment[]> {
  const { data, error } = await supabase!.from('enrollments').select('*').eq('learner_id', learnerId)
  if (error || !data) return []
  return data.map(rowToEnrollment)
}

// Asks the server which open course the learner is furthest along in
// (see add-continue-course.sql). Returns null when they have no open course.
// Throws if the call fails so the caller can fall back to its local copy.
export async function fetchContinueCourse(): Promise<ContinueCourse | null> {
  const { data, error } = await supabase!.rpc('get_continue_course')
  if (error) throw error
  const row = Array.isArray(data) ? data[0] : data
  if (!row) return null
  return {
    courseId: row.course_id,
    completedLessons: row.completed_lessons,
    totalLessons: row.total_lessons,
    progressPct: row.progress_pct,
  }
}

export async function fetchCertRequests(learnerId: string): Promise<CertificateRequest[]> {
  const { data, error } = await supabase!
    .from('certificate_requests')
    .select('*')
    .eq('learner_id', learnerId)
    .is('deleted_at', null)
    .order('requested_at', { ascending: true })
  if (error || !data) return []
  return data.map(rowToCertRequest)
}

// Asks the server (not the app's possibly stale copy) whether a course is
// finished, i.e. has final assessment questions. Unfinished = "Coming soon".
export async function courseIsReadyForEnrollment(courseId: string): Promise<boolean> {
  const { count, error } = await supabase!
    .from('final_assessment_questions')
    .select('id', { count: 'exact', head: true })
    .eq('course_id', courseId)
  if (error) return false
  return (count ?? 0) > 0
}

// Creates a NEW enrollment. The database has the final say: it refuses
// unfinished ("coming soon") courses and learners already at their limit of
// unfinished courses, so a stale screen can never get around either rule.
export async function enrollInCourse(
  learnerId: string,
  courseId: string
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase!
    .from('enrollments')
    .insert({ learner_id: learnerId, course_id: courseId })
  if (!error) return { ok: true }
  if (error.code === '23505') return { ok: true } // already enrolled
  const msg = error.message.toLowerCase()
  if (msg.includes('coming soon')) {
    return { ok: false, error: 'This course is coming soon and cannot be enrolled in yet.' }
  }
  if (msg.includes('at once')) {
    return {
      ok: false,
      error:
        "You're already studying the most courses you can at once. Finish one, or earn a certificate to study more.",
    }
  }
  return { ok: false, error: 'Could not enroll. Please try again.' }
}

export async function ensureEnrollmentRow(learnerId: string, courseId: string) {
  const { data } = await supabase!
    .from('enrollments')
    .select('*')
    .eq('learner_id', learnerId)
    .eq('course_id', courseId)
    .maybeSingle()
  if (data) return rowToEnrollment(data)
  const { data: inserted } = await supabase!
    .from('enrollments')
    .insert({ learner_id: learnerId, course_id: courseId })
    .select()
    .single()
  // The database refuses to enroll in an unfinished course; treat that (or any
  // other insert failure) as "not enrolled" instead of crashing.
  if (!inserted) return null
  return rowToEnrollment(inserted)
}

export async function markLessonCompleteRemote(learnerId: string, courseId: string, lessonId: string) {
  const current = await ensureEnrollmentRow(learnerId, courseId)
  if (!current) return
  if (current.completedLessonIds.includes(lessonId)) return
  const updated = [...current.completedLessonIds, lessonId]
  const updatedTimestamps = { ...current.lessonCompletedAt, [lessonId]: new Date().toISOString() }
  await supabase!
    .from('enrollments')
    .update({ completed_lesson_ids: updated, lesson_completed_at: updatedTimestamps })
    .eq('learner_id', learnerId)
    .eq('course_id', courseId)
}

export async function recordQuizScoreRemote(
  learnerId: string,
  courseId: string,
  key: string,
  score: number,
  answers?: Record<string, number>
) {
  const current = await ensureEnrollmentRow(learnerId, courseId)
  if (!current) return
  const scores = { ...current.quizScores, [key]: score }
  const allAnswers = { ...(current.quizAnswers || {}) }
  if (answers) allAnswers[key] = answers
  await supabase!
    .from('enrollments')
    .update({ quiz_scores: packQuizScores(scores, allAnswers) })
    .eq('learner_id', learnerId)
    .eq('course_id', courseId)
}

// The score is computed on the server (submit_final_assessment RPC) from the
// learner's answers -- the client can no longer report its own score, and
// the enrollment's completed/final_score columns are write-protected.
export async function submitFinalAssessmentRemote(
  courseId: string,
  answers: Record<string, number>
): Promise<{
  passed: boolean
  reset: boolean
  attemptsLeft: number
  score?: number
  error?: string
}> {
  const { data, error } = await supabase!.rpc('submit_final_assessment', {
    p_course_id: courseId,
    p_answers: answers,
  })
  if (error || !data) {
    return {
      passed: false,
      reset: false,
      attemptsLeft: 0,
      error: error?.message || 'Could not submit your assessment. Please try again.',
    }
  }
  // Failing never resets the course -- learners can retake it as often as needed.
  return { passed: !!data.passed, reset: false, attemptsLeft: 0, score: Number(data.score) }
}

export type CertRequestCode =
  | 'ok'
  | 'bad_format'
  | 'ref_used'
  | 'ref_rejected'
  | 'disabled'
  | 'already_requested'
  | 'other'

// All the rules (format, reuse, strikes, auto-disable) run inside the
// database function submit_certificate_request(); the format check here only
// saves a round trip.
export async function requestCertificateRemote(
  _learnerId: string,
  courseId: string,
  transactionRef?: string
): Promise<{ ok: boolean; error?: string; code?: CertRequestCode }> {
  const cleanRef = normalizeCertRef(transactionRef)
  if (!cleanRef) return { ok: false, error: BAD_REF_MESSAGE, code: 'bad_format' }

  const { data, error } = await supabase!.rpc('submit_certificate_request', {
    p_course_id: courseId,
    p_ref: cleanRef,
  })
  if (error) return { ok: false, error: error.message, code: 'other' }

  const res = (data ?? {}) as { ok?: boolean; code?: string; status?: string }
  if (res.ok) return { ok: true, code: 'ok' }

  switch (res.code) {
    case 'bad_format':
      return { ok: false, error: BAD_REF_MESSAGE, code: 'bad_format' }
    case 'ref_used':
      return { ok: false, error: REF_USED_MESSAGE, code: 'ref_used' }
    case 'ref_rejected':
      return { ok: false, error: REF_REJECTED_MESSAGE, code: 'ref_rejected' }
    case 'disabled':
      return { ok: false, error: DISABLED_LOGIN_MESSAGE, code: 'disabled' }
    case 'already_requested':
      return {
        ok: false,
        code: 'already_requested',
        error:
          res.status === 'issued'
            ? 'You already have a certificate for this course.'
            : 'You already have a certificate request pending for this course.',
      }
    case 'not_eligible':
      return { ok: false, error: 'Finish this course before requesting a certificate.', code: 'other' }
    default:
      return { ok: false, error: 'Could not submit your request.', code: 'other' }
  }
}

// ---------- Course content (read for everyone, write for 'content' admins) ----------

export async function fetchAllCoursesFull(): Promise<Course[]> {
  const [{ data: courseRows }, { data: lessonRows }, { data: quizRows }, { data: faRows }] =
    await Promise.all([
      loadCourseRows(),
      supabase!.from('lessons').select('*').order('position', { ascending: true }),
      supabase!.from('quizzes').select('*').order('position', { ascending: true }),
      supabase!
        .from('final_assessment_questions')
        .select('*')
        .order('position', { ascending: true }),
    ])

  if (!courseRows) return []

  const quizzesByLesson = new Map<string, any[]>()
  ;(quizRows || []).forEach((q: any) => {
    const list = quizzesByLesson.get(q.lesson_id) || []
    list.push(q)
    quizzesByLesson.set(q.lesson_id, list)
  })

  return courseRows.map((c: any) => {
    const lessons = (lessonRows || [])
      .filter((l: any) => l.course_id === c.id)
      .map((l: any) => ({
        id: l.id,
        title: l.title,
        videoUrl: l.video_url ?? undefined,
        content: l.content,
        practicalExample: l.practical_example,
        photos: l.photos || [],
        resources: l.resources || [],
        quizzes: (quizzesByLesson.get(l.id) || []).map((q: any) => ({
          id: q.id,
          question: q.question,
          options: q.options,
          correctIndex: q.correct_index,
          explanation: q.explanation,
        })),
      }))

    const finalAssessment = (faRows || [])
      .filter((q: any) => q.course_id === c.id)
      .map((q: any) => ({
        id: q.id,
        question: q.question,
        options: q.options,
        correctIndex: q.correct_index,
        explanation: q.explanation,
      }))

    return {
      id: c.id,
      title: c.title,
      category: c.category,
      description: c.description || '',
      isDemo: false,
      lessons,
      finalAssessment,
    }
  })
}

// Courses are shown in the order admins chose (sort_order), oldest first for
// ties. If the sort_order column hasn't been added yet (add-course-ordering.sql
// not run), fall back to creation order instead of showing no courses at all.
async function loadCourseRows() {
  const ordered = await supabase!
    .from('courses')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
  if (!ordered.error) return ordered
  return supabase!.from('courses').select('*').order('created_at', { ascending: true })
}

// Saves a new display order: the first id in the list is shown first.
export async function reorderCourses(orderedIds: string[]): Promise<{ ok: boolean; error?: string }> {
  const results = await Promise.all(
    orderedIds.map((id, index) => supabase!.from('courses').update({ sort_order: index }).eq('id', id))
  )
  const failed = results.find((r) => r.error)
  if (failed?.error) return { ok: false, error: failed.error.message }
  return { ok: true }
}

function slugify(title: string) {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') +
    '-' +
    Math.random().toString(36).slice(2, 7)
  )
}

export async function createCourse(data: {
  title: string
  category: string
  description: string
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const id = slugify(data.title)
  const { error } = await supabase!.from('courses').insert({
    id,
    title: data.title,
    category: data.category,
    description: data.description,
  })
  if (error) return { ok: false, error: error.message }
  return { ok: true, id }
}

export async function updateCourse(
  courseId: string,
  data: { title: string; category: string; description: string }
) {
  await supabase!
    .from('courses')
    .update({ title: data.title, category: data.category, description: data.description })
    .eq('id', courseId)
}

export async function deleteCourse(courseId: string) {
  await supabase!.from('courses').delete().eq('id', courseId)
}

export interface LessonFieldsInput {
  title: string
  content: string
  practicalExample: string
  videoUrl?: string
  photos: string[]
  resources: { name: string; url: string }[]
}

export async function createLesson(courseId: string, nextPosition: number, data: LessonFieldsInput) {
  const { data: lessonRow, error } = await supabase!
    .from('lessons')
    .insert({
      course_id: courseId,
      position: nextPosition,
      title: data.title,
      content: data.content,
      practical_example: data.practicalExample,
      video_url: data.videoUrl || null,
      photos: data.photos,
      resources: data.resources,
    })
    .select()
    .single()
  if (error || !lessonRow) return { ok: false as const, error: error?.message }
  return { ok: true as const, id: lessonRow.id as string }
}

export async function updateLessonFields(lessonId: string, data: LessonFieldsInput) {
  await supabase!
    .from('lessons')
    .update({
      title: data.title,
      content: data.content,
      practical_example: data.practicalExample,
      video_url: data.videoUrl || null,
      photos: data.photos,
      resources: data.resources,
    })
    .eq('id', lessonId)
}

export async function deleteLesson(lessonId: string) {
  await supabase!.from('lessons').delete().eq('id', lessonId)
}

export async function updateLessonPosition(lessonId: string, position: number) {
  await supabase!.from('lessons').update({ position }).eq('id', lessonId)
}

export interface QuestionInput {
  question: string
  options: string[]
  correctIndex: number
  explanation: string
}

// Lesson quiz questions (many per lesson, up to ~10)
export async function createLessonQuizQuestion(
  lessonId: string,
  nextPosition: number,
  data: QuestionInput
) {
  await supabase!.from('quizzes').insert({
    lesson_id: lessonId,
    position: nextPosition,
    question: data.question,
    options: data.options,
    correct_index: data.correctIndex,
    explanation: data.explanation,
  })
}

export async function updateLessonQuizQuestion(quizId: string, data: QuestionInput) {
  await supabase!
    .from('quizzes')
    .update({
      question: data.question,
      options: data.options,
      correct_index: data.correctIndex,
      explanation: data.explanation,
    })
    .eq('id', quizId)
}

export async function deleteLessonQuizQuestion(quizId: string) {
  await supabase!.from('quizzes').delete().eq('id', quizId)
}

// Final assessment questions (many per course, up to ~20)
export async function createFinalQuestion(courseId: string, nextPosition: number, data: QuestionInput) {
  await supabase!.from('final_assessment_questions').insert({
    course_id: courseId,
    position: nextPosition,
    question: data.question,
    options: data.options,
    correct_index: data.correctIndex,
    explanation: data.explanation,
  })
}

export async function updateFinalQuestion(questionId: string, data: QuestionInput) {
  await supabase!
    .from('final_assessment_questions')
    .update({
      question: data.question,
      options: data.options,
      correct_index: data.correctIndex,
      explanation: data.explanation,
    })
    .eq('id', questionId)
}

export async function deleteFinalQuestion(questionId: string) {
  await supabase!.from('final_assessment_questions').delete().eq('id', questionId)
}

// ---------- Learner account control (super admin only, enforced by RLS) ----------

export async function setLearnerDisabled(learnerId: string, disabled: boolean) {
  // Enabling clears the stored reason. The reference-reuse strike counts are
  // deliberately NOT reset (see add-cert-ref-abuse-guard.sql).
  await supabase!
    .from('learners')
    .update(disabled ? { is_disabled: true } : { is_disabled: false, disabled_reason: null, disabled_at: null })
    .eq('id', learnerId)
}

// Ban: the account is locked with a message at login and the phone number can
// never be registered again. Unban lifts both.
export async function setLearnerBanned(
  learnerId: string,
  banned: boolean,
  reason?: string
): Promise<{ ok: boolean; error?: string }> {
  const { error } = banned
    ? await supabase!.rpc('admin_ban_learner', { p_id: learnerId, p_reason: reason || null })
    : await supabase!.rpc('admin_unban_learner', { p_id: learnerId })
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

// Delete: clears the learner's profile, progress, certificates requests,
// notes, feedback and photo at once.
export async function deleteLearnerPermanently(learnerId: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase!.rpc('admin_delete_learner', { p_id: learnerId })
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

// Erases accounts whose 30-day deletion period is over. Safe to call often.
export async function purgeExpiredDeletions() {
  await supabase!.rpc('purge_expired_deletions')
}

// ---------- Admin dashboard: certificates / users / analytics ----------

export interface AdminCertRequest {
  id: string
  courseId: string
  learnerId: string
  learnerName: string
  learnerPhone: string
  requestedAt: string
  status: 'pending' | 'issued' | 'rejected'
  transactionRef?: string
  issuedAt?: string
  certificateUrl?: string
  rejectionReason?: string
  rejectedAt?: string
  deletedAt?: string
}

export async function fetchAllCertRequestsAdmin(): Promise<AdminCertRequest[]> {
  const { data, error } = await supabase!
    .from('certificate_requests')
    .select('*, learners(full_name, phone)')
    .order('requested_at', { ascending: false })
  if (error || !data) return []
  return data.map((row: any) => ({
    id: row.id,
    courseId: row.course_id,
    learnerId: row.learner_id,
    learnerName: row.learners?.full_name ?? 'Unknown',
    learnerPhone: row.learners?.phone ?? '',
    requestedAt: row.requested_at,
    status: row.status,
    transactionRef: row.transaction_ref ?? undefined,
    issuedAt: row.issued_at ?? undefined,
    certificateUrl: row.certificate_url ?? undefined,
    rejectionReason: row.rejection_reason ?? undefined,
    rejectedAt: row.rejected_at ?? undefined,
    deletedAt: row.deleted_at ?? undefined,
  }))
}

// Admin rejects a still-pending request (e.g. fake or reused payment
// reference). The learner sees a "contact TeachPro Admin" notice and may
// submit a new request. The rejected reference stays blocked from reuse.
export async function rejectCertificateRemote(
  requestId: string,
  adminId: string,
  reason?: string
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase!
    .from('certificate_requests')
    .update({
      status: 'rejected',
      rejected_at: new Date().toISOString(),
      rejected_by: adminId,
      rejection_reason: reason?.trim() || null,
    })
    .eq('id', requestId)
    .eq('status', 'pending')
    .select('id')
  if (error) return { ok: false, error: error.message }
  if (!data || data.length === 0) {
    return { ok: false, error: 'This request is no longer pending.' }
  }
  return { ok: true }
}

// "Delete" a rejected request: it disappears from the admin Rejected page but
// the row stays in the database, so its reference can never be used again.
export async function deleteRejectedCertificateRemote(
  requestId: string
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase!
    .from('certificate_requests')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', requestId)
    .eq('status', 'rejected')
    .select('id')
  if (error) return { ok: false, error: error.message }
  if (!data || data.length === 0) return { ok: false, error: 'Only rejected requests can be deleted.' }
  return { ok: true }
}

export async function markCertificateIssuedRemote(
  requestId: string,
  adminId: string,
  certificateUrl: string
) {
  await supabase!
    .from('certificate_requests')
    .update({
      status: 'issued',
      issued_at: new Date().toISOString(),
      issued_by: adminId,
      certificate_url: certificateUrl,
    })
    .eq('id', requestId)
}

export interface AdminLearnerRow {
  id: string
  fullName: string
  email: string
  phone?: string
  school: string
  country: string
  createdAt: string
  isDisabled: boolean
  accountStatus: 'active' | 'suspended' | 'banned' | 'pending_deletion'
  banReason?: string
  disabledReason?: string
  deletionScheduledFor?: string
}

export async function fetchAllLearnersAdmin(): Promise<AdminLearnerRow[]> {
  const { data, error } = await supabase!
    .from('learners')
    .select('*')
    .order('created_at', { ascending: false })
  if (error || !data) return []
  return data.map((row: any) => ({
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone ?? undefined,
    school: row.school,
    country: row.country,
    createdAt: row.created_at,
    isDisabled: row.is_disabled ?? false,
    accountStatus: row.account_status ?? 'active',
    banReason: row.ban_reason ?? undefined,
    disabledReason: row.disabled_reason ?? undefined,
    deletionScheduledFor: row.deletion_scheduled_for ?? undefined,
  }))
}

export interface AdminEnrollmentRow {
  learnerId: string
  courseId: string
  completed: boolean
  enrolledAt: string
}

export async function fetchAllEnrollmentsAdmin(): Promise<AdminEnrollmentRow[]> {
  const { data, error } = await supabase!
    .from('enrollments')
    .select('learner_id, course_id, completed, enrolled_at')
  if (error || !data) return []
  return data.map((row: any) => ({
    learnerId: row.learner_id,
    courseId: row.course_id,
    completed: row.completed,
    enrolledAt: row.enrolled_at,
  }))
}

// ---------- Admin account management (super_admin only) ----------
// Admins are created directly (name/email/password/role) via a database
// function, since the browser's public API key can never create auth
// accounts on its own -- see create_admin_account in supabase_schema.sql.

export interface AdminRow {
  id: string
  fullName: string
  email: string
  role: 'super_admin' | 'admin'
  permissions: string[]
  createdAt: string
}

export async function fetchAllAdmins(): Promise<AdminRow[]> {
  const { data, error } = await supabase!.from('admins').select('*').order('created_at', { ascending: true })
  if (error || !data) return []
  return data.map((row: any) => ({
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    permissions: row.permissions || [],
    createdAt: row.created_at,
  }))
}

export async function createAdminAccount(
  fullName: string,
  email: string,
  password: string,
  role: 'admin' | 'super_admin',
  permissions: string[]
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase!.rpc('create_admin_account', {
    p_full_name: fullName,
    p_email: email,
    p_password: password,
    p_role: role,
    p_permissions: permissions,
  })
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function updateAdminRole(
  adminId: string,
  role: 'admin' | 'super_admin',
  permissions: string[]
) {
  await supabase!.from('admins').update({ role, permissions }).eq('id', adminId)
}

export async function removeAdmin(adminId: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase!.rpc('remove_admin_account', { p_admin_id: adminId })
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}
