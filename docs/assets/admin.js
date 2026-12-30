import { CharacterCount } from './govuk-frontend.min.js?v=3244acd46d'
import { user, applications, productionRequests, productionCredentials, DUMMY_USER } from './store.js?v=3244acd46d'
import { features } from './features.js?v=3244acd46d'
import { answerRows, useRows } from './triage.js?v=3244acd46d'
import { FEATURE, answeredApis, apiStatusList, hasStatus, requestApis, shownApis, statusSummary, statusTag as apiStatusTag } from './request-apis.js?v=3244acd46d'
import { FEATURE as SELF_SERVE, decisionEmail } from './production-access.js?v=3244acd46d'
import * as inactive from './inactive-applications.js?v=3244acd46d'

// The admin pages, as the real service's AdminController renders them for the amp_admin app role:
// read-only lists of every user, application and production credentials request. The real service
// reads them from the backend; here they are made-up users, applications and requests from
// admin-seed.json, plus the example user's own applications and requests from this browser.

const STATUS_TEXT = {
  SUBMITTED: 'Submitted',
  IN_REVIEW: 'In review',
  MORE_INFORMATION_NEEDED: 'More information needed',
  APPROVED: 'Approved',
  DECLINED: 'Declined'
}

function page () {
  const path = window.location.pathname.replace(/index\.html$/, '')
  const match = path.match(/\/admin\/(.*)$/)
  return match ? match[1].replace(/\/$/, '') : null
}

function query (name) {
  return new URLSearchParams(window.location.search).get(name)
}

function escapeHtml (value) {
  const div = document.createElement('div')
  div.textContent = value == null ? '' : String(value)
  return div.innerHTML
}

function formatDate (iso) {
  if (!iso) return 'Not known'
  const parsed = new Date(iso)
  return Number.isNaN(parsed.getTime())
    ? iso
    : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(parsed)
}

function plural (count, one, many) {
  return `${count} ${count === 1 ? one : many}`
}

// Everything the admin pages show, with the example user's local data folded in as one more user.
async function loadData () {
  // Keeps the ?v= this script was loaded with, so a new build fetches the seed afresh too.
  const seedUrl = new URL('admin-seed.json' + new URL(import.meta.url).search, import.meta.url)
  const seed = await fetch(seedUrl).then(response => response.json())

  const localApps = applications.all().map(application => ({ ...application, ownerId: DUMMY_USER.oid }))
  const localRequests = productionRequests.all().map(request => ({ ...request, ownerId: DUMMY_USER.oid }))

  const users = seed.users.slice()
  if (localApps.length || localRequests.length || user.lastSignIn()) {
    const dates = localApps.map(a => a.createdAt).concat(localRequests.map(r => r.submittedAt), user.lastSignIn() || []).sort()
    users.push({
      id: DUMMY_USER.oid,
      name: DUMMY_USER.name,
      email: DUMMY_USER.email,
      status: 'ACTIVE',
      createdAt: dates[0],
      lastLoginAt: user.lastSignIn()
    })
  }

  const allApps = seed.applications.map(inactive.withSeedActivity).concat(localApps)
  const allRequests = seed.requests.concat(localRequests).map(request => {
    const application = allApps.find(a => a.id === request.applicationId)
    return { ...request, applicationName: request.applicationName || (application && application.name) || 'Deleted application' }
  })

  return {
    users,
    applications: allApps,
    requests: allRequests,
    user: id => users.find(u => u.id === id) || null,
    application: id => allApps.find(a => a.id === id) || null,
    request: reference => allRequests.find(r => r.reference === reference) || null,
    // Organisation lives on a production request, not on the user, as in the real backend.
    organisationOf: id => (allRequests.find(r => r.ownerId === id) || {}).organisation || 'Not known'
  }
}

function table (caption, head, rows, emptyText) {
  // As the real lists, an empty one shows only its count; an empty table on a detail page says why.
  if (!rows.length) return emptyText ? `<p class="govuk-body">${escapeHtml(emptyText)}</p>` : ''
  // Wide tables scroll inside a focusable region on a phone rather than widen the page.
  return `
    <div class="app-table-scroll" role="region" aria-label="${escapeHtml(caption)}" tabindex="0">
    <table class="govuk-table">
      <caption class="govuk-table__caption govuk-visually-hidden">${escapeHtml(caption)}</caption>
      <thead class="govuk-table__head">
        <tr class="govuk-table__row">${head.map(h => `<th scope="col" class="govuk-table__header">${escapeHtml(h)}</th>`).join('')}</tr>
      </thead>
      <tbody class="govuk-table__body">
        ${rows.map(cells => `<tr class="govuk-table__row">${cells.map(c => `<td class="govuk-table__cell">${c}</td>`).join('')}</tr>`).join('')}
      </tbody>
    </table>
    </div>`
}

function summaryRows (rows) {
  return rows.map(([key, value]) => `
    <div class="govuk-summary-list__row">
      <dt class="govuk-summary-list__key">${escapeHtml(key)}</dt>
      <dd class="govuk-summary-list__value">${value}</dd>
    </div>`).join('')
}

function link (href, text, extraClass) {
  return `<a class="govuk-link${extraClass ? ' ' + extraClass : ''}" href="${href}">${escapeHtml(text)}</a>`
}

function statusTag (status) {
  return escapeHtml(STATUS_TEXT[status] || status)
}

// The real service titles a detail page with its name or reference alone.
function setHeading (text, titleText) {
  document.getElementById('admin-heading').textContent = text
  document.title = `${titleText || text} - HMCTS API Marketplace - GOV.UK`
}

// An unknown id or reference gets the not found page, as in the real service.
function notFound () {
  document.getElementById('admin-content').innerHTML = document.getElementById('admin-denied').innerHTML
  document.title = 'Page not found - HMCTS API Marketplace - GOV.UK'
}

function requestStatus (r) {
  return features.isOn(FEATURE) && Array.isArray(r.apiItems) ? escapeHtml(statusSummary(r)) : statusTag(r.status)
}

function renderOverview (data) {
  const counts = [
    [data.users.length, 'registered user', 'registered users', 'users/'],
    [data.applications.length, 'application', 'applications', 'applications/'],
    [data.requests.length, 'production request', 'production requests', 'production-requests/']
  ]
  const ids = ['count-users', 'count-applications', 'count-production-requests']
  document.getElementById('admin-counts').innerHTML = counts.map(([count, one, many, href], i) => `
    <div class="govuk-grid-column-one-third">
      <p class="govuk-body">
        <a class="govuk-link govuk-link--no-visited-state" href="${href}" id="${ids[i]}">
          <span class="govuk-!-font-size-48 govuk-!-font-weight-bold govuk-!-display-block">${count}</span>
          ${escapeHtml(count === 1 ? one : many)}
        </a>
      </p>
    </div>`).join('')
}

function renderUsers (data) {
  const term = (query('q') || '').trim().toLowerCase()
  document.getElementById('q').value = query('q') || ''
  const matching = data.users
    .filter(u => !term || u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))

  document.getElementById('users-count').textContent = `${plural(matching.length, 'user', 'users')}.`

  document.getElementById('admin-users').innerHTML = table('Registered users',
    ['Name', 'Email', 'Joined', 'Last signed in', 'Applications'],
    matching.map(u => [
      link(`detail/?id=${encodeURIComponent(u.id)}`, u.name),
      escapeHtml(u.email),
      formatDate(u.createdAt),
      formatDate(u.lastLoginAt),
      String(data.applications.filter(a => a.ownerId === u.id).length)
    ]), '')
}

function renderUser (data) {
  const found = data.user(query('id'))
  if (!found) { notFound(); return }

  setHeading(found.name)
  document.getElementById('admin-user-details').innerHTML = summaryRows([
    ['Name', escapeHtml(found.name)],
    ['Email', escapeHtml(found.email)],
    ['Organisation', escapeHtml(data.organisationOf(found.id))],
    ['Status', found.status === 'ACTIVE' ? 'Active' : escapeHtml(found.status)],
    ['Joined', formatDate(found.createdAt)],
    ['Last signed in', formatDate(found.lastLoginAt)]
  ])

  const owned = data.applications.filter(a => a.ownerId === found.id)
  document.getElementById('admin-user-applications').innerHTML = table('Applications', ['Application', 'APIs', 'Created'],
    owned.map(a => [escapeHtml(a.name), plural(a.apis.length, 'API', 'APIs'), formatDate(a.createdAt)]),
    'This user has not created any applications.')

  document.getElementById('admin-user-requests').innerHTML = table('Production credentials requests',
    ['Reference', 'Application', 'Status', 'Submitted'],
    data.requests.filter(r => r.ownerId === found.id).map(r => [
      link(`../../production-requests/detail/?reference=${r.reference}`, r.reference, 'apim-reference'),
      escapeHtml(r.applicationName),
      requestStatus(r),
      formatDate(r.submittedAt)
    ]), 'This user has not asked for production credentials.')
}

function renderApplications (data) {
  const sorted = data.applications.slice().sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
  if (!sorted.length) {
    document.getElementById('admin-applications').innerHTML = '<p class="govuk-body" id="applications-none">No applications have been created yet.</p>'
    return
  }
  // Phase 2 candidate, 'inactive-applications': each application's last API call, and a tag once
  // deletion is due.
  const tracking = inactive.on()
  document.getElementById('admin-applications').innerHTML = table('Applications',
    ['Application', 'Owner', 'APIs', 'Created'].concat(tracking ? ['Last API call'] : [], ['Production credentials']),
    sorted.map(a => {
      const owner = data.user(a.ownerId)
      const request = data.requests.find(r => r.applicationId === a.id)
      const found = inactive.activity(a)
      const lastCall = escapeHtml(inactive.lastCallText(a)) +
        (found.state === 'warned' ? `<br>${inactive.deletionTag()}<br><span class="govuk-body-s">${escapeHtml(inactive.formatDate(found.deletesOn))}</span>` : '')
      return [
        link(`detail/?id=${a.id}`, a.name),
        owner ? link(`../users/detail/?id=${encodeURIComponent(owner.id)}`, owner.name) : 'Not known',
        plural(a.apis.length, 'API', 'APIs'),
        formatDate(a.createdAt),
        ...(tracking ? [lastCall] : []),
        request
          ? `<a class="govuk-link" href="detail/?id=${a.id}#production-credentials-request">Requested<span class="govuk-visually-hidden"> for ${escapeHtml(a.name)}</span></a>`
          : 'Not requested'
      ]
    }), '')
}

function renderApplication (data) {
  const found = data.application(query('id'))
  if (!found) { notFound(); return }

  setHeading(found.name)
  const owner = data.user(found.ownerId)
  document.getElementById('admin-application-details').innerHTML = summaryRows([
    ['Application name', escapeHtml(found.name)],
    ['Owner', owner ? `${link(`../../users/detail/?id=${encodeURIComponent(owner.id)}`, owner.name)}<br>${escapeHtml(owner.email)}` : 'Not known'],
    ['Created', formatDate(found.createdAt)],
    ['Client ID', `<span class="apim-credential" id="client-id">${escapeHtml(found.clientId)}</span>`]
  ].concat(inactive.on() ? activityRows(found) : []))

  document.getElementById('admin-application-apis').innerHTML = found.apis.length
    ? `<ul class="govuk-list govuk-list--bullet" id="application-apis">${found.apis.map(api => `<li>${escapeHtml(api.text)}</li>`).join('')}</ul>`
    : '<p class="govuk-body">This application does not use any APIs yet.</p>'

  // Phase 2, production requests for each API: an application can have several requests, and each
  // API in one has its own status. The real service has one request, with one status.
  const perApi = features.isOn(FEATURE)
  const all = data.requests.filter(r => r.applicationId === found.id)
  const requests = perApi ? all : all.slice(0, 1)
  if (requests.length > 1) document.getElementById('production-credentials-request').textContent = 'Production credentials requests'
  document.getElementById('admin-application-request').innerHTML = requests.length
    ? requests.map((request, i) => {
      const apis = perApi ? shownApis(request, found) : []
      return `<dl class="govuk-summary-list" id="application-production-request${i ? '-' + (i + 1) : ''}">${summaryRows([
        ['Reference', link(`../../production-requests/detail/?reference=${request.reference}`, request.reference, 'apim-reference')],
        ['Status', apis.length ? apiStatusList(apis) : statusTag(request.status)],
        ['Submitted', formatDate(request.submittedAt)]
      ])}</dl>`
    }).join('')
    : '<p class="govuk-body">Production credentials have not been requested for this application.</p>'
}

// Phase 2 candidate, 'inactive-applications': where the application stands.
function activityRows (application) {
  const found = inactive.activity(application)
  const status = {
    active: 'Active',
    unknown: 'Not known: activity data could not be read, so it will not be warned or deleted',
    warned: found.state === 'warned' && `${inactive.deletionTag()}<br>Warned on ${escapeHtml(inactive.formatDate(found.warnedAt))}. Deleted ${escapeHtml(inactive.whenDeleted(found))}, unless it is used before then.`
  }[found.state] || 'Active'
  return [
    ['Last API call', escapeHtml(inactive.lastCallText(application))],
    ['Activity', status]
  ]
}

function renderRequests (data) {
  const status = query('status') || ''
  document.getElementById('status').value = status
  const matching = data.requests
    .filter(r => !status || (features.isOn(FEATURE) ? hasStatus(r, status) : r.status === status))
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))

  document.getElementById('requests-count').textContent = `${plural(matching.length, 'request', 'requests')}.`

  document.getElementById('admin-requests').innerHTML = table('Production credentials requests',
    ['Reference', 'Application', 'Organisation', 'Submitted', 'Status'],
    matching.map(r => [
      link(`detail/?reference=${r.reference}`, r.reference, 'apim-reference'),
      data.application(r.applicationId) ? link(`../applications/detail/?id=${r.applicationId}`, r.applicationName) : escapeHtml(r.applicationName),
      escapeHtml(r.organisation),
      formatDate(r.submittedAt),
      requestStatus(r)
    ]), '')
}

// How the data will be used, from an API's own answers or from a request that answered once.
function useSummary (given) {
  return summaryRows(useRows(given, formatDate).map(row => [row.key, escapeHtml(row.value)]))
}

function renderRequest (data) {
  const found = data.request(query('reference'))
  if (!found) { notFound(); return }

  setHeading(found.reference, `Production credentials request ${found.reference}`)
  const perApi = features.isOn(FEATURE) && Array.isArray(found.apiItems)
  document.getElementById('request-status').textContent = STATUS_TEXT[found.status] || found.status
  document.getElementById('admin-request-submitted').textContent = formatDate(found.submittedAt)

  const owner = data.user(found.ownerId)
  const application = data.application(found.applicationId)
  // As the real service: who asked, their organisation and the application, with the APIs named.
  const rows = answerRows(found, formatDate)
  const answer = key => (rows.find(row => row.key === key) || {}).value
  const ORGANISATION = 'Organisation'
  const TEAM = 'Team name (and organisation if external to HMCTS?)'
  document.getElementById('request-who-asked').innerHTML = summaryRows([
    ['Requested by', owner ? `${link(`../../users/detail/?id=${encodeURIComponent(owner.id)}`, owner.name)}<br>${escapeHtml(owner.email)}` : 'Not known'],
    ...(found.organisationType ? [[ORGANISATION, escapeHtml(answer(ORGANISATION))]] : []),
    ['Organisation or team name', escapeHtml(found.organisation)],
    ['Application', application ? link(`../../applications/detail/?id=${application.id}`, application.name) : escapeHtml(found.applicationName)]
  ])

  // As the real service: the request's APIs as a list, or None. The made-up requests name none, so
  // they show their application's, as the backend would have stored them.
  const named = shownApis(found, application).map(api => api.text)
  const list = document.getElementById('request-apis')
  if (list) list.outerHTML = named.length
    ? `<ul class="govuk-list govuk-list--bullet" id="request-apis">${named.map(name => `<li>${escapeHtml(name)}</li>`).join('')}</ul>`
    : '<p class="govuk-body" id="request-apis">None</p>'

  // The same as the requester's page, from the same rows; here the application links to its admin page.
  const apis = document.getElementById('admin-request-apis')
  if (apis && features.isOn(FEATURE)) {
    const shown = shownApis(found, application)
    // Each API has its own status, so the request needs one only when it has no APIs to list.
    document.getElementById('request-status-line').hidden = shown.length > 0
    apis.innerHTML = summaryRows(shown.map(api => [api.text, apiStatusTag(api.status)]))
  }
  // Their answers: the rest of what they gave, as on their own request page.
  const theirAnswers = document.getElementById('request-answers')
  theirAnswers.innerHTML = summaryRows(rows
    .filter(row => !['Application', ORGANISATION, TEAM].includes(row.key))
    .map(row => [row.key, escapeHtml(row.value)]))
  // Phase 2, production requests for each API: the answers given for each one.
  const byApi = answeredApis(found)
  if (byApi.length) {
    theirAnswers.outerHTML = byApi.map(api => `
      <h3 class="govuk-heading-s">${escapeHtml(api.text)}</h3>
      <dl class="govuk-summary-list" data-api-answers="${escapeHtml(api.value)}">${useSummary(api.answers)}</dl>`).join('')
  }

  if (features.isOn(SELF_SERVE)) renderDecision(found, owner, perApi)
}

// Phase 2, getting production credentials yourself: an admin (the Data Access Team are admins) records
// the decision, which in the real service would email the requester.
// Only requests made in this browser can change; the made-up ones from admin-seed.json stay as they are.
const DECISION_KEY = 'ampPrototypeDecisionRecorded'
const DECISIONS = [
  { value: 'APPROVED', text: 'Approved', hint: 'The requester can then sign in and get production credentials.' },
  { value: 'MORE_INFORMATION_NEEDED', text: 'More information needed', hint: 'Say what you need in the message.' },
  { value: 'DECLINED', text: 'Declined', hint: 'Say why in the message.' }
]

function renderDecision (found, owner, perApi) {
  const container = document.getElementById('admin-request-decision')
  const local = !!productionRequests.find(found.reference)
  const who = owner ? `${owner.name} (${owner.email})` : 'the requester'

  let recorded = null
  try {
    recorded = JSON.parse(window.sessionStorage.getItem(DECISION_KEY) || 'null')
    window.sessionStorage.removeItem(DECISION_KEY)
  } catch (e) { /* no banner */ }
  if (recorded && recorded.reference === found.reference && recorded.round) {
    showRoundBanner(found, recorded.round, who)
  } else if (recorded && recorded.reference === found.reference) {
    const email = decisionEmail(found, recorded.decision, requesterLink(found))
    // At the top of the column, above the caption, as GOV.UK places a success banner.
    document.getElementById('admin-heading').parentElement.insertAdjacentHTML('afterbegin', `
      <div class="govuk-notification-banner govuk-notification-banner--success" role="alert" aria-labelledby="decision-banner-title" data-module="govuk-notification-banner" id="decision-recorded">
        <div class="govuk-notification-banner__header">
          <h2 class="govuk-notification-banner__title" id="decision-banner-title">Success</h2>
        </div>
        <div class="govuk-notification-banner__content">
          <h3 class="govuk-notification-banner__heading">Decision recorded</h3>
          <p class="govuk-body">The requester has been emailed.</p>
          <details class="govuk-details govuk-!-margin-bottom-0">
            <summary class="govuk-details__summary"><span class="govuk-details__summary-text">See the email (${escapeHtml(email.template)} template)</span></summary>
            <div class="govuk-details__text" id="decision-email">
              <p class="govuk-body"><strong>Subject:</strong> ${escapeHtml(email.subject)}</p>
              ${email.body}
              <p class="govuk-body">HMCTS API Marketplace</p>
            </div>
          </details>
        </div>
      </div>`)
  }

  const history = found.decisions || []
  document.getElementById('admin-request-history').innerHTML = history.length
    ? `<h2 class="govuk-heading-m">Decisions</h2>${table('Decisions', ['Date', 'Decision', ...(perApi ? ['APIs'] : []), 'Recorded by', 'Message to the requester'],
      history.slice().reverse().map(d => [formatDate(d.decidedAt), statusTag(d.status), ...(perApi ? [escapeHtml((d.apis || []).join(', '))] : []),
        d.decidedBy ? escapeHtml(d.decidedBy.name) : 'Not recorded', escapeHtml(d.note || 'None')]), '')}`
    : ''

  if (!local) {
    container.innerHTML = `
      <h2 class="govuk-heading-m">Record the decision</h2>
      <p class="govuk-body">This request is made-up example data, so its decision cannot be recorded. Try one you made in this browser.</p>`
    return
  }

  if (perApi) {
    renderDecisionsStart(found, who)
    return
  }

  const apis = requestApis(found)
  const radios = DECISIONS.map((d, i) => `
    <div class="govuk-radios__item">
      <input class="govuk-radios__input" id="decision${i ? '-' + (i + 1) : ''}" name="decision" type="radio" value="${d.value}" aria-describedby="decision-${i + 1}-hint">
      <label class="govuk-label govuk-radios__label" for="decision${i ? '-' + (i + 1) : ''}">${escapeHtml(d.text)}</label>
      <div id="decision-${i + 1}-hint" class="govuk-hint govuk-radios__hint">${escapeHtml(d.hint)}</div>
    </div>`).join('')
  const apiChoices = perApi
    ? `<div class="govuk-form-group">
        <fieldset class="govuk-fieldset">
          <legend class="govuk-fieldset__legend govuk-fieldset__legend--s">Which APIs is this decision for?</legend>
          <div class="govuk-checkboxes govuk-checkboxes--small" data-module="govuk-checkboxes">
            ${apis.map((api, i) => `
              <div class="govuk-checkboxes__item">
                <input class="govuk-checkboxes__input" id="decision-apis${i ? '-' + (i + 1) : ''}" name="decision-apis" type="checkbox" value="${escapeHtml(api.text)}">
                <label class="govuk-label govuk-checkboxes__label" for="decision-apis${i ? '-' + (i + 1) : ''}">${escapeHtml(api.text)} ${apiStatusTag(api.status)}</label>
              </div>`).join('')}
          </div>
        </fieldset>
      </div>`
    : ''

  container.innerHTML = `
    <h2 class="govuk-heading-m">Record the decision</h2>
    <p class="govuk-body">Record your decision. We email ${escapeHtml(who)} straight away. If it is approved, they sign in and get their own production credentials.</p>
    <form novalidate id="decision-form">
      ${apiChoices}
      <div class="govuk-form-group">
        <fieldset class="govuk-fieldset">
          <legend class="govuk-fieldset__legend govuk-fieldset__legend--s">Decision</legend>
          <div class="govuk-radios" data-module="govuk-radios">${radios}</div>
        </fieldset>
      </div>
      <div class="govuk-form-group govuk-character-count" data-module="govuk-character-count" data-maxlength="${NOTE_MAX}" id="decision-note-count">
        <label class="govuk-label govuk-label--s" for="decision-note">Message to the requester</label>
        <div class="govuk-hint" id="decision-note-hint">Goes in the email and on their request page. Needed when you decline or ask for more information.</div>
        <textarea class="govuk-textarea govuk-js-character-count" id="decision-note" name="decision-note" rows="4" aria-describedby="decision-note-hint decision-note-info"></textarea>
        <div id="decision-note-info" class="govuk-hint govuk-character-count__message">You can enter up to 2,000 characters</div>
      </div>
      <button type="submit" class="govuk-button" data-module="govuk-button" id="decision-save">Record decision and email ${escapeHtml(owner ? owner.name : 'the requester')}</button>
    </form>`

  // The page is filled after initAll has run, so the character count is started here.
  new CharacterCount(document.getElementById('decision-note-count')) // eslint-disable-line no-new
  const form = document.getElementById('decision-form')
  form.addEventListener('submit', event => {
    event.preventDefault()
    const status = (form.querySelector('input[name="decision"]:checked') || {}).value
    const chosen = Array.from(form.querySelectorAll('input[name="decision-apis"]:checked')).map(input => input.value)
    const note = form.elements['decision-note'].value.trim()
    const errors = []
    if (perApi && !chosen.length) errors.push({ name: 'decision-apis', text: 'Select the APIs this decision is for' })
    errors.push(...decisionErrors(status, note))
    showFormErrors(form, errors)
    if (errors.length) return

    // Who recorded it, kept with the decision for the history and the audit trail.
    const me = user.current()
    const decision = { status, note, apis: perApi ? chosen : [], decidedAt: new Date().toISOString(), decidedBy: { name: me.name, email: me.email } }
    const changes = { decisions: history.concat(decision) }
    if (perApi) {
      const items = found.apiItems.map(api => (chosen.includes(api.text) ? { ...api, status } : api))
      changes.apiItems = items
      const statuses = new Set(items.map(api => api.status))
      if (statuses.size === 1) changes.status = status
    } else {
      changes.status = status
    }
    productionRequests.update(found.reference, changes)
    try {
      window.sessionStorage.setItem(DECISION_KEY, JSON.stringify({ reference: found.reference, decision }))
    } catch (e) { /* the page still shows the decision */ }
    window.location.reload()
  })
}

// The length of the message to the requester. The minimum applies only when a message is needed.
const NOTE_MIN = 10
const NOTE_MAX = 2000

function decisionErrors (status, note) {
  const errors = []
  if (!status) errors.push({ name: 'decision', text: 'Select a decision' })
  // A message is needed for More information needed and Declined, and then has a minimum length.
  // It is optional for the others, but never longer than the maximum.
  const needed = status === 'DECLINED' || status === 'MORE_INFORMATION_NEEDED'
  if (needed && !note) {
    errors.push({ name: 'decision-note', text: 'Tell the requester what you need or why you turned them down' })
  } else if (needed && note.length < NOTE_MIN) {
    errors.push({ name: 'decision-note', text: 'Message must be 10 characters or more' })
  } else if (status !== NOT_DECIDED && note.length > NOTE_MAX) {
    errors.push({ name: 'decision-note', text: 'Message must be 2000 characters or fewer' })
  }
  return errors
}

// The markup the GOV.UK macros render when given an errorMessage, added after the page has loaded.
function showFormErrors (form, errors) {
  const column = form.parentElement
  document.querySelectorAll('.govuk-error-summary, [data-prototype-error]').forEach(el => el.remove())
  form.querySelectorAll('.govuk-form-group--error').forEach(el => el.classList.remove('govuk-form-group--error'))
  form.querySelectorAll('.govuk-textarea--error').forEach(el => el.classList.remove('govuk-textarea--error'))
  document.title = document.title.replace(/^Error: /, '')
  if (!errors.length) return
  document.title = 'Error: ' + document.title
  const firstId = name => (name === 'decision-note' ? 'decision-note' : form.querySelector(`input[name="${name}"]`).id)
  column.insertAdjacentHTML('afterbegin', `
    <div class="govuk-error-summary" data-module="govuk-error-summary" tabindex="-1">
      <div role="alert">
        <h2 class="govuk-error-summary__title">There is a problem</h2>
        <div class="govuk-error-summary__body">
          <ul class="govuk-list govuk-error-summary__list">${errors.map(e => `<li><a href="#${firstId(e.name)}">${escapeHtml(e.text)}</a></li>`).join('')}</ul>
        </div>
      </div>
    </div>`)
  errors.forEach(error => {
    const field = error.name === 'decision-note'
      ? document.getElementById('decision-note')
      : form.querySelector(`input[name="${error.name}"]`).closest('.govuk-radios, .govuk-checkboxes')
    field.closest('.govuk-form-group').classList.add('govuk-form-group--error')
    if (field.tagName === 'TEXTAREA') field.classList.add('govuk-textarea--error')
    field.insertAdjacentHTML('beforebegin', `<p class="govuk-error-message" data-prototype-error><span class="govuk-visually-hidden">Error:</span> ${escapeHtml(error.text)}</p>`)
  })
  column.querySelector('.govuk-error-summary').focus()
}

function requesterLink (found) {
  return `../../../account/production-credentials/view/?reference=${found.reference}`
}

// Phase 2, production requests for each API with getting production credentials yourself: the
// admin records a decision on each API still waiting for one, a page at a time, then checks them
// before anything is saved. The requester gets one email for each decision made: Approved, More
// information needed or Declined, each listing its APIs. Not in the real service.
const NOT_DECIDED = 'NOT_DECIDED'
const WAITING = ['SUBMITTED', 'IN_REVIEW', 'MORE_INFORMATION_NEEDED']
const ROUND_ORDER = ['APPROVED', 'MORE_INFORMATION_NEEDED', 'DECLINED']
// The answers so far, kept in this browser tab only, until they are recorded or cancelled.
const DRAFT_KEY = 'ampPrototypeDecisionDraft'

function readDraft (reference) {
  try {
    const draft = JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) || 'null')
    return draft && draft.reference === reference ? draft : null
  } catch (e) { return null }
}

function writeDraft (draft) {
  try { window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)) } catch (e) { /* lost on the next page */ }
}

function clearDraft () {
  try { window.sessionStorage.removeItem(DRAFT_KEY) } catch (e) { /* nothing kept */ }
}

function waitingApis (found) {
  return requestApis(found).filter(api => WAITING.includes(api.status)).map(api => api.text)
}

function renderDecisionsStart (found, who) {
  const container = document.getElementById('admin-request-decision')
  const waiting = waitingApis(found)
  const total = requestApis(found).length
  container.innerHTML = waiting.length
    ? `
      <h2 class="govuk-heading-m">Record decisions</h2>
      <p class="govuk-body">${waiting.length === total ? `All ${plural(total, 'API', 'APIs')} in this request are` : `${waiting.length} of the ${plural(total, 'API', 'APIs')} in this request ${waiting.length === 1 ? 'is' : 'are'}`} waiting for a decision. You record a decision on each one in turn, then check them all before anything is saved.</p>
      <p class="govuk-body">We then email ${escapeHtml(who)} once for each decision you make: Approved, More information needed or Declined, listing its APIs.</p>
      <a href="../decide/?reference=${encodeURIComponent(found.reference)}&api=1&start=1" role="button" draggable="false" class="govuk-button govuk-button--start" data-module="govuk-button" id="decision-start">
        Record decisions
        <svg class="govuk-button__start-icon" xmlns="http://www.w3.org/2000/svg" width="17.5" height="19" viewBox="0 0 33 40" aria-hidden="true" focusable="false"><path fill="currentColor" d="M0 0h13l20 20-20 20H0l20-20z"/></svg>
      </a>`
    : `
      <h2 class="govuk-heading-m">Record decisions</h2>
      <p class="govuk-body">Every API in this request has a decision.</p>`
}

function showRoundBanner (found, round, who) {
  const counts = round.map(group => `${group.apis.length} ${STATUS_TEXT[group.status].toLowerCase()}`).join(', ')
  const emails = round.map(group => {
    const email = decisionEmail(found, group, requesterLink(found))
    return `
      <details class="govuk-details govuk-!-margin-bottom-2">
        <summary class="govuk-details__summary"><span class="govuk-details__summary-text">See the ${escapeHtml(email.template)} email</span></summary>
        <div class="govuk-details__text">
          <p class="govuk-body"><strong>Subject:</strong> ${escapeHtml(email.subject)}</p>
          ${email.body}
          <p class="govuk-body">HMCTS API Marketplace</p>
        </div>
      </details>`
  }).join('')
  document.getElementById('admin-heading').parentElement.insertAdjacentHTML('afterbegin', `
    <div class="govuk-notification-banner govuk-notification-banner--success" role="alert" aria-labelledby="decision-banner-title" data-module="govuk-notification-banner" id="decision-recorded">
      <div class="govuk-notification-banner__header">
        <h2 class="govuk-notification-banner__title" id="decision-banner-title">Success</h2>
      </div>
      <div class="govuk-notification-banner__content">
        <p class="govuk-notification-banner__heading">Decisions recorded: ${escapeHtml(counts)}</p>
        <p class="govuk-body">We have sent ${escapeHtml(who)} ${plural(round.length, 'email', 'emails')}.</p>
        ${emails}
      </div>
    </div>`)
}

// The request, if this page can be used for it; otherwise the not found page, or a way back.
function requestForDecisions (data) {
  const found = data.request(query('reference'))
  if (!found || !features.isOn(FEATURE) || !features.isOn(SELF_SERVE) || !Array.isArray(found.apiItems)) {
    notFound()
    return null
  }
  if (!productionRequests.find(found.reference)) {
    document.getElementById('admin-content').innerHTML = `
      <h1 class="govuk-heading-l">Decisions cannot be recorded on this request</h1>
      <p class="govuk-body">This request is made-up example data. Try one you made in this browser.</p>`
    return null
  }
  return found
}

function requestPage (found) {
  return `../detail/?reference=${encodeURIComponent(found.reference)}`
}

function cancelLink (found) {
  return `<p class="govuk-body"><a class="govuk-link" href="${requestPage(found)}" id="decisions-cancel">Cancel and go back to the request</a></p>`
}

function wireCancel () {
  const cancel = document.getElementById('decisions-cancel')
  if (cancel) cancel.addEventListener('click', clearDraft)
}

function renderDecide (data) {
  const found = requestForDecisions(data)
  if (!found) return

  let draft = query('start') ? null : readDraft(found.reference)
  if (!draft) {
    draft = { reference: found.reference, apis: waitingApis(found), choices: {} }
    writeDraft(draft)
  }
  // Going back to this page keeps the answers, so the address no longer says to start again.
  if (query('start')) window.history.replaceState(null, '', window.location.pathname + window.location.search.replace(/&start=1/, ''))
  if (!draft.apis.length) { window.location.replace(requestPage(found)); return }
  const index = Math.min(Math.max(parseInt(query('api'), 10) || 1, 1), draft.apis.length)
  const api = draft.apis[index - 1]
  const chosen = draft.choices[api] || {}
  const changing = !!query('change')
  const owner = data.user(found.ownerId)
  const heading = `What is your decision on ${api}?`
  const own = answeredApis(found).find(item => item.text === api)
  document.title = `${heading} - HMCTS API Marketplace - GOV.UK`

  const application = applications.find(found.applicationId)
  const added = !!(application && application.production)
  const options = DECISIONS
    .map(d => (d.value === 'APPROVED' && added ? { ...d, hint: 'It is added to their production credentials straight away. Their client ID and secret stay the same.' } : d))
    .concat({ value: NOT_DECIDED, text: 'Not decided yet', hint: 'It stays as it is and is not in the emails this time.' })
  const radios = options.map((d, i) => `
    ${d.value === NOT_DECIDED ? '<div class="govuk-radios__divider">or</div>' : ''}
    <div class="govuk-radios__item">
      <input class="govuk-radios__input" id="decision${i ? '-' + (i + 1) : ''}" name="decision" type="radio" value="${d.value}" aria-describedby="decision-${i + 1}-hint"${chosen.status === d.value ? ' checked' : ''}>
      <label class="govuk-label govuk-radios__label" for="decision${i ? '-' + (i + 1) : ''}">${escapeHtml(d.text)}</label>
      <div id="decision-${i + 1}-hint" class="govuk-hint govuk-radios__hint">${escapeHtml(d.hint)}</div>
    </div>`).join('')

  document.getElementById('admin-decide').innerHTML = `
    <form novalidate id="decision-form">
      <div class="govuk-form-group">
        <fieldset class="govuk-fieldset">
          <legend class="govuk-fieldset__legend govuk-fieldset__legend--l">
            <span class="govuk-caption-l">${escapeHtml(found.reference)}: API ${index} of ${draft.apis.length}</span>
            <h1 class="govuk-fieldset__heading" id="admin-heading">${escapeHtml(heading)}</h1>
          </legend>
          <p class="govuk-body">Application: ${escapeHtml(found.applicationName)}. Requested by ${escapeHtml(owner ? owner.name : 'not known')}, ${escapeHtml(found.organisation)}.</p>
          <h2 class="govuk-heading-m">${own ? `Their answers about ${escapeHtml(api)}` : 'Their answers, for every API in the request'}</h2>
          <dl class="govuk-summary-list" id="decision-answers">${useSummary(own ? own.answers : found)}</dl>
          <h2 class="govuk-heading-m">Your decision</h2>
          <div class="govuk-radios" data-module="govuk-radios">${radios}</div>
        </fieldset>
      </div>
      <div class="govuk-form-group govuk-character-count" data-module="govuk-character-count" data-maxlength="${NOTE_MAX}" id="decision-note-count">
        <label class="govuk-label govuk-label--s" for="decision-note">Message to the requester about ${escapeHtml(api)}</label>
        <div class="govuk-hint" id="decision-note-hint">Goes in the email and on their request page. Needed when you decline or ask for more information.</div>
        <textarea class="govuk-textarea govuk-js-character-count" id="decision-note" name="decision-note" rows="4" aria-describedby="decision-note-hint decision-note-info">${escapeHtml(chosen.note || '')}</textarea>
        <div id="decision-note-info" class="govuk-hint govuk-character-count__message">You can enter up to 2,000 characters</div>
      </div>
      <button type="submit" class="govuk-button" data-module="govuk-button" id="decision-continue">Continue</button>
    </form>
    ${cancelLink(found)}`

  new CharacterCount(document.getElementById('decision-note-count')) // eslint-disable-line no-new
  wireCancel()
  const form = document.getElementById('decision-form')
  form.addEventListener('submit', event => {
    event.preventDefault()
    const status = (form.querySelector('input[name="decision"]:checked') || {}).value
    const note = form.elements['decision-note'].value.trim()
    const errors = decisionErrors(status, note)
    showFormErrors(form, errors)
    if (errors.length) return
    draft.choices[api] = { status, note: status === NOT_DECIDED ? '' : note }
    writeDraft(draft)
    const unanswered = draft.apis.findIndex(name => !draft.choices[name])
    window.location.href = changing || unanswered === -1
      ? `../check-decisions/?reference=${encodeURIComponent(found.reference)}`
      : `./?reference=${encodeURIComponent(found.reference)}&api=${unanswered + 1}`
  })
}

// The decisions made, grouped as the emails go: one for each decision, listing its APIs. Once an
// application has production credentials, APIs approved later are added to them straight away, as
// the client ID and secret stay the same, so the Approved email says so instead of asking the
// requester to get credentials.
function roundOf (draft, found) {
  const application = applications.find(found.applicationId)
  const added = !!(application && application.production)
  return ROUND_ORDER.map(status => {
    const apis = draft.apis.filter(api => draft.choices[api].status === status)
    return { status, apis, messages: apis.map(api => ({ api, note: draft.choices[api].note })), ...(status === 'APPROVED' && added ? { addedToCredentials: true } : {}) }
  }).filter(group => group.apis.length)
}

function renderCheckDecisions (data) {
  const found = requestForDecisions(data)
  if (!found) return
  const draft = readDraft(found.reference)
  const decide = `../decide/?reference=${encodeURIComponent(found.reference)}`
  if (!draft) { window.location.replace(`${decide}&api=1&start=1`); return }
  const unanswered = draft.apis.findIndex(name => !draft.choices[name])
  if (unanswered !== -1) { window.location.replace(`${decide}&api=${unanswered + 1}`); return }

  const owner = data.user(found.ownerId)
  const who = owner ? `${owner.name} (${owner.email})` : 'the requester'
  const round = roundOf(draft, found)
  const undecided = draft.apis.filter(api => draft.choices[api].status === NOT_DECIDED)
  document.title = 'Check your decisions - HMCTS API Marketplace - GOV.UK'

  const rows = draft.apis.map((api, i) => {
    const choice = draft.choices[api]
    const value = choice.status === NOT_DECIDED
      ? 'Not decided yet'
      : `${statusTag(choice.status)}${choice.note ? `<p class="govuk-body govuk-!-margin-top-2 govuk-!-margin-bottom-0">${escapeHtml(choice.note)}</p>` : ''}`
    return `
      <div class="govuk-summary-list__row">
        <dt class="govuk-summary-list__key">${escapeHtml(api)}</dt>
        <dd class="govuk-summary-list__value">${value}</dd>
        <dd class="govuk-summary-list__actions"><a class="govuk-link" href="${decide}&api=${i + 1}&change=1">Change<span class="govuk-visually-hidden"> the decision on ${escapeHtml(api)}</span></a></dd>
      </div>`
  }).join('')

  const emails = round.map(group => {
    const email = decisionEmail(found, group, requesterLink(found))
    return `
      <details class="govuk-details govuk-!-margin-bottom-3">
        <summary class="govuk-details__summary"><span class="govuk-details__summary-text">${escapeHtml(email.template)} email: ${escapeHtml(group.apis.join(', '))}</span></summary>
        <div class="govuk-details__text">
          <p class="govuk-body"><strong>Subject:</strong> ${escapeHtml(email.subject)}</p>
          ${email.body}
          <p class="govuk-body">HMCTS API Marketplace</p>
        </div>
      </details>`
  }).join('')

  document.getElementById('admin-check-decisions').innerHTML = `
    <span class="govuk-caption-l">${escapeHtml(found.reference)}</span>
    <h1 class="govuk-heading-l" id="admin-heading">Check your decisions</h1>
    <dl class="govuk-summary-list" id="decisions-summary">${rows}</dl>
    ${round.length
      ? `
        <h2 class="govuk-heading-m">Emails to ${escapeHtml(owner ? owner.name : 'the requester')}</h2>
        <p class="govuk-body">We will send ${escapeHtml(who)} ${plural(round.length, 'email', 'emails')}, one for each decision you have made.</p>
        ${emails}
        ${undecided.length ? `<p class="govuk-body">${escapeHtml(undecided.join(', '))} ${undecided.length === 1 ? 'is' : 'are'} not in these emails, as you have not decided yet.</p>` : ''}
        <form novalidate id="decisions-form">
          <button type="submit" class="govuk-button" data-module="govuk-button" id="decisions-save">Record decisions and email ${escapeHtml(owner ? owner.name : 'the requester')}</button>
        </form>`
      : `
        <div class="govuk-inset-text">You have not made a decision on any API, so there is nothing to record. Change a decision, or go back to the request.</div>`}
    ${cancelLink(found)}`

  wireCancel()
  const form = document.getElementById('decisions-form')
  if (!form) return
  form.addEventListener('submit', event => {
    event.preventDefault()
    const me = user.current()
    const decidedAt = new Date().toISOString()
    const decidedBy = { name: me.name, email: me.email }
    // One history row for each API, all with the same time.
    const added = round.flatMap(group => group.messages.map(item => ({ status: group.status, note: item.note, apis: [item.api], decidedAt, decidedBy })))
    const items = found.apiItems.map(api => {
      const choice = draft.choices[api.text]
      return choice && choice.status !== NOT_DECIDED ? { ...api, status: choice.status } : api
    })
    const changes = { decisions: (found.decisions || []).concat(added), apiItems: items }
    const statuses = new Set(items.map(api => api.status))
    if (statuses.size === 1) changes.status = items[0].status
    productionRequests.update(found.reference, changes)
    // In the real service the backend would grant the API's role and make its subscription key.
    const approved = round.find(group => group.addedToCredentials)
    if (approved) {
      const application = applications.find(found.applicationId)
      productionCredentials.generate(application.id, application.apis.filter(api => approved.apis.includes(api.text)))
    }
    clearDraft()
    try {
      window.sessionStorage.setItem(DECISION_KEY, JSON.stringify({ reference: found.reference, round }))
    } catch (e) { /* the page still shows the decisions */ }
    window.location.href = requestPage(found)
  })
}

const RENDERERS = {
  '': renderOverview,
  users: renderUsers,
  'users/detail': renderUser,
  applications: renderApplications,
  'applications/detail': renderApplication,
  'production-requests': renderRequests,
  'production-requests/detail': renderRequest,
  'production-requests/decide': renderDecide,
  'production-requests/check-decisions': renderCheckDecisions
}

async function start () {
  const current = page()
  if (current === null || !(current in RENDERERS)) return
  const content = document.getElementById('admin-content')
  const denied = document.getElementById('admin-denied')
  if (!user.isAdmin()) {
    denied.hidden = false
    document.title = 'Page not found - HMCTS API Marketplace - GOV.UK'
    return
  }
  RENDERERS[current](await loadData())
  content.hidden = false
}

start()
