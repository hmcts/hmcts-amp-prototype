import classifications from './api-classifications.js?v=0ffc77980a'
import { ORGANISATION_TYPES, label, useRows } from './triage.js?v=0ffc77980a'
import { answeredApis } from './request-apis.js?v=0ffc77980a'

// Phase 2, production requests for each API: the three emails sent when a request is submitted, to
// the requester, the Data Access Team and the API Marketplace team, as in the real service. There,
// the two teams get one set of answers and a list of API names. Here each API has its own section.
// The request submitted page shows them. The wording is the prototype's own, as the real
// templates are in GOV.UK Notify.

function escapeHtml (value) {
  const div = document.createElement('div')
  div.textContent = value == null ? '' : String(value)
  return div.innerHTML
}

function lines (rows) {
  return `<p class="govuk-body">${rows.map(row => `<strong>${escapeHtml(row.key)}</strong><br>${escapeHtml(row.value)}`).join('<br><br>')}</p>`
}

const divider = '<hr class="govuk-section-break govuk-section-break--m govuk-section-break--visible">'

function subject (request, apis) {
  return `Production credentials request ${request.reference}: ${request.applicationName}, ${apis.length} ${apis.length === 1 ? 'API' : 'APIs'}`
}

// Who asked and for which application, the same in both teams' emails.
function aboutRequest (request, requester, formatDate) {
  return lines([
    { key: 'Request reference', value: request.reference },
    { key: 'Application', value: request.applicationName },
    { key: 'Requested by', value: `${requester.name} (${requester.email})` },
    { key: 'Organisation', value: label(ORGANISATION_TYPES, request.organisationType) },
    { key: 'Team name (and organisation if external to HMCTS?)', value: request.organisation },
    { key: 'Submitted', value: formatDate(request.submittedAt) }
  ])
}

function apiSections (apis, rowsFor) {
  return apis.map((api, index) => `
    ${divider}
    <h3 class="govuk-heading-s">${apis.length > 1 ? `API ${index + 1} of ${apis.length}: ` : ''}${escapeHtml(api.text)}</h3>
    ${lines(rowsFor(api))}`).join('')
}

// The requester's confirmation. As the real one, it names the application and the APIs only.
export function confirmationEmail (request, requester, viewLink) {
  return {
    subject: `We have received your production credentials request ${request.reference}`,
    body: `
      <p class="govuk-body">Dear ${escapeHtml(requester.name)}</p>
      <p class="govuk-body">We have received your production credentials request for ${escapeHtml(request.applicationName)}. Your reference number is ${escapeHtml(request.reference)}.</p>
      <p class="govuk-body">You asked for production access to:</p>
      <ul class="govuk-list govuk-list--bullet">${answeredApis(request).map(api => `<li>${escapeHtml(api.text)}</li>`).join('')}</ul>
      <p class="govuk-body">The Data Access Team review each API separately, so each one gets its own outcome. We aim to be in touch with the outcome within 5 working days, and may contact you for more information.</p>
      <p class="govuk-body">View your request: <a class="govuk-link" href="${viewLink}">${escapeHtml(request.reference)}</a></p>`
  }
}

// The Data Access Team's, with every answer. Each API starts with its data classification, so
// nobody has to ask what it contains; the classifications are made-up examples. `adminLink` is the
// request's admin page, given only when decisions are recorded there.
export function reviewEmail (request, requester, formatDate, adminLink) {
  const apis = answeredApis(request)
  return {
    subject: subject(request, apis),
    body: `
      <h3 class="govuk-heading-s">A production credentials request needs your review</h3>
      ${aboutRequest(request, requester, formatDate)}
      ${apiSections(apis, api => [
        { key: 'Data classification', value: classifications[api.value] || 'Not classified yet' },
        ...useRows(api.answers, formatDate)
      ])}
      ${divider}
      ${adminLink ? `<p class="govuk-body">Record your ${apis.length === 1 ? 'decision' : 'decision on each API'}: <a class="govuk-link" href="${adminLink}">${escapeHtml(request.reference)}</a></p>` : ''}`
  }
}

// The API Marketplace team's. As the real one, it leaves out the answers about the data, as the
// Data Access Team decide the outcome.
const MARKETPLACE_ROWS = ['Go-live date', 'Expected call volume']
export function marketplaceEmail (request, requester, formatDate) {
  const apis = answeredApis(request)
  return {
    subject: subject(request, apis),
    body: `
      <h3 class="govuk-heading-s">A production credentials request has been submitted</h3>
      <p class="govuk-body">The Data Access Team have been asked to review it.</p>
      ${aboutRequest(request, requester, formatDate)}
      ${apiSections(apis, api => useRows(api.answers, formatDate).filter(row => MARKETPLACE_ROWS.includes(row.key)))}
      ${divider}`
  }
}
