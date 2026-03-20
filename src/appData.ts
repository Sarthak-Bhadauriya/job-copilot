export type JobSource = 'mock' | 'detected'
export type AITool = 'coverLetter' | 'interviewPrep' | 'resumeTips' | 'companySummary'
export type ApplicationStatus = 'Saved' | 'Applied' | 'Interviewing' | 'Offer'
export type SearchSite = 'linkedin' | 'naukri' | 'indeed'
export type ExperienceLevel = 'any' | 'fresher' | 'experienced'
export type OpportunityType = 'job' | 'internship' | 'apprenticeship'
export type ResumeVersion = 'frontend' | 'fullstack' | 'internship'

export type Job = {
  id: number
  title: string
  company: string
  location: string
  type: string
  salary: string
  skills: string[]
  description: string
  posted: string
  applyUrl: string
  source: JobSource
}

export type Application = {
  id: number
  jobId: number
  status: ApplicationStatus
  updatedAt: string
  notes: string
}

export type JobExtraction = {
  title: string
  company: string
  location: string
  description: string
  url: string
}

export type PersistedState = {
  candidateName: string
  resumeText: string
  resumeFileName: string
  backendUrl: string
  applications: Application[]
  detectedJob: Job | null
  generated: Record<AITool, string>
  searchRole: string
  searchLocation: string
  searchSite: SearchSite
  preferredSites: SearchSite[]
  experienceLevel: ExperienceLevel
  opportunityType: OpportunityType
  resumeVersion: ResumeVersion
}

export const STORAGE_KEY = 'jobcopilot-state'

export const resumeKeywords = [
  'React',
  'TypeScript',
  'JavaScript',
  'Node.js',
  'Express',
  'MongoDB',
  'PostgreSQL',
  'Tailwind',
  'Redux',
  'Next.js',
  'REST API',
  'Git',
  'Docker',
  'Figma',
  'Python',
]

export const mockJobs: Job[] = [
  {
    id: 1,
    title: 'Frontend Developer',
    company: 'NovaPixel',
    location: 'Bengaluru',
    type: 'Hybrid',
    salary: '8-12 LPA',
    skills: ['React', 'TypeScript', 'Tailwind', 'REST API', 'Git'],
    description:
      'Build user-facing dashboards, collaborate with design, and improve performance for a fast-moving SaaS product.',
    posted: '2 days ago',
    applyUrl: 'https://www.linkedin.com/jobs/',
    source: 'mock',
  },
  {
    id: 2,
    title: 'Full Stack Engineer',
    company: 'OrbitHire',
    location: 'Remote',
    type: 'Remote',
    salary: '10-16 LPA',
    skills: ['React', 'Node.js', 'Express', 'MongoDB', 'Docker'],
    description:
      'Own product features end-to-end, design APIs, and ship tools that support recruiters and candidates.',
    posted: 'Today',
    applyUrl: 'https://www.indeed.com/',
    source: 'mock',
  },
  {
    id: 3,
    title: 'Product UI Developer',
    company: 'Helio Labs',
    location: 'Hyderabad',
    type: 'On-site',
    salary: '7-10 LPA',
    skills: ['JavaScript', 'React', 'Figma', 'Tailwind', 'Git'],
    description:
      'Translate product ideas into polished interfaces and partner closely with PMs and researchers.',
    posted: '4 days ago',
    applyUrl: 'https://www.naukri.com/',
    source: 'mock',
  },
]

export const resumeTemplates: Record<ResumeVersion, string> = {
  frontend: `Sarthak Sharma
Frontend-focused developer with internship experience building responsive dashboards and web apps.
Built projects using React, TypeScript, JavaScript, Node.js, Express, MongoDB, Tailwind, REST API, and Git.
Worked on reusable UI components, authentication flows, form validation, and deployment.`,
  fullstack: `Sarthak Sharma
Full stack developer with experience shipping web applications from frontend UI to backend APIs.
Built projects using React, TypeScript, Node.js, Express, MongoDB, PostgreSQL, REST API, Docker, and Git.
Worked on authentication, CRUD systems, dashboards, API integration, and deployment workflows.`,
  internship: `Sarthak Sharma
Motivated fresher seeking internship opportunities in software development and frontend engineering.
Built academic and personal projects using React, JavaScript, TypeScript, Tailwind, Node.js, and Git.
Strong interest in learning fast, shipping practical features, and contributing to product teams.`,
}

export const defaultGenerated: Record<AITool, string> = {
  coverLetter: '',
  interviewPrep: '',
  resumeTips: '',
  companySummary: '',
}

export const initialApplications: Application[] = [
  {
    id: 1,
    jobId: 1,
    status: 'Interviewing',
    updatedAt: '18 Mar',
    notes: 'Round 2 on Monday',
  },
  {
    id: 2,
    jobId: 3,
    status: 'Saved',
    updatedAt: '19 Mar',
    notes: 'Portfolio tweak pending',
  },
]

export const initialState: PersistedState = {
  candidateName: 'Sarthak Sharma',
  resumeText: resumeTemplates.frontend,
  resumeFileName: 'resume-sarthak.pdf',
  backendUrl: 'http://localhost:8787',
  applications: initialApplications,
  detectedJob: null,
  generated: defaultGenerated,
  searchRole: 'Frontend Developer',
  searchLocation: 'Bengaluru',
  searchSite: 'linkedin',
  preferredSites: ['linkedin'],
  experienceLevel: 'any',
  opportunityType: 'job',
  resumeVersion: 'frontend',
}
