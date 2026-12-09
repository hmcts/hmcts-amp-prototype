import { features } from './features.js?v=439cb53451'
import { applications } from './store.js?v=439cb53451'

// Phase 2 candidate, 'inactive-applications': an application that makes no successful API call
// for 90 days is warned, by email and on its pages, and deleted 30 days later unless it is used
// again. From the design "Inactive applications: detection, warning and removal".
//
// In the real service the backend would hold `lastApiCallAt` (from API Management) and a daily
// job would warn and delete. Here the date sits on the application in this browser, the state is
// worked out from it each time a page loads, and a "Prototype only" panel on the application page
// moves the date so each state can be shown.

export const FEATURE = 'inactive-applications'
export const WARN_AFTER_DAYS = 90
export const DELETE_AFTER_WARNING_DAYS = 30

const DAY = 24 * 60 * 60 * 1000
const DELETED_KEY = 'ampPrototypeInactiveDeleted'

export function on () {
  return features.isOn(FEATURE)
}

function escapeHtml (value) {
  const div = document.createElement('div')
  div.textContent = value
  return div.innerHTML
}

export function formatDate (iso) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))
}

function daysAgo (days) {
  return new Date(Date.now() - days * DAY).toISOString()
}

// Where an application stands. `state` is:
//   'active'  - used in the last 90 days, or created less than 90 days ago and not used yet
//   'warned'  - 90 days or more with no call: the warning has gone and deletion is due on `deletesOn`
//   'deleted' - 30 days after the warning with still no call: the daily job deletes it
//   'unknown' - the activity data could not be read, so nothing is done to it (R5 in the design)
// An application never called counts from the day it was made. The design leaves this open: as
// written, its job skips an application with no last call, so one never used would never be deleted.
export function activity (application, now = Date.now()) {
  if (application.activityUnknown) return { state: 'unknown' }
  const lastApiCallAt = application.lastApiCallAt || null
  const since = new Date(lastApiCallAt || application.createdAt).getTime()
  const warnedAt = since + WARN_AFTER_DAYS * DAY
  const deletesOn = warnedAt + DELETE_AFTER_WARNING_DAYS * DAY
  const result = {
    lastApiCallAt,
    warnedAt: new Date(warnedAt).toISOString(),
    deletesOn: new Date(deletesOn).toISOString(),
    daysLeft: Math.ceil((deletesOn - now) / DAY)
  }
  if (now < warnedAt) return { ...result, state: 'active' }
  if (now < deletesOn) return { ...result, state: 'warned' }
  return { ...result, state: 'deleted' }
}

// The "Last API call" value, as the application page and the lists show it.
export function lastCallText (application) {
  const found = activity(application)
  if (found.state === 'unknown') return 'Not known'
  return found.lastApiCallAt ? formatDate(found.lastApiCallAt) : 'Not called yet'
}

// "in 3 days, on 6 December 2026", "tomorrow, 4 December 2026" or "today, 3 December 2026".
export function whenDeleted (found) {
  const date = formatDate(found.deletesOn)
  if (found.daysLeft <= 0) return `today, ${date}`
  if (found.daysLeft === 1) return `tomorrow, ${date}`
  return `in ${found.daysLeft} days, on ${date}`
}

export function deletionTag () {
  return '<strong class="govuk-tag govuk-tag--red apim-tag--nowrap">To be deleted</strong>'
}

// The admin seed gives activity as days ago, so its applications stay in the same states
// whenever the prototype is opened.
export function withSeedActivity (application) {
  if (!('lastApiCallDaysAgo' in application)) return application
  const days = application.lastApiCallDaysAgo
  if (days === 'unknown') return { ...application, activityUnknown: true }
  return { ...application, lastApiCallAt: days === null ? null : daysAgo(days) }
}

// The two emails in the design. The real service would send them with GOV.UK Notify; here the
// application page and the list show them.
export function warningEmail (application, found) {
  return {
    subject: `Your application ${application.name} will be deleted on ${formatDate(found.deletesOn)}`,
    body: `
      <p class="govuk-body">Your application ${escapeHtml(application.name)} has not made an API call for ${WARN_AFTER_DAYS} days. It will be permanently deleted on ${formatDate(found.deletesOn)} unless you use it again before then.</p>
      <p class="govuk-body">To keep it, make a successful call to any of its APIs with its Try it now or production credentials.</p>
      <p class="govuk-body">If you no longer need it, you do not need to do anything.</p>
      <p class="govuk-body"><a class="govuk-link" href="#">View your application</a></p>`
  }
}

export function deletionEmail (deleted) {
  return {
    subject: `Your application ${deleted.name} has been deleted`,
    body: `
      <p class="govuk-body">Your application ${escapeHtml(deleted.name)} was permanently deleted on ${formatDate(deleted.deletedAt)} because it had not made an API call for ${WARN_AFTER_DAYS + DELETE_AFTER_WARNING_DAYS} days.</p>
      <p class="govuk-body">Its client ID, client secret and subscription keys${deleted.production ? ', and its production credentials,' : ''} no longer work. This cannot be undone.</p>
      <p class="govuk-body">If you need it again, create a new application${deleted.production ? ' and request production credentials for it' : ''}.</p>`
  }
}

export function emailDetails (email, summary, id) {
  return `
    <details class="govuk-details govuk-!-margin-bottom-0">
      <summary class="govuk-details__summary"><span class="govuk-details__summary-text">${escapeHtml(summary)}</span></summary>
      <div class="govuk-details__text" id="${id}">
        <p class="govuk-body"><strong>Subject:</strong> ${escapeHtml(email.subject)}</p>
        ${email.body}
        <p class="govuk-body">HMCTS API Marketplace</p>
      </div>
    </details>`
}

// The daily job: delete the example user's applications that have reached their deletion date,
// and keep a note of each so the applications list can say what happened, once.
function sweep () {
  if (!on()) return
  const due = applications.all().filter(application => activity(application).state === 'deleted')
  if (!due.length) return
  const now = new Date().toISOString()
  const notes = deletedNotes().concat(due.map(application => ({ name: application.name, deletedAt: now, production: !!application.production })))
  due.forEach(application => applications.remove(application.id))
  try {
    window.localStorage.setItem(DELETED_KEY, JSON.stringify(notes))
  } catch (e) { /* private browsing */ }
}

function deletedNotes () {
  try {
    return JSON.parse(window.localStorage.getItem(DELETED_KEY) || '[]')
  } catch (e) {
    return []
  }
}

// Shown once on the applications list, then forgotten.
export function takeDeletedNotes () {
  const notes = deletedNotes()
  try {
    window.localStorage.removeItem(DELETED_KEY)
  } catch (e) { /* as above */ }
  return notes
}

// "Prototype only": set where an application stands, as if time had passed or a call had been made.
const SCENARIOS = [
  { id: 'today', text: 'Called today', apply: () => ({ lastApiCallAt: daysAgo(0), activityUnknown: false }) },
  { id: 'days-60', text: 'Last called 60 days ago', apply: () => ({ lastApiCallAt: daysAgo(60), activityUnknown: false }) },
  { id: 'days-90', text: 'Last called 90 days ago: warned today', apply: () => ({ lastApiCallAt: daysAgo(90), activityUnknown: false }) },
  { id: 'days-113', text: 'Last called 113 days ago: deleted in 7 days', apply: () => ({ lastApiCallAt: daysAgo(113), activityUnknown: false }) },
  { id: 'days-119', text: 'Last called 119 days ago: deleted tomorrow', apply: () => ({ lastApiCallAt: daysAgo(119), activityUnknown: false }) },
  { id: 'never', text: 'Never called, created 100 days ago: warned', apply: () => ({ lastApiCallAt: null, createdAt: daysAgo(100), activityUnknown: false }) },
  { id: 'unknown', text: 'Activity data not available', apply: () => ({ activityUnknown: true }) },
  { id: 'days-120', text: 'Last called 120 days ago: deleted now', apply: () => ({ lastApiCallAt: daysAgo(120), activityUnknown: false }) }
]

export function prototypePanel (application) {
  return `
    <div class="app-prototype-panel" id="inactive-prototype-panel">
      <strong class="govuk-tag govuk-tag--grey">Prototype only</strong>
      <h2 class="govuk-heading-s govuk-!-margin-top-3">Change this application's API activity</h2>
      <p class="govuk-body-s">The real service would take this from API Management. Last API call now: ${escapeHtml(lastCallText(application))}.</p>
      <form id="inactive-prototype-form" novalidate>
        <div class="govuk-form-group">
          <fieldset class="govuk-fieldset">
            <legend class="govuk-fieldset__legend govuk-visually-hidden">API activity</legend>
            <div class="govuk-radios govuk-radios--small" data-module="govuk-radios">
              ${SCENARIOS.map(s => `
              <div class="govuk-radios__item">
                <input class="govuk-radios__input" id="activity-${s.id}" name="activity" type="radio" value="${s.id}">
                <label class="govuk-label govuk-radios__label" for="activity-${s.id}">${escapeHtml(s.text)}</label>
              </div>`).join('')}
            </div>
          </fieldset>
        </div>
        <button type="submit" class="govuk-button govuk-button--secondary govuk-!-margin-bottom-0" data-module="govuk-button" id="inactive-prototype-apply">Apply</button>
      </form>
    </div>`
}

export function wirePrototypePanel (application) {
  const form = document.getElementById('inactive-prototype-form')
  if (!form) return
  form.addEventListener('submit', event => {
    event.preventDefault()
    const chosen = SCENARIOS.find(s => s.id === (form.elements.activity.value || ''))
    if (!chosen) return
    applications.update(application.id, chosen.apply())
    sweep()
    window.location.href = applications.find(application.id) ? window.location.href.replace(/#.*$/, '') : '../'
  })
}

sweep()
