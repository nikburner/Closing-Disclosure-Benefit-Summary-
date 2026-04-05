import { useState } from 'react'
import UploadPage from './UploadPage'
import BenefitSummary from './BenefitSummary'

function App() {
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const handleUpload = async (file) => {
    setLoading(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('pdf', file)
      const res = await fetch('/api/extract', {
        method: 'POST',
        body: formData,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Extraction failed')
      }
      const data = await res.json()
      setResults(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen">
      {!results ? (
        <UploadPage onUpload={handleUpload} loading={loading} error={error} />
      ) : (
        <BenefitSummary data={results} onReset={() => setResults(null)} />
      )}
    </div>
  )
}

export default App
