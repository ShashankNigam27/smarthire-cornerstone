import mongoose from 'mongoose'

const { Schema, model } = mongoose

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['recruiter', 'admin'], default: 'recruiter' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
)

const jobSchema = new Schema(
  {
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    requiredSkills: { type: [String], default: [] },
    // experience and education default to 0 so jobs created before FR4 keep ranking exactly as they did.
    scoringWeights: {
      skills: { type: Number, default: 0.6 },
      experience: { type: Number, default: 0 },
      education: { type: Number, default: 0 },
      text: { type: Number, default: 0.4 },
    },
    department: { type: String, default: '', trim: true, maxlength: 100 },
    minExperienceYears: { type: Number, default: 0, min: 0, max: 50 },
    minEducationLevel: { type: String, enum: ['none', 'diploma', 'bachelor', 'master', 'phd'], default: 'none' },
    educationRequirement: { type: String, default: '', trim: true, maxlength: 200 },
    blindScreeningEnabled: { type: Boolean, default: false },
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
  },
  { timestamps: true },
)

const resumeSchema = new Schema(
  {
    jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    fileName: { type: String, required: true },
    fileUrl: { type: String, required: true },
    parseStatus: { type: String, enum: ['pending', 'parsing', 'parsed', 'failed'], default: 'pending' },
    parseError: String,
    candidateName: String,
    skills: { type: [String], default: [] },
    experience: { type: [String], default: [] },
    education: { type: [String], default: [] },
    rawText: String,
    fileType: { type: String, enum: ['pdf', 'docx'], default: 'pdf' },
    ocrUsed: { type: Boolean, default: false },
    parseConfidence: { type: Number, default: null },
    parseWarnings: { type: [String], default: [] },
    contact: {
      email: { type: String, default: null },
      phone: { type: String, default: null },
      links: { type: [String], default: [] },
    },
    experienceDetails: {
      type: [{ _id: false, title: String, company: String, start: String, end: String, durationMonths: Number }],
      default: [],
    },
    totalExperienceYears: { type: Number, default: null },
    experienceSource: { type: String, default: null },
    educationDetails: {
      type: [{ _id: false, text: String, degree: String, level: String, field: String, institution: String, year: Number }],
      default: [],
    },
    highestEducation: { type: String, default: null },
    certifications: { type: [String], default: [] },
    identity: {
      detected: { type: [String], default: undefined },
      excluded: { type: [String], default: undefined },
    },
    // School names found in the resume. Used only to hide them in blind jobs; undefined means "scored before this existed".
    institutions: { type: [String], default: undefined },
  },
  { timestamps: true },
)

const scoreSchema = new Schema(
  {
    jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    resumeId: { type: Schema.Types.ObjectId, ref: 'Resume', required: true, unique: true },
    overallScore: { type: Number, required: true },
    skillScore: Number,
    textScore: Number,
    // text = 0.4 x lexical (TF-IDF) + 0.6 x semantic (SBERT); semantic is null when the model was unavailable.
    lexicalScore: { type: Number, default: null },
    semanticScore: { type: Number, default: null },
    // null means the job sets no minimum for that part, so it is left out of the total.
    experienceScore: { type: Number, default: null },
    educationScore: { type: Number, default: null },
    weightsUsed: { type: Object, default: undefined },
    matchedSkills: { type: [String], default: [] },
    missingSkills: { type: [String], default: [] },
    summary: String,
    status: { type: String, enum: ['pending', 'shortlisted', 'rejected', 'under_review'], default: 'pending' },
    // AI model answers (explanation, interview questions), kept with a hash of the facts they were written from.
    ai: { type: Object, default: undefined },
  },
  { timestamps: true },
)

// Append-only. Entries snapshot what they need (job title, scores, weights) so they stay readable after
// the job or resume is deleted. The hooks below block edits and deletes from application code; protecting
// the collection from direct database access would need a restricted database user in Atlas.
const auditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', index: true, default: null },
    action: { type: String, required: true, index: true },
    jobId: { type: Schema.Types.ObjectId, index: true, default: null },
    resumeId: { type: Schema.Types.ObjectId, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
)
auditLogSchema.index({ createdAt: -1 })

const immutable = () => {
  throw new Error('Audit log entries are immutable.')
}
for (const op of ['updateOne', 'updateMany', 'replaceOne', 'findOneAndUpdate', 'findOneAndReplace', 'findOneAndDelete', 'deleteMany']) {
  auditLogSchema.pre(op, immutable)
}
auditLogSchema.pre('deleteOne', immutable)
auditLogSchema.pre('save', function () {
  if (!this.isNew) immutable()
})

export const User = model('User', userSchema)
export const Job = model('Job', jobSchema)
export const Resume = model('Resume', resumeSchema)
export const Score = model('Score', scoreSchema)
export const AuditLog = model('AuditLog', auditLogSchema)
