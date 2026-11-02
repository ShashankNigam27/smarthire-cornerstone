import { describe, expect, it } from 'vitest'
import { educationFit, educationLabel, experienceFit, levelAtLeast, requirementLines, requirementSentence } from './types'

describe('experienceFit', () => {
  it('has nothing to say without a minimum', () => {
    expect(experienceFit({ minExperienceYears: 0 }, 5).state).toBe('none')
  })
  it('meets, falls short, or is unknown', () => {
    expect(experienceFit({ minExperienceYears: 3 }, 3).state).toBe('met')
    expect(experienceFit({ minExperienceYears: 3 }, 2.5)).toEqual({ state: 'short', text: '2.5 yrs, below the 3+ year minimum' })
    expect(experienceFit({ minExperienceYears: 3 }, null).state).toBe('unknown')
  })
})

describe('educationFit and levelAtLeast', () => {
  it('compares tiers', () => {
    expect(educationFit({ minEducationLevel: 'bachelor' }, 'master').state).toBe('met')
    expect(educationFit({ minEducationLevel: 'master' }, 'bachelor').state).toBe('short')
    expect(educationFit({ minEducationLevel: 'master' }, null).state).toBe('unknown')
    expect(educationFit({ minEducationLevel: 'none' }, 'phd').state).toBe('none')
  })
  it('levelAtLeast handles missing degrees', () => {
    expect(levelAtLeast(null, 'diploma')).toBe(false)
    expect(levelAtLeast('phd', 'bachelor')).toBe(true)
    expect(levelAtLeast('diploma', 'bachelor')).toBe(false)
  })
  it('labels levels for display', () => {
    expect(educationLabel('bachelor')).toBeTruthy()
    expect(educationLabel(null)).toBeNull()
    expect(educationLabel('wizard')).toBeNull()
  })
})

describe('requirementSentence (the gap sentence)', () => {
  const job = { minExperienceYears: 6, minEducationLevel: 'master' } as const

  it('says how far short a candidate is', () => {
    expect(requirementSentence(job, { totalExperienceYears: 5.2, highestEducation: 'bachelor' })).toBe(
      '0.8 years short of the 6 years experience requirement; Bachelor\'s degree is below the Master\'s degree required.'.replace("Bachelor's degree", educationLabel('bachelor')!).replace("Master's degree", educationLabel('master')!),
    )
  })

  it('says when the minimums are met', () => {
    expect(requirementSentence(job, { totalExperienceYears: 7, highestEducation: 'phd' })).toMatch(/^Meets the 6 years experience requirement; meets the .* requirement\.$/)
  })

  it('says when nothing was found', () => {
    expect(requirementSentence(job, { totalExperienceYears: null, highestEducation: null })).toMatch(/^No experience found against the 6 years required; no degree found/)
  })

  it('is empty when the job sets no minimums', () => {
    expect(requirementSentence({ minExperienceYears: 0, minEducationLevel: 'none' }, { totalExperienceYears: 3, highestEducation: 'master' })).toBe('')
  })

  it('uses the singular for one year', () => {
    expect(requirementSentence({ minExperienceYears: 1, minEducationLevel: 'none' }, { totalExperienceYears: 1, highestEducation: null })).toBe('Meets the 1 year experience requirement.')
  })
})

describe('requirementLines', () => {
  it('lists department, experience and education', () => {
    const lines = requirementLines({ department: 'Analytics', minExperienceYears: 3, minEducationLevel: 'bachelor', educationRequirement: '' })
    expect(lines[0]).toBe('Analytics')
    expect(lines[1]).toBe('3+ years of experience')
    expect(lines).toHaveLength(3)
  })
  it('is empty with no requirements', () => {
    expect(requirementLines({ department: '', minExperienceYears: 0, minEducationLevel: 'none', educationRequirement: '' })).toEqual([])
  })
})
