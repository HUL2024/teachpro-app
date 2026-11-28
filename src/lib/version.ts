// The app's version is stamped automatically by the GitHub Actions build
// (see .github/workflows/build-apk.yml): it becomes VITE_APP_VERSION here, the
// Android versionName, and the GitHub Release tag. Nothing to bump by hand.
// The fallback only applies to local/dev builds and other hosts (e.g. Vercel)
// that don't set it.
export const APP_VERSION: string = import.meta.env.VITE_APP_VERSION || '1.0-dev'

// "your-username/your-repo-name". The update checker uses it to look up the
// latest public release. Leave it blank to disable update checks.
export const GITHUB_REPO = 'HUL2024/teachpro-app'
