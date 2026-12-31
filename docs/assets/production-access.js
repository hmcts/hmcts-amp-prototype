import { applications, productionRequests, productionCredentials, user } from './store.js?v=d867033512'
import { features } from './features.js?v=d867033512'
import { FEATURE as PER_API, TAG_CLASS, coverage, requestApis, shownApis, statusTag } from './request-apis.js?v=d867033512'

// Phase 2: getting production credentials yourself (feature 'production-credentials-self-serve').
// Not in the real service, where nothing moves a request on from Submitted and production
// credentials are made by hand and shared outside the product. Here the Data Access Team record
// their decision on the Admin pages (admin.js), the requester is emailed, and
// once signed in they generate their own production credentials, seeing the secret once.

export const FEATURE = 'production-credentials-self-serve'

const SECRET_KEY = 'ampPrototypeProductionSecret'
// Phase 2, 'regenerate-client-secret': regenerating the production secret. Regenerating the Try it
// now one is in the real service (AMP-1404), so it is not behind the switch.
const REGENERATE = 'regenerate-client-secret'

export function on () {
  return features.isOn(FEATURE)
}

function escapeHtml (value) {
  const div = document.createElement('div')
  div.textContent = value == null ? '' : String(value)
  return div.innerHTML
}

function formatDate (iso) {
  const parsed = new Date(iso)
  return Number.isNaN(parsed.getTime())
    ? iso
    : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(parsed)
}

function row (key, value, action) {
  return `
    <div class="govuk-summary-list__row${action === null ? ' govuk-summary-list__row--no-actions' : ''}">
      <dt class="govuk-summary-list__key">${escapeHtml(key)}</dt>
      <dd class="govuk-summary-list__value">${value}</dd>${action ? `
      <dd class="govuk-summary-list__actions">
        <a class="govuk-link" href="${action.href}" id="${action.id}">${action.text}<span class="govuk-visually-hidden"> ${action.hidden}</span></a>
      </dd>` : ''}
    </div>`
}

function query (name) {
  return new URLSearchParams(window.location.search).get(name)
}

function list (items) {
  return items.length === 1
    ? escapeHtml(items[0])
    : `${items.slice(0, -1).map(escapeHtml).join(', ')} and ${escapeHtml(items[items.length - 1])}`
}

// The application's APIs that the Data Access Team have approved for production. With requests
// for each API, each API has its own outcome; without, an approved request covers the APIs it
// named (or, for a request that named none, the whole application).
export function approvedApis (application) {
  if (features.isOn(PER_API)) {
    return coverage(application).filter(entry => entry.status === 'APPROVED').map(entry => entry.api)
  }
  const request = productionRequests.forApplication(application.id)
  if (!request || request.status !== 'APPROVED') return []
  const names = requestApis(request).map(api => api.text)
  return application.apis.filter(api => !names.length || names.includes(api.text))
}

// Approved APIs that do not have production credentials yet.
export function readyApis (application) {
  const done = (application.production && application.production.apis) || []
  return approvedApis(application).filter(api => !done.some(key => key.value === api.value))
}

// The Data Access Team's address, for sending more information. Made up.
export const DATA_ACCESS_TEAM_EMAIL = 'data-access-team@example.com'

const DECISION_TEXT = {
  APPROVED: 'Approved',
  MORE_INFORMATION_NEEDED: 'More information needed',
  DECLINED: 'Declined'
}

// The email the requester gets when a decision is recorded. The real service would send each
// decision with its own GOV.UK Notify template (Approved, More information needed, Declined),
// filling in the application, the reference, the APIs and, if the admin wrote one, their message.
// Here the admin page shows it. `link` is the request page, relative to the caller.
// With requests for each API, the decisions recorded together are sent as one email for each
// decision: `decision.apis` names its APIs and `decision.messages` holds each API's message.
const DECISION_TEMPLATES = {
  APPROVED: {
    subject: 'Approved',
    heading: 'Your production access request is approved',
    next: 'Sign in to the HMCTS API Marketplace to get your production credentials. We do not send credentials by email. You will see the client secret only once, so have somewhere secure to keep it first, such as a key vault.'
  },
  MORE_INFORMATION_NEEDED: {
    subject: 'More information needed',
    heading: 'We need more information about your production access request',
    next: `The Data Access Team need more information before they can make a decision. Email it to them at <a class="govuk-link" href="mailto:${DATA_ACCESS_TEAM_EMAIL}">${DATA_ACCESS_TEAM_EMAIL}</a>, quoting your request reference.`
  },
  DECLINED: {
    subject: 'Declined',
    heading: 'Your production access request is declined'
  }
}

function message (decision, paragraph) {
  const notes = (decision.messages || []).filter(item => item.note)
  if (notes.length) {
    return paragraph('Message from the Data Access Team:') +
      `<ul class="govuk-list govuk-list--bullet">${notes.map(item => `<li>${escapeHtml(item.api)}: ${escapeHtml(item.note)}</li>`).join('')}</ul>`
  }
  return decision.note ? paragraph('Message from the Data Access Team:') + paragraph(escapeHtml(decision.note)) : ''
}

// For APIs approved once the application already has production credentials: the requester
// creates a subscription key for each, and the client ID and secret stay the same.
const keyWord = apis => (apis.length === 1 ? 'key' : 'keys')
const createKeys = apis => `Sign in to the HMCTS API Marketplace to create your production subscription ${keyWord(apis)} for ${list(apis)}. We do not send keys by email. Your production client ID and secret stay the same.`

export function decisionEmail (request, decision, link) {
  const template = DECISION_TEMPLATES[decision.status]
  const next = decision.hasCredentials ? createKeys(decision.apis || []) : template.next
  const paragraph = text => `<p class="govuk-body">${text}</p>`
  const apis = decision.apis && decision.apis.length ? `<br>APIs: ${list(decision.apis)}` : ''
  return {
    template: DECISION_TEXT[decision.status],
    subject: `Production access request ${request.reference}: ${template.subject}`,
    body: `
      <h3 class="govuk-heading-s">${template.heading}</h3>
      ${paragraph(`Application: ${escapeHtml(request.applicationName)}<br>Request reference: ${escapeHtml(request.reference)}${apis}`)}
      ${next ? paragraph(next) : ''}
      ${message(decision, paragraph)}
      ${paragraph(`View your request: <a class="govuk-link" href="${link}">${escapeHtml(request.reference)}</a>`)}
      ${paragraph('If you have any questions, contact us through Help and support.')}`
  }
}

function banner (title, html, success, id = 'production-banner') {
  return `
    <div class="govuk-notification-banner${success ? ' govuk-notification-banner--success' : ''}" role="${success ? 'alert' : 'region'}" aria-labelledby="${id}-title" data-module="govuk-notification-banner" id="${id}">
      <div class="govuk-notification-banner__header">
        <h2 class="govuk-notification-banner__title" id="${id}-title">${escapeHtml(title)}</h2>
      </div>
      <div class="govuk-notification-banner__content">${html}</div>
    </div>`
}

// The decisions on one API in a request, newest first. A decision that names no APIs was on the
// whole request, so it counts for each of them.
function apiDecisions (request, name) {
  return (request.decisions || [])
    .filter(decision => !(decision.apis || []).length || decision.apis.includes(name))
    .reverse()
}

function decisionMessage (note) {
  return `<p class="govuk-body govuk-!-margin-bottom-0"><strong>Message from the Data Access Team</strong><br>${escapeHtml(note).replace(/\n/g, '<br>')}</p>`
}

// Request page, with requests for each API: when the decision on an API was made and the message
// that came with it, shown under its status. Any earlier decisions, such as More information
// needed before it was approved, are under a link.
export function apiDecisionHtml (request, api) {
  const [latest, ...earlier] = apiDecisions(request, api.text)
  if (!on() || !latest) return ''
  return `
    <p class="govuk-body govuk-!-margin-top-2 govuk-!-margin-bottom-2">Decision made on ${formatDate(latest.decidedAt)}</p>
    ${latest.note ? decisionMessage(latest.note) : ''}
    ${earlier.length ? `
    <details class="govuk-details govuk-!-margin-top-3 govuk-!-margin-bottom-0">
      <summary class="govuk-details__summary"><span class="govuk-details__summary-text">Earlier decisions<span class="govuk-visually-hidden"> on ${escapeHtml(api.text)}</span></span></summary>
      <div class="govuk-details__text">${earlier.map((decision, i) => `
        <div${i ? ' class="govuk-!-margin-top-4"' : ''}>
          <p class="govuk-body govuk-!-margin-bottom-2">${statusTag(decision.status, null, 'apim-tag--nowrap')}<br>Decision made on ${formatDate(decision.decidedAt)}</p>
          ${decision.note ? decisionMessage(decision.note) : ''}
        </div>`).join('')}
      </div>
    </details>` : ''}`
}

// Request page: what was decided, and the way to the credentials once approved.
function renderRequestOutcome () {
  const container = document.getElementById('request-outcome')
  const request = productionRequests.find(query('reference'))
  if (!container || !request) return
  // The status tag takes the status's colour once a decision is recorded, as on the admin pages.
  const tag = document.getElementById('request-status')
  const statuses = new Set(features.isOn(PER_API) && requestApis(request).length
    ? requestApis(request).map(api => api.status)
    : [request.status])
  if (tag && statuses.size === 1) {
    tag.classList.remove('govuk-tag--blue')
    tag.classList.add(TAG_CLASS[[...statuses][0]] || 'govuk-tag--blue')
  }
  const application = applications.find(request.applicationId)
  const decisions = request.decisions || []
  const latest = decisions[decisions.length - 1]
  const parts = []

  if (application) {
    const ready = readyApis(application)
    const done = (application.production && application.production.apis) || []
    const fromThis = requestApis(request).map(api => api.text)
    const readyHere = ready.filter(api => !fromThis.length || fromThis.includes(api.text))
    const doneHere = done.filter(api => !fromThis.length || fromThis.includes(api.text))
    if (readyHere.length) {
      parts.push(banner('Production access approved', `
        <p class="govuk-notification-banner__heading">You can now ${application.production ? `create ${readyHere.length === 1 ? 'a production subscription key' : 'production subscription keys'}` : 'get production credentials'} for ${escapeHtml(application.name)}.</p>
        <p class="govuk-body">Approved: ${list(readyHere.map(api => api.text))}.</p>
        <a class="govuk-button govuk-!-margin-bottom-0" href="../../applications/production/?id=${application.id}" id="get-production-credentials">${application.production ? `Create subscription ${keyWord(readyHere)}` : 'Get production credentials'}</a>`, true))
    } else if (doneHere.length) {
      parts.push(`<p class="govuk-body" id="production-collected">You got production credentials for ${list(doneHere.map(api => api.text))} on ${formatDate(doneHere[0].createdAt)}.
        <a class="govuk-link" href="../../applications/detail/?id=${application.id}#production">See them on the application page</a>.</p>`)
    }
  }

  // With requests for each API, each message is with its API in the list, so only what to do is here.
  const apis = features.isOn(PER_API) ? shownApis(request, application) : []
  const needMore = apis.filter(api => api.status === 'MORE_INFORMATION_NEEDED').map(api => api.text)
  if (apis.length) {
    if (needMore.length) {
      parts.push(banner('Important', `
        <p class="govuk-notification-banner__heading">The Data Access Team need more information about ${list(needMore)} before they can decide.</p>
        <p class="govuk-body">Read their ${needMore.length === 1 ? 'message' : 'message for each API'} under ‘APIs in this request’. Email the information to them at <a class="govuk-link" href="mailto:${DATA_ACCESS_TEAM_EMAIL}">${DATA_ACCESS_TEAM_EMAIL}</a>, quoting your request reference, ${escapeHtml(request.reference)}.</p>`, false, 'more-information-banner'))
    }
  } else if (latest && latest.status === 'MORE_INFORMATION_NEEDED') {
    parts.push(banner('Important', `
      <p class="govuk-notification-banner__heading">The Data Access Team need more information before they can decide.</p>
      ${latest.note ? `<p class="govuk-body">${escapeHtml(latest.note)}</p>` : ''}
      <p class="govuk-body">Email it to them at <a class="govuk-link" href="mailto:${DATA_ACCESS_TEAM_EMAIL}">${DATA_ACCESS_TEAM_EMAIL}</a>, quoting your request reference, ${escapeHtml(request.reference)}.</p>`, false, 'more-information-banner'))
  } else if (latest && latest.note) {
    parts.push(`<div class="govuk-inset-text" id="decision-note">Message from the Data Access Team, ${formatDate(latest.decidedAt)}: ${escapeHtml(latest.note)}</div>`)
  }
  container.innerHTML = parts.join('')
}

// Application page: anything waiting to be collected, and the production credentials once made.
function renderApplicationProduction () {
  const ready = document.getElementById('production-ready')
  const section = document.getElementById('production-section')
  const application = applications.find(query('id'))
  if (!ready || !section || !application) return

  const waiting = readyApis(application)
  // With requests for each API, the table's links do this job, so the box is left out.
  ready.innerHTML = waiting.length && !features.isOn(PER_API)
    ? `<div class="govuk-inset-text">
        Production access has been approved for ${list(waiting.map(api => api.text))}.
        <p class="govuk-body govuk-!-margin-top-2 govuk-!-margin-bottom-0"><a class="govuk-button govuk-!-margin-bottom-0" href="../production/?id=${application.id}" id="get-production-credentials">${application.production ? `Create subscription ${keyWord(waiting)}` : 'Get production credentials'}</a></p>
      </div>`
    : ''

  const production = application.production
  section.hidden = !production
  if (!production) return
  // With regenerating on, the secret's row has a Regenerate action, so the other rows say they have none.
  const regenerate = features.isOn(REGENERATE)
  const none = regenerate ? null : undefined
  document.getElementById('production-credentials').innerHTML =
    row('Client ID', `<span class="apim-credential" id="production-client-id">${production.clientId}</span>`, none) +
    row('Client secret', `<span class="apim-credential" id="production-masked-secret">${maskedSecret(production)}</span><br><span class="govuk-hint">Shown once, on ${formatDate(production.secretCreatedAt)}.</span>`,
      regenerate ? { href: `../production/regenerate/?id=${application.id}`, text: 'Regenerate', hidden: 'production client secret', id: 'regenerate-production-secret' } : none) +
    row('Created', formatDate(production.createdAt), none)
  // The Production APIs table under these is filled in by applications.js, like Try it now's.
}

// Like the Try it now secret: its first 3 characters, then ****. Credentials made by an older
// prototype kept no hint, so they get a made-up one.
function maskedSecret (production) {
  return `${production.secretHint || production.clientId.replace(/-/g, '').slice(-3)}****`
}

// The requests whose approved APIs are waiting for production credentials or a subscription key.
// With requests for each API, an application can have more than one.
function readyRequests (application) {
  const ready = readyApis(application).map(api => api.value)
  if (!ready.length) return []
  if (!features.isOn(PER_API)) return [productionRequests.forApplication(application.id)]
  return [...new Map(coverage(application)
    .filter(entry => entry.request && ready.includes(entry.api.value))
    .map(entry => [entry.request.reference, entry.request])).values()]
}

// Your account: say when credentials are waiting, so someone who signs in from the email sees it.
// Each request is named by its reference and, as in My requests, links to its own page, which has
// the button to get them.
function renderAccountNotice () {
  const heading = document.querySelector('h1')
  if (!document.getElementById('tab-requests') || !heading || !user.current()) return
  const waiting = applications.all().flatMap(readyRequests)
  if (!waiting.length) return
  heading.insertAdjacentHTML('beforebegin', banner('Production credentials ready', `
    <p class="govuk-notification-banner__heading">Production access has been approved. You can now get production credentials or subscription keys for:</p>
    <ul class="govuk-list">${waiting.map(request =>
      `<li><a class="govuk-notification-banner__link" href="production-credentials/view/?reference=${encodeURIComponent(request.reference)}">${escapeHtml(request.reference)}</a></li>`).join('')}</ul>`))
}

function page () {
  const path = window.location.pathname.replace(/index\.html$/, '')
  const match = path.match(/account\/applications\/(production.*)$/)
  return match ? match[1].replace(/\/$/, '') : null
}

function requireApplication () {
  const application = applications.find(query('id'))
  if (!application) window.location.href = '../'.repeat(page() === 'production' ? 1 : 2)
  return application
}

function fillName (application) {
  document.querySelectorAll('[data-application-name]').forEach(el => { el.textContent = application.name })
  document.querySelectorAll('[data-application-link]').forEach(el => {
    el.setAttribute('href', `${page() === 'production' ? '../' : '../../'}detail/?id=${application.id}#production`)
  })
}

// Before you generate: what you get, a warning about the secret, and the terms of use.
function renderGet () {
  const application = requireApplication()
  if (!application) return
  fillName(application)
  const waiting = readyApis(application)
  const adding = !!application.production
  const form = document.getElementById('production-form')

  if (!waiting.length) {
    document.getElementById('production-nothing').hidden = false
    form.hidden = true
    document.getElementById('production-intro').hidden = true
    return
  }

  document.getElementById('production-approved-apis').innerHTML = waiting.map(api => `<li>${escapeHtml(api.text)}</li>`).join('')
  const what = `production subscription ${keyWord(waiting)}`
  document.getElementById('production-new').hidden = adding
  document.getElementById('production-adding').hidden = !adding
  if (adding) {
    document.getElementById('production-heading').textContent = `Create ${what}`
    document.getElementById('production-generate').textContent = `Create ${what}`
  }
  document.title = `${document.getElementById('production-heading').textContent} - HMCTS API Marketplace - GOV.UK`

  form.addEventListener('submit', event => {
    event.preventDefault()
    const terms = document.getElementById('production-terms')
    const group = terms.closest('.govuk-form-group')
    const column = form.parentElement
    column.querySelectorAll('.govuk-error-summary, [data-prototype-error]').forEach(el => el.remove())
    group.classList.remove('govuk-form-group--error')
    document.title = document.title.replace(/^Error: /, '')
    if (!terms.checked) {
      const message = 'Confirm that you agree to the production terms of use'
      document.title = 'Error: ' + document.title
      column.querySelector('.govuk-caption-l').insertAdjacentHTML('beforebegin', `
        <div class="govuk-error-summary" data-module="govuk-error-summary" tabindex="-1">
          <div role="alert">
            <h2 class="govuk-error-summary__title">There is a problem</h2>
            <div class="govuk-error-summary__body">
              <ul class="govuk-list govuk-error-summary__list"><li><a href="#production-terms">${message}</a></li></ul>
            </div>
          </div>
        </div>`)
      group.classList.add('govuk-form-group--error')
      group.querySelector('.govuk-checkboxes').insertAdjacentHTML('beforebegin',
        `<p class="govuk-error-message" data-prototype-error><span class="govuk-visually-hidden">Error:</span> ${message}</p>`)
      column.querySelector('.govuk-error-summary').focus()
      return
    }

    // The real service would call Entra and APIM here, which can take a while.
    const status = document.getElementById('create-status')
    status.hidden = false
    document.getElementById('create-status-message').textContent = adding
      ? `Creating your ${what}. This can take up to a minute`
      : 'Creating your production credentials. This can take up to a minute'
    document.getElementById('create-status-dots').textContent = '...'
    document.getElementById('production-generate').disabled = true

    const result = productionCredentials.generate(application.id, waiting)
    try {
      window.sessionStorage.setItem(SECRET_KEY, JSON.stringify({ applicationId: application.id, secret: result.secret, added: result.added.map(api => api.value) }))
    } catch (e) { /* the next page says the secret is no longer shown */ }
    window.setTimeout(() => { window.location.href = `created/?id=${application.id}` }, 1200)
  })
}

// The credentials, with the secret shown once: reloading the page does not show it again.
function renderCreated () {
  const application = requireApplication()
  if (!application || !application.production) return
  fillName(application)
  let shown = null
  try {
    shown = JSON.parse(window.sessionStorage.getItem(SECRET_KEY) || 'null')
    window.sessionStorage.removeItem(SECRET_KEY)
  } catch (e) { /* treated as already shown */ }
  if (shown && shown.applicationId !== application.id) shown = null

  const production = application.production
  const added = shown ? production.apis.filter(api => shown.added.includes(api.value)) : []
  const secret = shown && shown.secret
  const regenerated = shown && shown.regenerated

  document.getElementById('production-panel-title').textContent = regenerated
    ? 'New client secret created'
    : secret ? 'Production credentials created' : shown ? `Production subscription ${keyWord(added)} created` : 'Production credentials'
  document.title = `${document.getElementById('production-panel-title').textContent} - HMCTS API Marketplace - GOV.UK`
  document.getElementById('production-client-id').textContent = production.clientId

  document.getElementById('production-secret-once').hidden = !secret
  document.getElementById('production-secret-gone').hidden = !!secret || (shown && !regenerated && added.length > 0)
  document.getElementById('production-secret-same').hidden = !(shown && !secret && added.length)
  if (secret) document.getElementById('production-secret').textContent = secret

  const keys = added.length ? added : (regenerated ? [] : production.apis)
  document.getElementById('production-keys-section').hidden = !keys.length
  document.getElementById('production-keys').innerHTML = keys.map(api =>
    row(api.text, `<span class="apim-credential">${api.subscriptionKey}</span>`)).join('')
  document.getElementById('production-token-client-id').textContent = production.clientId
}

function renderRegenerate () {
  const application = requireApplication()
  if (!application) return
  fillName(application)
  if (!application.production || !features.isOn(REGENERATE)) {
    window.location.href = `../../detail/?id=${application.id}#production`
    return
  }
  document.getElementById('regenerate-secret').addEventListener('click', event => {
    event.preventDefault()
    const secret = productionCredentials.regenerateSecret(application.id)
    try {
      window.sessionStorage.setItem(SECRET_KEY, JSON.stringify({ applicationId: application.id, secret, added: [], regenerated: true }))
    } catch (e) { /* as above */ }
    window.location.href = `../created/?id=${application.id}`
  })
}

if (on()) {
  const current = page()
  if (current === 'production') renderGet()
  if (current === 'production/created') renderCreated()
  if (current === 'production/regenerate') renderRegenerate()
  if (/account\/applications\/detail\/?/.test(window.location.pathname)) renderApplicationProduction()
  if (/account\/production-credentials\/view\/?/.test(window.location.pathname)) renderRequestOutcome()
  renderAccountNotice()
}
