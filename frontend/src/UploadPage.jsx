import { useRef, useState } from 'react'

export default function UploadPage({ onUpload, loading, error }) {
  const fileRef = useRef(null)
  const [dragOver, setDragOver] = useState(false)
  const [fileName, setFileName] = useState(null)

  const handleFile = (file) => {
    if (file && file.type === 'application/pdf') {
      setFileName(file.name)
      onUpload(file)
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F9FC] dot-pattern relative">
      {/* Top accent line */}
      <div className="h-1 bg-blue-500 w-full fixed top-0 left-0 z-50" />

      <div className="flex items-center justify-center min-h-screen px-4">
        <div className="w-full max-w-xl animate-fade-up">
          {/* Logo / Title */}
          <div className="text-center mb-10">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-500/10 mb-5">
              <svg className="w-8 h-8 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
              </svg>
            </div>
            <h1 className="text-3xl font-bold text-slate-800 tracking-tight">
              <span className="text-blue-600">Closing</span>{' '}
              <span className="text-blue-500">Disclosure</span>
            </h1>
            <p className="text-base text-slate-400 mt-2 font-light">
              Benefit Summary Analyzer
            </p>
          </div>

          {/* Upload Card */}
          <div className="glass-card p-1 animate-fade-up-delay-1">
            <div
              className={`border-2 border-dashed rounded-xl p-14 text-center cursor-pointer transition-all duration-300 ${
                dragOver
                  ? 'border-blue-400 bg-blue-50/50'
                  : 'border-slate-200 hover:border-blue-300 hover:bg-blue-50/30'
              }`}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                handleFile(e.dataTransfer.files[0])
              }}
            >
              <div className="flex justify-center mb-5">
                <div className={`w-14 h-14 rounded-full flex items-center justify-center ${
                  loading ? 'bg-blue-100' : 'bg-slate-100'
                }`}>
                  {loading ? (
                    <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <svg className="w-6 h-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                    </svg>
                  )}
                </div>
              </div>
              <p className="text-slate-700 font-semibold text-base">
                {loading ? 'Analyzing document...' : 'Drop your Closing Disclosure PDF'}
              </p>
              <p className="text-slate-400 text-sm mt-1.5">
                or <span className="text-blue-500 font-medium">browse files</span>
              </p>
              {fileName && (
                <div className="mt-5 inline-flex items-center gap-2 bg-blue-50 text-blue-600 text-sm font-medium px-4 py-1.5 rounded-full">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  {fileName}
                </div>
              )}
              <input
                ref={fileRef}
                type="file"
                accept=".pdf"
                className="hidden"
                onChange={(e) => handleFile(e.target.files[0])}
              />
            </div>
          </div>


          {error && (
            <div className="mt-5 text-center bg-red-50 text-red-500 text-sm py-3 px-4 rounded-xl border border-red-100">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
