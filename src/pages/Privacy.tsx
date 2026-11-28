import { Link } from 'react-router-dom'
import TopBar from '../components/TopBar'

export default function Privacy() {
  return (
    <div className="pb-24">
      <TopBar title="Privacy Policy" back />
      <div className="px-4 py-4 space-y-4 text-sm text-gray-700 leading-relaxed">
        <p className="text-xs text-gray-400">Last updated: November 2026</p>

        <p>
          This Privacy Policy explains what information TeachPro collects, why, and how it's
          protected.
        </p>

        <div>
          <h3 className="font-semibold text-navy mb-1">Information we collect</h3>
          <p>
            When you register, we collect your full name, phone number, date of birth, country,
            and school. As you use the app, we also store your course enrollments, completed
            lessons, quiz scores, final assessment results, and any certificate requests you
            submit. If you choose to add one, we store a profile photo.
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-navy mb-1">Why we collect it</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>Your phone number is your login identifier and is also used, together with your date of birth, to verify your identity if you ever need to reset your password.</li>
            <li>Your date of birth is used only for that password-recovery check — it is not shared or displayed elsewhere in the app.</li>
            <li>Course and quiz data is used to track your progress, enforce lesson pacing, and determine certificate eligibility.</li>
            <li>Certificate requests, including payment transaction references, are used solely to let an administrator confirm your payment and issue your certificate.</li>
          </ul>
        </div>

        <div>
          <h3 className="font-semibold text-navy mb-1">Who can see your information</h3>
          <p>
            Administrators can see your profile details, course progress, and certificate requests
            in order to run the platform, confirm payments, and provide support. Your information
            is never sold, and it is not shared with outside advertisers or third parties for
            marketing purposes.
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-navy mb-1">How your information is stored</h3>
          <p>
            Your data is stored in a secured cloud database with access controls that restrict
            each learner to their own records, and restrict administrative access to authorized
            admin accounts only. Profile photos are compressed before upload and stored in secured
            cloud storage.
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-navy mb-1">Password security</h3>
          <p>
            Your password is never stored in readable form — it's stored using industry-standard
            one-way encryption (hashing), so even TeachPro's own administrators cannot view it.
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-navy mb-1">Your choices</h3>
          <p>
            You can update most of your profile details at any time from the Profile screen. To
            request a full copy of your data, contact an administrator at +231 88 852 4563.
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-navy mb-1">Suspending or deleting your account</h3>
          <p>You control your account and can close it yourself from Account Settings:</p>
          <ul className="list-disc pl-5 space-y-1 mt-2">
            <li>
              <strong>Suspend:</strong> you are logged out, but we keep all your data. Logging in
              again reactivates your account at any time.
            </li>
            <li>
              <strong>Delete permanently:</strong> we permanently erase your profile, profile
              photo, enrollments, lesson progress, quiz scores, final assessment results, notes,
              course feedback and certificate requests <strong>30 days</strong> after you confirm.
              During those 30 days your data is kept only so that you can change your mind: log in
              and cancel the deletion and nothing is lost. After 30 days the data cannot be
              recovered.
            </li>
          </ul>
          <Link
            to="/account-settings"
            className="inline-block mt-3 text-sm font-semibold text-red-600 underline"
          >
            Go to Account Settings to suspend or delete your account
          </Link>
        </div>

        <div>
          <h3 className="font-semibold text-navy mb-1">Data deleted by an administrator</h3>
          <p>
            If an administrator deletes your account, for example for breaking the Terms &
            Conditions, the same data is erased immediately rather than after 30 days.
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-navy mb-1">What we keep after deletion</h3>
          <p>
            Once your data is erased we do not keep your profile, progress or certificate
            requests. The one exception is a banned account: so that a ban cannot be avoided by
            registering again, we keep the banned phone number and the reason for the ban on a
            restricted list that only super administrators can see. We keep nothing else about a
            banned person. Certificates already issued and paid for outside the app, for example
            by Mobile Money, may remain in the records of the administration.
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-navy mb-1">Changes to this policy</h3>
          <p>
            This policy may be updated as the platform evolves. Material changes will be reflected
            here with an updated date.
          </p>
        </div>
      </div>
    </div>
  )
}
