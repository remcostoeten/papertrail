/**
 * Conversion between Papertrail's `Resume` and the JSON Resume schema
 * (https://jsonresume.org/schema/, v1.0.0). DOM-free — pure data mapping.
 */
import { blankResume, migrate } from '@/core/state'
import { uid } from '@/shared/uid'
import type {
    ContactField,
    CustomSection,
    DetailEntry,
    EducationSection,
    ExperienceSection,
    LanguagesSection,
    MatrixSection,
    Resume,
    Section,
    SkillsSection,
    InterestsSection
} from '@/core/types'

export type JsonResumeLocation = {
    address?: string
    postalCode?: string
    city?: string
    countryCode?: string
    region?: string
}

export type JsonResumeProfile = {
    network?: string
    username?: string
    url?: string
}

export type JsonResumeBasics = {
    name?: string
    label?: string
    image?: string
    email?: string
    phone?: string
    url?: string
    summary?: string
    location?: JsonResumeLocation
    profiles?: JsonResumeProfile[]
}

export type JsonResumeWork = {
    name?: string
    position?: string
    url?: string
    startDate?: string
    endDate?: string
    summary?: string
    location?: string
}

export type JsonResumeEducation = {
    institution?: string
    url?: string
    area?: string
    studyType?: string
    startDate?: string
    endDate?: string
    score?: string
    courses?: string[]
}

export type JsonResumeSkill = {
    name?: string
    level?: string
    keywords?: string[]
}

export type JsonResumeLanguage = {
    language?: string
    fluency?: string
}

export type JsonResumeInterest = {
    name?: string
    keywords?: string[]
}

export type JsonResumeProject = {
    name?: string
    description?: string
    url?: string
    startDate?: string
    endDate?: string
    entity?: string
    type?: string
}

export type JsonResumePublication = {
    name?: string
    publisher?: string
    releaseDate?: string
    url?: string
    summary?: string
}

export type JsonResumeCertificate = {
    name?: string
    date?: string
    issuer?: string
    url?: string
}

export type JsonResumeAward = {
    title?: string
    date?: string
    awarder?: string
    summary?: string
}

export type JsonResumeVolunteer = {
    organization?: string
    position?: string
    url?: string
    startDate?: string
    endDate?: string
    summary?: string
    location?: string
}

export type JsonResume = {
    $schema?: string
    basics?: JsonResumeBasics
    work?: JsonResumeWork[]
    volunteer?: JsonResumeVolunteer[]
    education?: JsonResumeEducation[]
    awards?: JsonResumeAward[]
    certificates?: JsonResumeCertificate[]
    publications?: JsonResumePublication[]
    skills?: JsonResumeSkill[]
    languages?: JsonResumeLanguage[]
    interests?: JsonResumeInterest[]
    projects?: JsonResumeProject[]
    meta?: {
        canonical?: string
        version?: string
        lastModified?: string
    }
}

const SCHEMA_URL = 'https://raw.githubusercontent.com/jsonresume/resume-schema/master/schema.json'

const EMAIL_LABEL = /email/i
const PHONE_LABEL = /phone/i
const WEBSITE_LABEL = /website|url|site/i
const LOCATION_LABEL = /location|address/i

function isSummarySection(section: Section): section is Section & { type: 'summary' } {
    return section.type === 'summary'
}

function isSkillsSection(section: Section): section is SkillsSection {
    return section.type === 'skills'
}

function isInterestsSection(section: Section): section is InterestsSection {
    return section.type === 'interests'
}

function isLanguagesSection(section: Section): section is LanguagesSection {
    return section.type === 'languages'
}

function isExperienceSection(section: Section): section is ExperienceSection {
    return section.type === 'experience'
}

function isEducationSection(section: Section): section is EducationSection {
    return section.type === 'education'
}

function isCustomSection(section: Section): section is CustomSection {
    return section.type === 'custom'
}

function isMatrixSection(section: Section): section is MatrixSection {
    return section.type === 'matrix'
}

function splitTags(text: string): string[] {
    return text
        .split(',')
        .map(part => part.trim())
        .filter(Boolean)
}

function basicsFrom(resume: Resume): JsonResumeBasics {
    const basics: JsonResumeBasics = {
        name: resume.personal.name || undefined,
        label: resume.personal.title || undefined,
        image: resume.personal.photo || undefined
    }
    const profiles: JsonResumeProfile[] = []

    resume.personal.contacts.forEach(contact => {
        const value = contact.value.trim()
        if (!value) return
        if (EMAIL_LABEL.test(contact.label)) {
            basics.email = value
        } else if (PHONE_LABEL.test(contact.label)) {
            basics.phone = value
        } else if (WEBSITE_LABEL.test(contact.label)) {
            basics.url = value
        } else if (LOCATION_LABEL.test(contact.label)) {
            basics.location = { address: value }
        } else {
            profiles.push({ network: contact.label, url: value })
        }
    })

    if (profiles.length) basics.profiles = profiles

    const summary = resume.sections.find(isSummarySection)
    if (summary) basics.summary = summary.text

    return basics
}

function workFrom(entry: DetailEntry): JsonResumeWork {
    return {
        name: entry.org || undefined,
        position: entry.role || undefined,
        location: entry.loc || undefined,
        startDate: entry.start || undefined,
        endDate: entry.end || undefined,
        summary: entry.desc || undefined,
        url: entry.link || undefined
    }
}

function educationFrom(entry: DetailEntry): JsonResumeEducation {
    return {
        institution: entry.org || undefined,
        studyType: entry.role || undefined,
        startDate: entry.start || undefined,
        endDate: entry.end || undefined,
        courses: entry.desc ? entry.desc.split('\n').filter(Boolean) : undefined
    }
}

function projectFrom(entry: DetailEntry, sectionTitle: string): JsonResumeProject {
    return {
        name: entry.role || entry.org || undefined,
        description: entry.desc || undefined,
        url: entry.link || undefined,
        startDate: entry.start || undefined,
        endDate: entry.end || undefined,
        entity: entry.org || undefined,
        type: /^projects?$/i.test(sectionTitle) ? undefined : sectionTitle
    }
}

function publicationFrom(entry: DetailEntry): JsonResumePublication {
    return {
        name: entry.role || undefined,
        publisher: entry.org || undefined,
        releaseDate: entry.start || undefined,
        url: entry.link || undefined,
        summary: entry.desc || undefined
    }
}

function certificateFrom(entry: DetailEntry): JsonResumeCertificate {
    return {
        name: entry.role || undefined,
        date: entry.start || undefined,
        issuer: entry.org || undefined,
        url: entry.link || undefined
    }
}

function awardFrom(entry: DetailEntry): JsonResumeAward {
    return {
        title: entry.role || undefined,
        date: entry.start || undefined,
        awarder: entry.org || undefined,
        summary: entry.desc || undefined
    }
}

function volunteerFrom(entry: DetailEntry): JsonResumeVolunteer {
    return {
        organization: entry.org || undefined,
        position: entry.role || undefined,
        location: entry.loc || undefined,
        startDate: entry.start || undefined,
        endDate: entry.end || undefined,
        summary: entry.desc || undefined,
        url: entry.link || undefined
    }
}

function skillsFromMatrix(section: MatrixSection): JsonResumeSkill[] {
    return section.rows
        .filter(row => row.kind !== 'subhead')
        .map(row => ({
            name: row.cells[0] || undefined,
            keywords: row.cells[1] ? splitTags(row.cells[1]) : undefined
        }))
        .filter(skill => skill.name)
}

function customKind(
    title: string
): 'projects' | 'publications' | 'certificates' | 'awards' | 'volunteer' {
    if (/publication/i.test(title)) return 'publications'
    if (/certif/i.test(title)) return 'certificates'
    if (/award|honou?r/i.test(title)) return 'awards'
    if (/volunteer/i.test(title)) return 'volunteer'
    return 'projects'
}

export function toJsonResume(resume: Resume): JsonResume {
    const out: JsonResume = {
        $schema: SCHEMA_URL,
        basics: basicsFrom(resume),
        meta: { version: 'v1.0.0', lastModified: new Date().toISOString(), canonical: SCHEMA_URL }
    }

    resume.sections.forEach(section => {
        if (isExperienceSection(section)) {
            out.work = [...(out.work ?? []), ...section.entries.map(workFrom)]
        } else if (isEducationSection(section)) {
            out.education = [...(out.education ?? []), ...section.entries.map(educationFrom)]
        } else if (isSkillsSection(section)) {
            const skills = splitTags(section.skills).map(name => ({ name }))
            out.skills = [...(out.skills ?? []), ...skills]
        } else if (isInterestsSection(section)) {
            const interests = splitTags(section.skills).map(name => ({ name }))
            out.interests = [...(out.interests ?? []), ...interests]
        } else if (isLanguagesSection(section)) {
            const languages = section.entries.map(entry => ({
                language: entry.lang || undefined,
                fluency: entry.level || undefined
            }))
            out.languages = [...(out.languages ?? []), ...languages]
        } else if (isMatrixSection(section)) {
            const skills = skillsFromMatrix(section)
            if (skills.length) out.skills = [...(out.skills ?? []), ...skills]
        } else if (isCustomSection(section)) {
            const kind = customKind(section.title)
            if (kind === 'publications') {
                out.publications = [
                    ...(out.publications ?? []),
                    ...section.entries.map(publicationFrom)
                ]
            } else if (kind === 'certificates') {
                out.certificates = [
                    ...(out.certificates ?? []),
                    ...section.entries.map(certificateFrom)
                ]
            } else if (kind === 'awards') {
                out.awards = [...(out.awards ?? []), ...section.entries.map(awardFrom)]
            } else if (kind === 'volunteer') {
                out.volunteer = [...(out.volunteer ?? []), ...section.entries.map(volunteerFrom)]
            } else {
                out.projects = [
                    ...(out.projects ?? []),
                    ...section.entries.map(entry => projectFrom(entry, section.title))
                ]
            }
        }
    })

    return out
}

function isRecord(input: unknown): input is Record<string, unknown> {
    return typeof input === 'object' && input !== null
}

/** True when `input` looks like a JSON Resume document rather than a Papertrail export. */
export function isJsonResume(input: unknown): boolean {
    if (!isRecord(input)) return false
    if (isRecord(input.basics)) return true
    const schema = input.$schema
    return typeof schema === 'string' && schema.toLowerCase().includes('jsonresume')
}

function str(value: unknown): string {
    return typeof value === 'string' ? value : ''
}

function arr<T>(value: unknown): T[] {
    return Array.isArray(value) ? (value as T[]) : []
}

function contactsFromBasics(basics: JsonResumeBasics, notes: string[]): ContactField[] {
    const contacts: ContactField[] = []
    if (basics.email) contacts.push({ id: uid(), label: 'Email', value: basics.email })
    if (basics.phone) contacts.push({ id: uid(), label: 'Phone', value: basics.phone })
    if (basics.url) contacts.push({ id: uid(), label: 'Website', value: basics.url })
    const address = basics.location?.address
    if (address) contacts.push({ id: uid(), label: 'Location', value: address })
    arr<JsonResumeProfile>(basics.profiles).forEach(profile => {
        const value = profile.url || profile.username
        if (!value) {
            notes.push('A profile with no URL or username was skipped.')
            return
        }
        contacts.push({ id: uid(), label: profile.network || 'Profile', value })
    })
    if (!contacts.length) {
        contacts.push({ id: uid(), label: 'Email', value: '' })
        notes.push('No contact details were found in "basics".')
    }
    return contacts
}

function detailEntryFrom(input: {
    role: string
    org: string
    loc?: string
    start?: string
    end?: string
    desc?: string
    link?: string
}): DetailEntry {
    return {
        id: uid(),
        role: input.role,
        org: input.org,
        loc: input.loc ?? '',
        start: input.start ?? '',
        end: input.end ?? '',
        desc: input.desc ?? '',
        link: input.link || undefined
    }
}

function workSection(work: JsonResumeWork[]): ExperienceSection {
    return {
        id: uid(),
        type: 'experience',
        title: 'Experience',
        visible: true,
        entries: work.map(entry =>
            detailEntryFrom({
                role: str(entry.position),
                org: str(entry.name),
                loc: str(entry.location),
                start: str(entry.startDate),
                end: str(entry.endDate),
                desc: str(entry.summary),
                link: str(entry.url)
            })
        )
    }
}

function volunteerSection(volunteer: JsonResumeVolunteer[]): CustomSection {
    return {
        id: uid(),
        type: 'custom',
        title: 'Volunteer',
        visible: true,
        entries: volunteer.map(entry =>
            detailEntryFrom({
                role: str(entry.position),
                org: str(entry.organization),
                loc: str(entry.location),
                start: str(entry.startDate),
                end: str(entry.endDate),
                desc: str(entry.summary),
                link: str(entry.url)
            })
        )
    }
}

function educationSection(education: JsonResumeEducation[]): EducationSection {
    return {
        id: uid(),
        type: 'education',
        title: 'Education',
        visible: true,
        entries: education.map(entry =>
            detailEntryFrom({
                role: str(entry.studyType) || str(entry.area),
                org: str(entry.institution),
                start: str(entry.startDate),
                end: str(entry.endDate),
                desc: arr<string>(entry.courses).join('\n'),
                link: str(entry.url)
            })
        )
    }
}

function awardsSection(awards: JsonResumeAward[]): CustomSection {
    return {
        id: uid(),
        type: 'custom',
        title: 'Awards',
        visible: true,
        entries: awards.map(entry =>
            detailEntryFrom({
                role: str(entry.title),
                org: str(entry.awarder),
                start: str(entry.date),
                desc: str(entry.summary)
            })
        )
    }
}

function certificatesSection(certificates: JsonResumeCertificate[]): CustomSection {
    return {
        id: uid(),
        type: 'custom',
        title: 'Certificates',
        visible: true,
        entries: certificates.map(entry =>
            detailEntryFrom({
                role: str(entry.name),
                org: str(entry.issuer),
                start: str(entry.date),
                link: str(entry.url)
            })
        )
    }
}

function publicationsSection(publications: JsonResumePublication[]): CustomSection {
    return {
        id: uid(),
        type: 'custom',
        title: 'Publications',
        visible: true,
        entries: publications.map(entry =>
            detailEntryFrom({
                role: str(entry.name),
                org: str(entry.publisher),
                start: str(entry.releaseDate),
                desc: str(entry.summary),
                link: str(entry.url)
            })
        )
    }
}

function projectsSection(projects: JsonResumeProject[]): CustomSection {
    return {
        id: uid(),
        type: 'custom',
        title: 'Projects',
        visible: true,
        entries: projects.map(entry =>
            detailEntryFrom({
                role: str(entry.name),
                org: str(entry.entity),
                start: str(entry.startDate),
                end: str(entry.endDate),
                desc: str(entry.description),
                link: str(entry.url)
            })
        )
    }
}

function skillsSection(skills: JsonResumeSkill[]): Section {
    const named = skills.filter(skill => skill.name)
    const flat = named.every(skill => !arr(skill.keywords).length)
    if (flat) {
        return {
            id: uid(),
            type: 'skills',
            title: 'Skills',
            visible: true,
            skills: named.map(skill => str(skill.name)).join(', ')
        }
    }
    return {
        id: uid(),
        type: 'matrix',
        title: 'Skills',
        visible: true,
        columns: [],
        rows: named.map(skill => ({
            id: uid(),
            cells: [str(skill.name), arr<string>(skill.keywords).join(', ')]
        }))
    }
}

function languagesSection(languages: JsonResumeLanguage[]): LanguagesSection {
    return {
        id: uid(),
        type: 'languages',
        title: 'Languages',
        visible: true,
        entries: languages.map(entry => ({
            id: uid(),
            lang: str(entry.language),
            level: str(entry.fluency)
        }))
    }
}

function interestsSection(interests: JsonResumeInterest[]): InterestsSection {
    return {
        id: uid(),
        type: 'interests',
        title: 'Interests',
        visible: true,
        skills: interests.map(entry => str(entry.name)).join(', ')
    }
}

export function fromJsonResume(input: unknown): { data: Resume; notes: string[] } {
    const notes: string[] = []
    if (!isRecord(input)) {
        return { data: migrate(blankResume()), notes: ['The input was not a JSON object.'] }
    }

    const source = input as JsonResume
    const basics = isRecord(source.basics) ? source.basics : {}
    const resume = blankResume()

    resume.personal.name = str(basics.name)
    resume.personal.title = str(basics.label)
    if (basics.image) resume.personal.photo = basics.image
    resume.personal.contacts = contactsFromBasics(basics, notes)

    const sections: Section[] = []

    if (basics.summary) {
        sections.push({
            id: uid(),
            type: 'summary',
            title: 'Profile',
            visible: true,
            text: basics.summary
        })
    }

    const work = arr<JsonResumeWork>(source.work)
    if (work.length) sections.push(workSection(work))

    const education = arr<JsonResumeEducation>(source.education)
    if (education.length) sections.push(educationSection(education))

    const skills = arr<JsonResumeSkill>(source.skills)
    if (skills.length) sections.push(skillsSection(skills))

    const languages = arr<JsonResumeLanguage>(source.languages)
    if (languages.length) sections.push(languagesSection(languages))

    const interests = arr<JsonResumeInterest>(source.interests)
    if (interests.length) sections.push(interestsSection(interests))

    const projects = arr<JsonResumeProject>(source.projects)
    if (projects.length) sections.push(projectsSection(projects))

    const publications = arr<JsonResumePublication>(source.publications)
    if (publications.length) sections.push(publicationsSection(publications))

    const certificates = arr<JsonResumeCertificate>(source.certificates)
    if (certificates.length) sections.push(certificatesSection(certificates))

    const awards = arr<JsonResumeAward>(source.awards)
    if (awards.length) sections.push(awardsSection(awards))

    const volunteer = arr<JsonResumeVolunteer>(source.volunteer)
    if (volunteer.length) sections.push(volunteerSection(volunteer))

    if ('references' in source) {
        notes.push('"references" has no equivalent field and was dropped.')
    }

    if (!sections.length) {
        notes.push('No recognised sections were found in the JSON Resume document.')
    }

    resume.sections = sections
    return { data: migrate(resume), notes }
}
