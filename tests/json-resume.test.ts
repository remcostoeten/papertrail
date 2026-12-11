import { describe, expect, it } from 'vite-plus/test'
import { defaultResume } from '@/core/state'
import { fromJsonResume, isJsonResume, toJsonResume } from '@/interchange/json-resume'
import type { JsonResume } from '@/interchange/json-resume'

describe('isJsonResume', () => {
    it('is false for a Papertrail draft', () => {
        expect(isJsonResume({ personal: {}, sections: [] })).toBe(false)
    })

    it('is false for a Papertrail export envelope', () => {
        expect(isJsonResume({ papertrail: 1, name: 'x', data: {} })).toBe(false)
    })

    it('is false for non-objects', () => {
        expect(isJsonResume(null)).toBe(false)
        expect(isJsonResume('hello')).toBe(false)
        expect(isJsonResume(42)).toBe(false)
    })

    it('is true when a basics object is present', () => {
        expect(isJsonResume({ basics: { name: 'A' } })).toBe(true)
    })

    it('is true when $schema mentions jsonresume', () => {
        expect(
            isJsonResume({
                $schema:
                    'https://raw.githubusercontent.com/jsonresume/resume-schema/master/schema.json'
            })
        ).toBe(true)
    })
})

describe('round trip', () => {
    it('preserves names, roles, orgs, dates, skills and languages', () => {
        const resume = defaultResume()
        const jr = toJsonResume(resume)
        const { data, notes } = fromJsonResume(jr)

        expect(data.personal.name).toBe(resume.personal.name)
        expect(data.personal.title).toBe(resume.personal.title)

        const experience = resume.sections.find(s => s.type === 'experience')
        const roundTripExperience = data.sections.find(s => s.type === 'experience')
        expect(experience && experience.type === 'experience').toBe(true)
        expect(roundTripExperience && roundTripExperience.type === 'experience').toBe(true)
        if (experience?.type === 'experience' && roundTripExperience?.type === 'experience') {
            expect(roundTripExperience.entries.map(e => e.role)).toEqual(
                experience.entries.map(e => e.role)
            )
            expect(roundTripExperience.entries.map(e => e.org)).toEqual(
                experience.entries.map(e => e.org)
            )
            expect(roundTripExperience.entries.map(e => e.start)).toEqual(
                experience.entries.map(e => e.start)
            )
            expect(roundTripExperience.entries.map(e => e.end)).toEqual(
                experience.entries.map(e => e.end)
            )
        }

        const skills = resume.sections.find(s => s.type === 'skills')
        const roundTripSkills = data.sections.find(s => s.type === 'skills')
        if (skills?.type === 'skills' && roundTripSkills?.type === 'skills') {
            const original = skills.skills.split(',').map(s => s.trim())
            const back = roundTripSkills.skills.split(',').map(s => s.trim())
            expect(back).toEqual(original)
        }

        const languages = resume.sections.find(s => s.type === 'languages')
        const roundTripLanguages = data.sections.find(s => s.type === 'languages')
        if (languages?.type === 'languages' && roundTripLanguages?.type === 'languages') {
            expect(roundTripLanguages.entries.map(e => e.lang)).toEqual(
                languages.entries.map(e => e.lang)
            )
            expect(roundTripLanguages.entries.map(e => e.level)).toEqual(
                languages.entries.map(e => e.level)
            )
        }

        expect(notes.length).toBe(0)
    })

    it('writes meta and $schema', () => {
        const jr = toJsonResume(defaultResume())
        expect(jr.meta?.version).toBe('v1.0.0')
        expect(typeof jr.meta?.lastModified).toBe('string')
        expect(jr.$schema).toContain('jsonresume')
    })
})

describe('fromJsonResume with minimal input', () => {
    it('imports a document with only a name', () => {
        const { data, notes } = fromJsonResume({ basics: { name: 'A' } })
        expect(data.personal.name).toBe('A')
        expect(data.sections).toEqual([])
        expect(notes.some(n => n.includes('No recognised sections'))).toBe(true)
        expect(notes.some(n => n.includes('No contact details'))).toBe(true)
    })

    it('does not throw on a non-object', () => {
        const { data, notes } = fromJsonResume('not an object')
        expect(data.personal.name).toBe('')
        expect(notes.length).toBeGreaterThan(0)
    })
})

describe('fromJsonResume with a full sample', () => {
    const sample: JsonResume = {
        basics: {
            name: 'Jane Doe',
            label: 'Software Engineer',
            email: 'jane@example.com',
            phone: '+1 555 0100',
            url: 'https://jane.dev',
            summary: 'Builds things.',
            location: { address: 'Berlin, DE' },
            profiles: [{ network: 'GitHub', url: 'https://github.com/janedoe' }]
        },
        work: [
            {
                name: 'Acme Corp',
                position: 'Engineer',
                location: 'Berlin',
                startDate: '2020',
                endDate: '2023',
                summary: 'Shipped features.',
                url: 'https://acme.example'
            }
        ],
        education: [
            {
                institution: 'TU Berlin',
                studyType: 'BSc Computer Science',
                startDate: '2016',
                endDate: '2020',
                courses: ['Algorithms', 'Databases']
            }
        ],
        skills: [{ name: 'TypeScript' }, { name: 'Backend', keywords: ['Node.js', 'PostgreSQL'] }],
        languages: [{ language: 'English', fluency: 'Native' }],
        interests: [{ name: 'Chess' }, { name: 'Climbing' }],
        projects: [{ name: 'Side Project', description: 'A thing.', url: 'https://side.example' }],
        publications: [{ name: 'A Paper', publisher: 'Journal', releaseDate: '2021' }],
        certificates: [{ name: 'AWS SAA', issuer: 'AWS', date: '2022' }],
        awards: [{ title: 'Best Hack', awarder: 'Hackathon', date: '2019' }],
        volunteer: [{ organization: 'Food Bank', position: 'Volunteer', startDate: '2018' }]
    }

    it('produces the expected sections', () => {
        const { data, notes } = fromJsonResume(sample)

        expect(data.personal.name).toBe('Jane Doe')
        expect(data.personal.title).toBe('Software Engineer')
        expect(data.personal.contacts.find(c => c.label === 'Email')?.value).toBe(
            'jane@example.com'
        )
        expect(data.personal.contacts.find(c => c.label === 'GitHub')?.value).toBe(
            'https://github.com/janedoe'
        )

        const types = data.sections.map(s => s.title)
        expect(types).toContain('Profile')
        expect(types).toContain('Experience')
        expect(types).toContain('Education')
        expect(types).toContain('Skills')
        expect(types).toContain('Languages')
        expect(types).toContain('Interests')
        expect(types).toContain('Projects')
        expect(types).toContain('Publications')
        expect(types).toContain('Certificates')
        expect(types).toContain('Awards')
        expect(types).toContain('Volunteer')

        const skillsSection = data.sections.find(s => s.title === 'Skills')
        expect(skillsSection?.type).toBe('matrix')

        expect(notes.length).toBe(0)
    })
})
