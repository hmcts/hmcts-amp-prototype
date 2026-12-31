import { productionRequests } from './store.js?v=111c1e29b5'

// Phase 2: production requests for each API (feature 'production-request-per-api'). Not in the
// real service, where a request belongs to a whole application and records no APIs. Here a
// request lists the APIs it asks for, each with its own status, because the Data Access Team
// review each API in an application separately.

export const FEATURE = 'production-request-per-api'

export const STATUS_TEXT = {
  SUBMITTED: 'Submitted',
  IN_REVIEW: 'In review',
  MORE_INFORMATION_NEEDED: 'More information needed',
  APPROVED: 'Approved',
  DECLINED: 'Declined'
}

export const TAG_CLASS = {
  SUBMITTED: 'govuk-tag--blue',
  IN_REVIEW: 'govuk-tag--light-blue',
  MORE_INFORMATION_NEEDED: 'govuk-tag--yellow',
  APPROVED: 'govuk-tag--green',
  DECLINED: 'govuk-tag--red'
}

function escapeHtml (value) {
  const div = document.createElement('div')
  div.textContent = value == null ? '' : String(value)
  return div.innerHTML
}

export function statusTag (status, id, classes = '') {
  return `<strong class="govuk-tag ${TAG_CLASS[status] || 'govuk-tag--grey'}${classes ? ` ${classes}` : ''}"${id ? ` id="${id}"` : ''}>${escapeHtml(STATUS_TEXT[status] || status)}</strong>`
}

// The APIs a request asks for. A request made before this feature names its APIs only, and they
// all share the request's status.
export function requestApis (request) {
  if (Array.isArray(request.apiItems)) return request.apiItems
  return (request.apis || []).map(name => ({ value: null, text: typeof name === 'string' ? name : name.text, status: request.status }))
}

// The APIs in a request that have their own answers about how the data will be used. None on a
// request made before the form asked for each API: its answers are on the request itself.
export function answeredApis (request) {
  return (request.apiItems || []).filter(api => api.answers)
}

// The APIs to list on a request's page. A request that names none covers the whole application,
// so its APIs are listed, each with the request's status.
export function shownApis (request, application) {
  const apis = requestApis(request)
  if (apis.length || !application) return apis
  return application.apis.map(api => ({ value: api.value, text: api.text, status: request.status }))
}

// APIs one under another, each with its status.
export function apiStatusList (apis) {
  return `<ul class="govuk-list govuk-list--spaced govuk-!-margin-bottom-0">${apis.map(api =>
    `<li>${escapeHtml(api.text)}<br>${statusTag(api.status)}</li>`).join('')}</ul>`
}

// Whether a request has a status: any of its APIs has it, or the request does when it names none.
export function hasStatus (request, status) {
  const apis = requestApis(request)
  return apis.length ? apis.some(api => api.status === status) : request.status === status
}

// One line for a request's status: the shared status when every API has the same one, otherwise
// how many APIs have each, for example "1 approved, 1 submitted".
export function statusSummary (request) {
  const apis = requestApis(request)
  if (!apis.length) return STATUS_TEXT[request.status] || request.status
  const counts = new Map()
  apis.forEach(api => counts.set(api.status, (counts.get(api.status) || 0) + 1))
  if (counts.size === 1) return STATUS_TEXT[apis[0].status] || apis[0].status
  return Array.from(counts, ([status, count]) => `${count} ${(STATUS_TEXT[status] || status).toLowerCase()}`).join(', ')
}

// For each of an application's APIs, the request that covers it, if any. An API is matched by
// value, or by name for a request made before this feature.
export function coverage (application) {
  const requests = productionRequests.forApplicationAll(application.id)
  return application.apis.map(api => {
    for (const request of requests) {
      const match = requestApis(request).find(item => (item.value ? item.value === api.value : item.text === api.text))
      if (match) return { api, request, status: match.status }
    }
    return { api, request: null, status: null }
  })
}

export function uncovered (application) {
  return coverage(application).filter(entry => !entry.request).map(entry => entry.api)
}

// The application's most recent request, whose organisation and team name a new request starts from.
export function latestRequest (applicationId) {
  const requests = productionRequests.forApplicationAll(applicationId)
  return requests.length ? requests[requests.length - 1] : null
}
