import { useEffect, useMemo, useState } from 'react'
import type { ChangeEvent } from 'react'
import './App.css'
import {
  initialState,
  mockJobs,
  resumeKeywords,
  resumeTemplates,
  STORAGE_KEY,
} from './appData'
import type {
  AITool,
  Application,
  ApplicationStatus,
  ExperienceLevel,
  Job,
  JobExtraction,
  OpportunityType,
  PersistedState,
  ResumeVersion,
  SearchSite,
} from './appData'

const formatDate = (date: Date) =>
  new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
  }).format(date)

// This just checks which known skills are present inside the resume text.
const extractSkills = (text: string) =>
  resumeKeywords.filter((skill) =>
    text.toLowerCase().includes(skill.toLowerCase()),
  )

// Simple job match score based on matching skills.
const coverageForJob = (job: Job, candidateSkills: string[]) => {
  const matchedSkills = job.skills.filter((skill) => candidateSkills.includes(skill))
  const missingSkills = job.skills.filter((skill) => !candidateSkills.includes(skill))
  const denominator = job.skills.length || 1
  const score = Math.round((matchedSkills.length / denominator) * 100)

  return { matchedSkills, missingSkills, score }
}

const buildFallbackCoverLetter = (job: Job, name: string, skills: string[]) => {
  const topSkills = skills.slice(0, 3).join(', ') || 'frontend product development'

  return `Dear Hiring Manager,

I am applying for the ${job.title} role at ${job.company}. My recent work with ${topSkills} aligns well with your need for someone who can ${job.description.toLowerCase()}

Best,
${name}`
}

const buildFallbackInterviewPrep = (job: Job) =>
  [
    `1. Walk me through a project where you used ${job.skills[0] ?? 'your core skill'} in a real product.`,
    `2. Why are you interested in the ${job.title} role at ${job.company}?`,
    `3. How would you handle the main responsibility: ${job.description.slice(0, 120)}...`,
    `4. Which of these skills are your strongest: ${job.skills.join(', ')}?`,
  ].join('\n')

const buildFallbackResumeTips = (job: Job, skills: string[]) => {
  const missing = job.skills.filter((skill) => !skills.includes(skill))

  return [
    '1. Add 2 measurable project outcomes near the top of your resume.',
    `2. Highlight matching stack terms: ${job.skills.slice(0, 4).join(', ')}.`,
    `3. Fill these visible gaps if possible: ${missing.length > 0 ? missing.join(', ') : 'no major gaps for this role'}.`,
    '4. Keep one project bullet focused on impact, speed, or scale.',
  ].join('\n')
}

const buildFallbackCompanySummary = (job: Job) =>
  `${job.company} appears to be hiring for a ${job.title} who can contribute quickly, collaborate well, and work on ${job.description.toLowerCase()}`

// Build a search URL for the selected website.
const buildSearchUrl = (
  site: SearchSite,
  role: string,
  location: string,
  experienceLevel: ExperienceLevel,
  opportunityType: OpportunityType,
) => {
  const roleBase =
    opportunityType === 'internship'
      ? `${role.trim()} internship`
      : opportunityType === 'apprenticeship'
        ? `${role.trim()} apprentice`
        : role.trim()
  const roleWithExperience =
    experienceLevel === 'any' ? roleBase : `${roleBase} ${experienceLevel}`
  const encodedRole = encodeURIComponent(roleWithExperience)
  const encodedLocation = encodeURIComponent(location.trim())

  if (site === 'linkedin') {
    return `https://www.linkedin.com/jobs/search/?keywords=${encodedRole}&location=${encodedLocation}`
  }

  if (site === 'naukri') {
    const rolePart = roleWithExperience.toLowerCase().replace(/\s+/g, '-')
    const locationPart = location.trim().toLowerCase().replace(/\s+/g, '-')
    return `https://www.naukri.com/${rolePart}-jobs-in-${locationPart}`
  }

  return `https://in.indeed.com/jobs?q=${encodedRole}&l=${encodedLocation}`
}

const getExtensionChrome = () => window.chrome

// Read saved data so the popup remembers the user's last state.
const readStoredState = async (): Promise<PersistedState | null> => {
  const extensionChrome = getExtensionChrome()

  if (extensionChrome?.storage?.local) {
    const result = await extensionChrome.storage.local.get(STORAGE_KEY)
    return (result[STORAGE_KEY] as PersistedState | undefined) ?? null
  }

  const raw = localStorage.getItem(STORAGE_KEY)
  return raw ? (JSON.parse(raw) as PersistedState) : null
}

const writeStoredState = async (state: PersistedState) => {
  const extensionChrome = getExtensionChrome()

  if (extensionChrome?.storage?.local) {
    await extensionChrome.storage.local.set({ [STORAGE_KEY]: state })
    return
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

const readPublicConfig = async () => {
  try {
    const response = await fetch('/app-config.json')
    if (!response.ok) {
      return null
    }

    return (await response.json()) as { backendUrl?: string }
  } catch {
    return null
  }
}

// This reads the current job page and picks common fields like title and company.
const extractCurrentJob = async (): Promise<JobExtraction | null> => {
  const extensionChrome = getExtensionChrome()

  if (!extensionChrome?.tabs || !extensionChrome.scripting) {
    return null
  }

  const tabs = await extensionChrome.tabs.query({
    active: true,
    currentWindow: true,
  })
  const activeTab = tabs[0]

  if (!activeTab?.id || !activeTab.url?.startsWith('http')) {
    return null
  }

  const [{ result }] = await extensionChrome.scripting.executeScript({
    target: { tabId: activeTab.id },
    func: (keywords: string[]) => {
      const pickText = (selectors: string[]) => {
        for (const selector of selectors) {
          const elements = Array.from(document.querySelectorAll(selector))
          for (const element of elements) {
            const text = element.textContent?.replace(/\s+/g, ' ').trim()
            if (text && text.length > 1) {
              return text
            }
          }
        }
        return ''
      }

      const config = (() => {
        const hostname = window.location.hostname

        if (hostname.includes('linkedin.com')) {
          return {
            title: ['.job-details-jobs-unified-top-card__job-title', '.top-card-layout__title', 'h1'],
            company: ['.job-details-jobs-unified-top-card__company-name', '.topcard__org-name-link'],
            location: ['.job-details-jobs-unified-top-card__primary-description-container', '.topcard__flavor--bullet'],
            description: ['.jobs-description__container', '.show-more-less-html__markup', 'main'],
          }
        }

        if (hostname.includes('naukri.com')) {
          return {
            title: ['.styles_jd-header-title__rZwM1', '.jd-header-title', 'h1'],
            company: ['.styles_jd-header-comp-name__MvqAI', '.jd-header-comp-name'],
            location: ['.styles_jhc__location__W_pVs', '.styles_jhc__loc___Du2H'],
            description: ['.styles_JDC__dang-inner-html', '.job-desc', 'main'],
          }
        }

        if (hostname.includes('indeed.com')) {
          return {
            title: ['.jobsearch-JobInfoHeader-title', 'h1'],
            company: ['.jobsearch-InlineCompanyRating div:first-child', '[data-company-name="true"]'],
            location: ['.jobsearch-JobInfoHeader-subtitle div', '[data-testid="inlineHeader-companyLocation"]'],
            description: ['#jobDescriptionText', 'main'],
          }
        }

        return {
          title: ['h1', '[data-job-title]', '.job-title'],
          company: ['[data-company-name]', '.company', '.employer'],
          location: ['[data-job-location]', '.location'],
          description: ['[data-job-description]', '.job-description', 'main'],
        }
      })()

      const title = pickText(config.title) || document.title
      const company = pickText(config.company)
      const location = pickText(config.location)
      const description = pickText(config.description)
      const inferredSkills = keywords.filter((skill) =>
        description.toLowerCase().includes(skill.toLowerCase()),
      )

      return {
        title,
        company,
        location,
        description: description.slice(0, 5000),
        url: window.location.href,
        inferredSkills,
      }
    },
    args: [resumeKeywords],
  })

  const extracted = result as (JobExtraction & { inferredSkills?: string[] }) | null
  return extracted
    ? {
        title: extracted.title,
        company: extracted.company,
        location: extracted.location,
        description: extracted.description,
        url: extracted.url,
      }
    : null
}

function App() {
  // Main popup state
  const [candidateName, setCandidateName] = useState(initialState.candidateName)
  const [resumeText, setResumeText] = useState(initialState.resumeText)
  const [resumeFileName, setResumeFileName] = useState(initialState.resumeFileName)
  const [selectedJobId, setSelectedJobId] = useState<number>(mockJobs[0].id)
  const [applications, setApplications] = useState<Application[]>(initialState.applications)
  const [backendUrl, setBackendUrl] = useState(initialState.backendUrl)
  const [detectedJob, setDetectedJob] = useState<Job | null>(initialState.detectedJob)
  const [generated, setGenerated] = useState<Record<AITool, string>>(initialState.generated)
  const [searchRole, setSearchRole] = useState(initialState.searchRole)
  const [searchLocation, setSearchLocation] = useState(initialState.searchLocation)
  const [searchSite, setSearchSite] = useState<SearchSite>(initialState.searchSite)
  const [preferredSites, setPreferredSites] = useState<SearchSite[]>(initialState.preferredSites)
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    initialState.experienceLevel,
  )
  const [opportunityType, setOpportunityType] = useState<OpportunityType>(
    initialState.opportunityType,
  )
  const [resumeVersion, setResumeVersion] = useState<ResumeVersion>(initialState.resumeVersion)
  const [activeTool, setActiveTool] = useState<AITool>('coverLetter')
  const [detectionStatus, setDetectionStatus] = useState('Open a job page and click Detect job')
  const [generationStatus, setGenerationStatus] = useState('Ready')
  const [isGenerating, setIsGenerating] = useState(false)
  const [isHydrated, setIsHydrated] = useState(false)
  const [searchStatus, setSearchStatus] = useState('Choose role, location, and site')

  const candidateSkills = useMemo(() => extractSkills(resumeText), [resumeText])

  const jobs = useMemo(() => {
    if (!detectedJob) {
      return mockJobs
    }

    return [detectedJob, ...mockJobs.filter((job) => job.id !== detectedJob.id)]
  }, [detectedJob])

  const rankedJobs = useMemo(
    () =>
      jobs
        .map((job) => ({
          ...job,
          ...coverageForJob(job, candidateSkills),
        }))
        .sort((a, b) => {
          if (a.source !== b.source) {
            return a.source === 'detected' ? -1 : 1
          }
          return b.score - a.score
        }),
    [candidateSkills, jobs],
  )

  const selectedJob = rankedJobs.find((job) => job.id === selectedJobId) ?? rankedJobs[0]
  const selectedApplication = applications.find((item) => item.jobId === selectedJob.id)

  // Load saved popup data once when the extension opens.
  useEffect(() => {
    let isMounted = true

    Promise.all([readStoredState(), readPublicConfig()])
      .then(([stored, config]) => {
        if (config?.backendUrl && isMounted) {
          setBackendUrl(config.backendUrl)
        }

        if (!stored || !isMounted) {
          return
        }

        setCandidateName(stored.candidateName ?? initialState.candidateName)
        setResumeText(stored.resumeText ?? initialState.resumeText)
        setResumeFileName(stored.resumeFileName ?? initialState.resumeFileName)
        setBackendUrl(
          stored.backendUrl ?? config?.backendUrl ?? initialState.backendUrl,
        )
        setApplications(stored.applications ?? initialState.applications)
        setDetectedJob(stored.detectedJob ?? initialState.detectedJob)
        setGenerated(stored.generated ?? initialState.generated)
        setSearchRole(stored.searchRole ?? initialState.searchRole)
        setSearchLocation(stored.searchLocation ?? initialState.searchLocation)
        setSearchSite(stored.searchSite ?? initialState.searchSite)
        setPreferredSites(stored.preferredSites ?? initialState.preferredSites)
        setExperienceLevel(stored.experienceLevel ?? initialState.experienceLevel)
        setOpportunityType(stored.opportunityType ?? initialState.opportunityType)
        setResumeVersion(stored.resumeVersion ?? initialState.resumeVersion)
        if (stored.detectedJob) {
          setSelectedJobId(stored.detectedJob.id)
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsHydrated(true)
        }
      })

    return () => {
      isMounted = false
    }
  }, [])

  // Save the latest popup data whenever important fields change.
  useEffect(() => {
    if (!isHydrated) {
      return
    }

    void writeStoredState({
      candidateName,
      resumeText,
      resumeFileName,
      backendUrl,
      applications,
      detectedJob,
      generated,
      searchRole,
      searchLocation,
      searchSite,
      preferredSites,
      experienceLevel,
      opportunityType,
      resumeVersion,
    })
  }, [
    backendUrl,
    applications,
    candidateName,
    detectedJob,
    generated,
    isHydrated,
    resumeFileName,
    resumeText,
    searchLocation,
    searchRole,
    searchSite,
    preferredSites,
    experienceLevel,
    opportunityType,
    resumeVersion,
  ])

  // Keep default AI text ready even before the real backend call happens.
  useEffect(() => {
    if (!selectedJob) {
      return
    }

    setGenerated((current) => ({
      ...current,
      coverLetter:
        current.coverLetter || buildFallbackCoverLetter(selectedJob, candidateName, candidateSkills),
      interviewPrep: current.interviewPrep || buildFallbackInterviewPrep(selectedJob),
      resumeTips: current.resumeTips || buildFallbackResumeTips(selectedJob, candidateSkills),
      companySummary: current.companySummary || buildFallbackCompanySummary(selectedJob),
    }))
  }, [candidateName, candidateSkills, selectedJob])

  // When user changes resume version, load that template quickly.
  useEffect(() => {
    setResumeText(resumeTemplates[resumeVersion])
    setResumeFileName(`resume-${resumeVersion}.pdf`)
  }, [resumeVersion])

  const handleResumeUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      setResumeFileName(file.name)
    }
  }

  const updateApplication = (jobId: number, status: ApplicationStatus) => {
    setApplications((current) => {
      const existing = current.find((item) => item.jobId === jobId)

      if (existing) {
        return current.map((item) =>
          item.jobId === jobId
            ? {
                ...item,
                status,
                updatedAt: formatDate(new Date()),
                notes:
                  status === 'Applied'
                    ? 'Opened external apply page'
                    : status === 'Interviewing'
                      ? 'Recruiter callback received'
                      : item.notes,
              }
            : item,
        )
      }

      return [
        {
          id: current.length + 1,
          jobId,
          status,
          updatedAt: formatDate(new Date()),
          notes: status === 'Saved' ? 'Saved from popup' : 'Tracked from popup',
        },
        ...current,
      ]
    })
  }

  const handleDetectJob = async () => {
    setDetectionStatus('Detecting current page...')

    try {
      const extracted = await extractCurrentJob()
      if (!extracted?.title || !extracted.description) {
        setDetectionStatus('Job details not found on this page')
        return
      }

      const descriptionLower = extracted.description.toLowerCase()
      const detectedSkills = resumeKeywords.filter((skill) =>
        descriptionLower.includes(skill.toLowerCase()),
      )

      const nextJob: Job = {
        id: 999,
        title: extracted.title,
        company: extracted.company || 'Detected company',
        location: extracted.location || 'Location not found',
        type: 'Live page',
        salary: 'Not listed',
        skills: detectedSkills.length > 0 ? detectedSkills : ['Communication', 'Problem solving'],
        description: extracted.description,
        posted: 'Live tab',
        applyUrl: extracted.url,
        source: 'detected',
      }

      setDetectedJob(nextJob)
      setSelectedJobId(nextJob.id)
      setDetectionStatus('Current tab job detected and saved')
      setGenerated({
        coverLetter: buildFallbackCoverLetter(nextJob, candidateName, candidateSkills),
        interviewPrep: buildFallbackInterviewPrep(nextJob),
        resumeTips: buildFallbackResumeTips(nextJob, candidateSkills),
        companySummary: buildFallbackCompanySummary(nextJob),
      })
    } catch (error) {
      console.error(error)
      setDetectionStatus('Could not detect job details from this tab')
    }
  }

  // Open one or many job sites based on the selected filters.
  const handleSearchJobs = async () => {
    if (!searchRole.trim() || !searchLocation.trim()) {
      setSearchStatus('Enter both role and location')
      return
    }

    const sitesToOpen = preferredSites.length > 0 ? preferredSites : [searchSite]
    const extensionChrome = getExtensionChrome()

    try {
      for (const site of sitesToOpen) {
        const url = buildSearchUrl(
          site,
          searchRole,
          searchLocation,
          experienceLevel,
          opportunityType,
        )

        if (extensionChrome?.tabs?.create) {
          await extensionChrome.tabs.create({ url })
        } else {
          window.open(url, '_blank', 'noopener,noreferrer')
        }
      }

      const levelLabel = experienceLevel === 'any' ? 'all levels' : experienceLevel
      setSearchStatus(
        `Opened ${sitesToOpen.join(', ')} ${opportunityType} search for ${searchRole} (${levelLabel})`,
      )
    } catch (error) {
      console.error(error)
      setSearchStatus('Could not open search page')
    }
  }

  // Different buttons in the AI section use different prompts.
  const getAIPrompt = (tool: AITool) => {
    if (tool === 'interviewPrep') {
      return {
        instruction:
          'Generate interview preparation for this role. Give 6 likely questions and short answer guidance. Keep it concise and practical.',
        fallback: buildFallbackInterviewPrep(selectedJob),
      }
    }

    if (tool === 'resumeTips') {
      return {
        instruction:
          'Analyze the resume against the job and provide 6 specific resume improvement suggestions. Focus on missing keywords, project framing, and impact statements.',
        fallback: buildFallbackResumeTips(selectedJob, candidateSkills),
      }
    }

    if (tool === 'companySummary') {
      return {
        instruction:
          'Based only on this job description, summarize the company context, what they likely care about, and how the candidate should position themselves. Keep it short.',
        fallback: buildFallbackCompanySummary(selectedJob),
      }
    }

    return {
      instruction:
        'Write a concise, professional, tailored cover letter for this job application. Output only the final cover letter.',
      fallback: buildFallbackCoverLetter(selectedJob, candidateName, candidateSkills),
    }
  }

  // Send the selected task to our backend and show the returned text.
  const handleGenerateAI = async (tool: AITool) => {
    const { instruction, fallback } = getAIPrompt(tool)
    setActiveTool(tool)

    if (!backendUrl.trim()) {
      setGenerationStatus('Add your backend URL first')
      setGenerated((current) => ({ ...current, [tool]: fallback }))
      return
    }

    setIsGenerating(true)
    setGenerationStatus(`Generating ${tool}...`)

    try {
      const response = await fetch(`${backendUrl.trim().replace(/\/$/, '')}/api/ai/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tool,
          instruction,
          candidateName,
          candidateSkills,
          resumeText,
          job: {
            title: selectedJob.title,
            company: selectedJob.company,
            location: selectedJob.location,
            description: selectedJob.description,
          },
        }),
      })

      if (!response.ok) {
        throw new Error(`OpenAI request failed: ${response.status}`)
      }

      const data = (await response.json()) as { output?: string }
      const output = data.output?.trim() ?? ''

      if (!output) {
        throw new Error('No AI text returned')
      }

      setGenerated((current) => ({ ...current, [tool]: output }))
      setGenerationStatus(`${tool} ready`)
    } catch (error) {
      console.error(error)
      setGenerated((current) => ({ ...current, [tool]: fallback }))
      setGenerationStatus(`AI failed, fallback ${tool} shown`)
    } finally {
      setIsGenerating(false)
    }
  }

  const trackerItems = applications
    .map((item) => ({
      ...item,
      job: jobs.find((job) => job.id === item.jobId),
    }))
    .filter((item) => item.job)

  const activeOutput = generated[activeTool]
  const siteHint = detectedJob ? new URL(detectedJob.applyUrl).hostname : 'linkedin.com / naukri.com / indeed.com'
  const togglePreferredSite = (site: SearchSite) => {
    setPreferredSites((current) =>
      current.includes(site) ? current.filter((item) => item !== site) : [...current, site],
    )
  }

  return (
    <div className="popup-shell">
      <header className="popup-header">
        <div>
          <p className="eyebrow">Chrome extension</p>
          <h1>JobCopilot</h1>
        </div>
        <span className="badge">AI Apply+</span>
      </header>

      <section className="panel hero-panel">
        <div className="hero-copy">
          <p className="hero-title">Persistent job copilot inside your browser</p>
          <p className="hero-subtitle">
            Detect jobs from {siteHint}, save tracker data, and generate AI help for the selected role.
          </p>
        </div>
        <div className="metric-row">
          <article>
            <strong>{candidateSkills.length}</strong>
            <span>skills found</span>
          </article>
          <article>
            <strong>{selectedJob.score}%</strong>
            <span>job match</span>
          </article>
          <article>
            <strong>{applications.length}</strong>
            <span>stored items</span>
          </article>
        </div>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="eyebrow">Job Search</p>
            <h2>Launch search pages</h2>
          </div>
          <span className="muted">{searchSite}</span>
        </div>

        <div className="search-grid">
          <label className="field">
            <span>Role</span>
            <input
              value={searchRole}
              placeholder="Frontend Developer"
              onChange={(event) => setSearchRole(event.target.value)}
            />
          </label>

          <label className="field">
            <span>Location</span>
            <input
              value={searchLocation}
              placeholder="Bengaluru"
              onChange={(event) => setSearchLocation(event.target.value)}
            />
          </label>
        </div>

        <label className="field">
          <span>Site</span>
          <select
            value={searchSite}
            onChange={(event) => setSearchSite(event.target.value as SearchSite)}
          >
            <option value="linkedin">LinkedIn</option>
            <option value="naukri">Naukri</option>
            <option value="indeed">Indeed</option>
          </select>
        </label>

        <div className="field">
          <span>Preferred sites</span>
          <div className="tool-grid">
            {(['linkedin', 'naukri', 'indeed'] as SearchSite[]).map((site) => (
              <button
                key={site}
                type="button"
                className={`tool-chip ${preferredSites.includes(site) ? 'active' : ''}`}
                onClick={() => togglePreferredSite(site)}
              >
                {site}
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span>Experience level</span>
          <select
            value={experienceLevel}
            onChange={(event) => setExperienceLevel(event.target.value as ExperienceLevel)}
          >
            <option value="any">Any</option>
            <option value="fresher">Fresher</option>
            <option value="experienced">Experienced</option>
          </select>
        </label>

        <label className="field">
          <span>Opportunity type</span>
          <select
            value={opportunityType}
            onChange={(event) => setOpportunityType(event.target.value as OpportunityType)}
          >
            <option value="job">Job</option>
            <option value="internship">Internship</option>
            <option value="apprenticeship">Apprentice</option>
          </select>
        </label>

        <div className="action-row">
          <button type="button" onClick={handleSearchJobs}>
            Search jobs
          </button>
        </div>
        <p className="info-text">{searchStatus}</p>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="eyebrow">Live Job Detection</p>
            <h2>{detectedJob ? detectedJob.title : 'No live job selected'}</h2>
          </div>
          <button type="button" className="ghost-button" onClick={handleDetectJob}>
            Detect job
          </button>
        </div>
        <p className="info-text">{detectionStatus}</p>
        {detectedJob ? (
          <div className="detected-card">
            <strong>{detectedJob.company}</strong>
            <p>{detectedJob.location}</p>
            <p className="job-description">{detectedJob.description.slice(0, 220)}...</p>
          </div>
        ) : null}
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="eyebrow">Profile</p>
            <h2>{candidateName}</h2>
          </div>
          <label className="upload-chip">
            <span>{resumeFileName}</span>
            <input type="file" accept=".pdf,.doc,.docx" onChange={handleResumeUpload} />
          </label>
        </div>

        <label className="field">
          <span>Name</span>
          <input value={candidateName} onChange={(event) => setCandidateName(event.target.value)} />
        </label>

        <label className="field">
          <span>Resume version</span>
          <select
            value={resumeVersion}
            onChange={(event) => setResumeVersion(event.target.value as ResumeVersion)}
          >
            <option value="frontend">Frontend</option>
            <option value="fullstack">Fullstack</option>
            <option value="internship">Internship</option>
          </select>
        </label>

        <label className="field">
          <span>Backend URL</span>
          <input
            value={backendUrl}
            placeholder="http://localhost:8787"
            onChange={(event) => setBackendUrl(event.target.value)}
          />
        </label>

        <label className="field">
          <span>Resume text</span>
          <textarea
            rows={6}
            value={resumeText}
            onChange={(event) => setResumeText(event.target.value)}
          />
        </label>

        <div className="skill-list">
          {candidateSkills.map((skill) => (
            <span key={skill}>{skill}</span>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="eyebrow">Job Matches</p>
            <h2>Available roles</h2>
          </div>
          <span className="muted">{rankedJobs.length} ranked</span>
        </div>

        <div className="job-list">
          {rankedJobs.map((job) => (
            <button
              key={job.id}
              type="button"
              className={`job-item ${selectedJob.id === job.id ? 'active' : ''}`}
              onClick={() => setSelectedJobId(job.id)}
            >
              <div className="job-top">
                <div>
                  <strong>{job.title}</strong>
                  <p>{job.company}</p>
                </div>
                <span>{job.score}%</span>
              </div>
              <p className="job-meta">
                {job.location} | {job.type} | {job.source === 'detected' ? 'Current tab' : job.salary}
              </p>
            </button>
          ))}
        </div>
      </section>

      <section className="panel focus-panel">
        <div className="section-head">
          <div>
            <p className="eyebrow">Selected Role</p>
            <h2>{selectedJob.title}</h2>
          </div>
          <span className="status-pill">{selectedApplication?.status ?? 'Ready'}</span>
        </div>

        <p className="job-description">{selectedJob.description}</p>

        <div className="mini-grid">
          <article>
            <span className="mini-label">Matched skills</span>
            <strong>{selectedJob.matchedSkills.length}</strong>
          </article>
          <article>
            <span className="mini-label">Missing skills</span>
            <strong>{selectedJob.missingSkills.length}</strong>
          </article>
        </div>

        <div className="skill-list compact">
          {selectedJob.skills.map((skill) => (
            <span key={skill}>{skill}</span>
          ))}
        </div>

        <div className="action-row">
          <button type="button" onClick={() => updateApplication(selectedJob.id, 'Saved')}>
            Save
          </button>
          <button type="button" onClick={() => updateApplication(selectedJob.id, 'Applied')}>
            Mark applied
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => updateApplication(selectedJob.id, 'Interviewing')}
          >
            Interviewing
          </button>
        </div>

        <div className="action-row">
          <a className="action-link" href={selectedJob.applyUrl} target="_blank" rel="noreferrer">
            Open job page
          </a>
        </div>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="eyebrow">AI Workspace</p>
            <h2>{activeTool}</h2>
          </div>
          <button
            type="button"
            className="ghost-button"
            onClick={() => navigator.clipboard.writeText(activeOutput)}
          >
            Copy output
          </button>
        </div>

        <div className="tool-grid">
          <button
            type="button"
            className={`tool-chip ${activeTool === 'coverLetter' ? 'active' : ''}`}
            onClick={() => {
              setActiveTool('coverLetter')
              void handleGenerateAI('coverLetter')
            }}
            disabled={isGenerating}
          >
            Cover letter
          </button>
          <button
            type="button"
            className={`tool-chip ${activeTool === 'interviewPrep' ? 'active' : ''}`}
            onClick={() => {
              setActiveTool('interviewPrep')
              void handleGenerateAI('interviewPrep')
            }}
            disabled={isGenerating}
          >
            Interview prep
          </button>
          <button
            type="button"
            className={`tool-chip ${activeTool === 'resumeTips' ? 'active' : ''}`}
            onClick={() => {
              setActiveTool('resumeTips')
              void handleGenerateAI('resumeTips')
            }}
            disabled={isGenerating}
          >
            Resume tips
          </button>
          <button
            type="button"
            className={`tool-chip ${activeTool === 'companySummary' ? 'active' : ''}`}
            onClick={() => {
              setActiveTool('companySummary')
              void handleGenerateAI('companySummary')
            }}
            disabled={isGenerating}
          >
            Company summary
          </button>
        </div>

        <p className="info-text">{generationStatus}</p>
        <pre>{activeOutput}</pre>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="eyebrow">Tracker</p>
            <h2>Recent activity</h2>
          </div>
          <span className="muted">stored in browser</span>
        </div>

        <div className="tracker-list">
          {trackerItems.map((item) => (
            <article key={item.id} className="tracker-item">
              <div>
                <strong>{item.job?.title}</strong>
                <p>{item.job?.company}</p>
              </div>
              <div className="tracker-meta">
                <span>{item.status}</span>
                <small>{item.updatedAt}</small>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

export default App
