const REPO = process.env.GITHUB_REPO || 'HUL2024/teachpro-app'
const APK_URL = `https://github.com/${REPO}/releases/latest/download/app-debug.apk`

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method === 'GET') {
    const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
    const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY
    if (url && key) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 2000)
      try {
        await fetch(`${url}/rest/v1/rpc/log_app_download`, {
          method: 'POST',
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ p_source: 'web' }),
          signal: controller.signal,
        })
      } catch {
        // Never block the download
      } finally {
        clearTimeout(timer)
      }
    }
  }

  res.statusCode = 302
  res.setHeader('Location', APK_URL)
  res.end()
}
